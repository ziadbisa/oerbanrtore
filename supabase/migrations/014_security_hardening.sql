-- ============================================================================
-- OerbanStore — Fase 13: Comprehensive Security & Integrity Hardening
-- Fixes:
--   1. Cross-order payment bypass via save_order_midtrans_session (restrict to service_role,
--      enforce order_number prefix, Midtrans origin, awaiting_verification guard, unique tx/order IDs)
--   2. Private payment-proofs bucket (public = false) & strict Supabase proof URL/path validation
--   3. Overselling guard on expired/cancelled revival + pending_payment per-user cap + 8-char order IDs
--   4. Batch expire_all_overdue_orders() helper for cron/scheduled sweeps
--   5. Lock profiles.email from authenticated client mutation
--   6. Persistent server-side AI quota & admin rate-limit table/RPC for serverless runtimes
-- ============================================================================

-- 1. Lock profiles.email (alongside role & is_owner) against authenticated self-modification
CREATE OR REPLACE FUNCTION public.prevent_role_self_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (
    NEW.role IS DISTINCT FROM OLD.role
    OR NEW.is_owner IS DISTINCT FROM OLD.is_owner
    OR NEW.email IS DISTINCT FROM OLD.email
  ) THEN
    IF auth.role() = 'authenticated' AND NOT public.is_owner() THEN
      RAISE EXCEPTION 'Forbidden: hanya Owner (Super Admin) atau sistem yang dapat mengubah role, status owner, atau email profil.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 2. Enforce uniqueness on Midtrans identifiers to prevent cross-order replay
DROP INDEX IF EXISTS public.idx_orders_midtrans_tx_id;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_midtrans_tx_id_unique
  ON public.orders(midtrans_transaction_id)
  WHERE midtrans_transaction_id IS NOT NULL;

DROP INDEX IF EXISTS public.idx_orders_midtrans_order_id;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_midtrans_order_id_unique
  ON public.orders(midtrans_order_id)
  WHERE midtrans_order_id IS NOT NULL;

-- 3. Make payment-proofs bucket PRIVATE (cannot be fetched via unauthenticated public CDN URL)
UPDATE storage.buckets
SET public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/webp']
WHERE id = 'payment-proofs';

DROP POLICY IF EXISTS "Public read payment-proofs" ON storage.objects;
DROP POLICY IF EXISTS "Owner or admin read payment-proofs metadata" ON storage.objects;
CREATE POLICY "Owner or admin read payment-proofs metadata" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'payment-proofs'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- 4. Harden submit_payment_proof: accept only internal bucket paths or project Supabase storage paths
--    scoped to the order owner (blocks arbitrary external tracking/phishing URLs).
CREATE OR REPLACE FUNCTION public.submit_payment_proof(
  p_order_id uuid,
  p_proof_url text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_raw text := TRIM(COALESCE(p_proof_url, ''));
  v_owner_prefix text;
  v_normalized_path text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk terlebih dahulu.';
  END IF;

  IF v_raw = '' OR length(v_raw) > 2048 THEN
    RAISE EXCEPTION 'Path bukti transfer tidak valid.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF v_order.user_id <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses ke pesanan ini.';
  END IF;

  v_owner_prefix := v_order.user_id::text;

  -- Extract canonical storage object path (<user_id>/<file>.webp)
  IF v_raw ~* ('^storage:payment-proofs:' || v_owner_prefix || '/[a-zA-Z0-9._-]+\.webp$') THEN
    v_normalized_path := substring(v_raw FROM '^storage:payment-proofs:(.+)$');
  ELSIF v_raw ~* ('^' || v_owner_prefix || '/[a-zA-Z0-9._-]+\.webp$') THEN
    v_normalized_path := v_raw;
  ELSIF v_raw ~* ('^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/(public|authenticated|sign)/payment-proofs/' || v_owner_prefix || '/[a-zA-Z0-9._-]+\.webp(\?.*)?$') THEN
    v_normalized_path := substring(v_raw FROM '/payment-proofs/([^?]+)');
  ELSE
    RAISE EXCEPTION 'Bukti transfer harus berasal dari penyimpanan resmi OerbanStore dalam format WebP.';
  END IF;

  IF v_order.status = 'expired' OR (
    v_order.status = 'pending_payment'
    AND v_order.payment_status IN ('unpaid', 'rejected')
    AND v_order.payment_expires_at <= now()
  ) THEN
    RAISE EXCEPTION 'Batas waktu pembayaran telah berakhir.';
  END IF;

  IF v_order.payment_status = 'paid' THEN
    RAISE EXCEPTION 'Pesanan ini sudah dikonfirmasi lunas.';
  END IF;

  UPDATE public.orders
  SET payment_proof_url = 'storage:payment-proofs:' || v_normalized_path,
      payment_proof_uploaded_at = now(),
      payment_status = 'awaiting_verification',
      payment_rejection_reason = NULL
  WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'paymentStatus', 'awaiting_verification',
    'paymentProofUrl', 'storage:payment-proofs:' || v_normalized_path,
    'paymentProofUploadedAt', now()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_payment_proof(uuid, text) TO authenticated;

-- 5. Restrict save_order_midtrans_session to service_role ONLY & validate order_number prefix + origin
CREATE OR REPLACE FUNCTION public.save_order_midtrans_session(
  p_order_id uuid,
  p_token text,
  p_redirect_url text,
  p_midtrans_order_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_clean_token text := NULLIF(TRIM(COALESCE(p_token, '')), '');
  v_clean_url text := NULLIF(TRIM(COALESCE(p_redirect_url, '')), '');
  v_clean_midtrans_oid text := NULLIF(TRIM(COALESCE(p_midtrans_order_id, '')), '');
  v_effective_midtrans_oid text;
BEGIN
  IF v_clean_token IS NULL OR v_clean_url IS NULL THEN
    RAISE EXCEPTION 'Data sesi Midtrans tidak valid.';
  END IF;

  IF v_clean_url !~* '^https://app\.(sandbox\.)?midtrans\.com/' THEN
    RAISE EXCEPTION 'Redirect URL Midtrans harus berasal dari domain resmi Midtrans.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF v_order.payment_status = 'paid' THEN
    RAISE EXCEPTION 'Pesanan ini sudah lunas.';
  END IF;

  IF v_order.payment_status = 'awaiting_verification' THEN
    RAISE EXCEPTION 'Bukti transfer manual sedang diverifikasi admin.';
  END IF;

  IF v_order.status IN ('expired', 'cancelled')
     OR (v_order.payment_expires_at IS NOT NULL AND v_order.payment_expires_at <= now()) THEN
    RAISE EXCEPTION 'Batas waktu pembayaran pesanan ini telah berakhir.';
  END IF;

  v_effective_midtrans_oid := COALESCE(v_clean_midtrans_oid, v_order.midtrans_order_id, v_order.order_number);

  IF v_effective_midtrans_oid !~* ('^' || v_order.order_number || '(-R[0-9]+)?$') THEN
    RAISE EXCEPTION 'Midtrans order_id tidak sesuai dengan nomor pesanan.';
  END IF;

  UPDATE public.orders
  SET midtrans_token = v_clean_token,
      midtrans_redirect_url = v_clean_url,
      midtrans_order_id = v_effective_midtrans_oid,
      midtrans_transaction_status = 'pending'
  WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'midtransToken', v_clean_token,
    'midtransRedirectUrl', v_clean_url,
    'midtransOrderId', v_effective_midtrans_oid
  );
END;
$$;

REVOKE ALL ON FUNCTION public.save_order_midtrans_session(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.save_order_midtrans_session(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_order_midtrans_session(uuid, text, text, text) TO service_role;

-- 6. Harden midtrans_apply_payment_status: guard against overselling on expired/cancelled revival
CREATE OR REPLACE FUNCTION public.midtrans_apply_payment_status(
  p_order_id uuid,
  p_transaction_status text,
  p_fraud_status text DEFAULT 'accept',
  p_payment_type text DEFAULT NULL,
  p_transaction_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_tx_status text := LOWER(TRIM(COALESCE(p_transaction_status, '')));
  v_fraud text := LOWER(TRIM(COALESCE(p_fraud_status, 'accept')));
  v_item record;
  v_variant public.product_variants%ROWTYPE;
  v_stock_shortage boolean := false;
  v_next_status public.order_status;
  v_next_payment_status text;
  v_next_step integer;
  v_note text := NULL;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('updated', false, 'reason', 'not_found');
  END IF;

  v_next_status := v_order.status;
  v_next_payment_status := COALESCE(v_order.payment_status, 'unpaid');
  v_next_step := v_order.status_step;

  IF v_tx_status = 'settlement' OR (v_tx_status = 'capture' AND v_fraud = 'accept') THEN
    -- If order was expired or cancelled (stock already restored), verify stock before reviving
    IF v_order.status IN ('expired', 'cancelled') AND COALESCE(v_order.payment_status, 'unpaid') <> 'paid' THEN
      FOR v_item IN
        SELECT product_id, size, quantity
        FROM public.order_items
        WHERE order_id = v_order.id
        ORDER BY product_id, size
      LOOP
        SELECT * INTO v_variant
        FROM public.product_variants
        WHERE product_id = v_item.product_id AND size = v_item.size
        FOR UPDATE;

        IF NOT FOUND OR v_variant.stock < v_item.quantity THEN
          v_stock_shortage := true;
          EXIT;
        END IF;
      END LOOP;

      IF NOT v_stock_shortage THEN
        FOR v_item IN
          SELECT product_id, size, quantity
          FROM public.order_items
          WHERE order_id = v_order.id
          ORDER BY product_id, size
        LOOP
          UPDATE public.product_variants
          SET stock = stock - v_item.quantity
          WHERE product_id = v_item.product_id AND size = v_item.size;

          UPDATE public.products
          SET sold_count = sold_count + v_item.quantity
          WHERE id = v_item.product_id;
        END LOOP;

        v_next_status := 'packed';
        v_next_step := GREATEST(v_order.status_step, 1);
      ELSE
        -- Do NOT oversell: mark paid for accounting/refund handling while keeping order cancelled
        v_next_status := 'cancelled';
        v_next_step := 0;
        v_note := 'PERLU REFUND / STOK HABIS: Pembayaran Midtrans diterima setelah pesanan kedaluwarsa dan stok telah habis.';
      END IF;
    ELSE
      IF v_order.status = 'pending_payment' THEN
        v_next_status := 'packed';
      END IF;
      v_next_step := GREATEST(v_order.status_step, 1);
    END IF;

    v_next_payment_status := 'paid';

    UPDATE public.orders
    SET payment_status = 'paid',
        payment_confirmed_at = COALESCE(payment_confirmed_at, now()),
        payment_rejection_reason = v_note,
        status = v_next_status,
        status_step = v_next_step,
        midtrans_transaction_status = v_tx_status,
        midtrans_payment_type = COALESCE(NULLIF(TRIM(p_payment_type), ''), midtrans_payment_type),
        midtrans_transaction_id = COALESCE(NULLIF(TRIM(p_transaction_id), ''), midtrans_transaction_id)
    WHERE id = v_order.id;

  ELSIF v_tx_status IN ('expire', 'cancel', 'deny') AND COALESCE(v_order.payment_status, 'unpaid') <> 'paid' THEN
    IF v_order.status = 'pending_payment' AND COALESCE(v_order.payment_status, 'unpaid') <> 'awaiting_verification' THEN
      v_next_status := CASE WHEN v_tx_status = 'expire' THEN 'expired'::public.order_status ELSE 'cancelled'::public.order_status END;

      FOR v_item IN
        SELECT product_id, size, quantity
        FROM public.order_items
        WHERE order_id = v_order.id
        ORDER BY product_id, size
      LOOP
        UPDATE public.product_variants
        SET stock = stock + v_item.quantity
        WHERE product_id = v_item.product_id AND size = v_item.size;

        UPDATE public.products
        SET sold_count = GREATEST(0, sold_count - v_item.quantity)
        WHERE id = v_item.product_id;
      END LOOP;
    END IF;

    UPDATE public.orders
    SET status = v_next_status,
        midtrans_transaction_status = v_tx_status,
        midtrans_payment_type = COALESCE(NULLIF(TRIM(p_payment_type), ''), midtrans_payment_type),
        midtrans_transaction_id = COALESCE(NULLIF(TRIM(p_transaction_id), ''), midtrans_transaction_id)
    WHERE id = v_order.id;

  ELSE
    UPDATE public.orders
    SET midtrans_transaction_status = NULLIF(v_tx_status, ''),
        midtrans_payment_type = COALESCE(NULLIF(TRIM(p_payment_type), ''), midtrans_payment_type),
        midtrans_transaction_id = COALESCE(NULLIF(TRIM(p_transaction_id), ''), midtrans_transaction_id)
    WHERE id = v_order.id;
  END IF;

  RETURN jsonb_build_object(
    'updated', true,
    'orderId', v_order.id,
    'orderNumber', v_order.order_number,
    'status', v_next_status,
    'statusStep', v_next_step,
    'paymentStatus', v_next_payment_status,
    'midtransTransactionStatus', v_tx_status,
    'midtransPaymentType', COALESCE(NULLIF(TRIM(p_payment_type), ''), v_order.midtrans_payment_type),
    'midtransTransactionId', COALESCE(NULLIF(TRIM(p_transaction_id), ''), v_order.midtrans_transaction_id),
    'stockShortage', v_stock_shortage
  );
END;
$$;

REVOKE ALL ON FUNCTION public.midtrans_apply_payment_status(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.midtrans_apply_payment_status(uuid, text, text, text, text) TO service_role;

-- 7. Harden admin_verify_payment: reject approving expired/cancelled orders if stock is insufficient
CREATE OR REPLACE FUNCTION public.admin_verify_payment(
  p_order_id uuid,
  p_approved boolean,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_item record;
  v_variant public.product_variants%ROWTYPE;
  v_next_status public.order_status;
  v_next_step integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: hanya admin yang dapat memverifikasi pembayaran.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF p_approved THEN
    IF v_order.status IN ('expired', 'cancelled') AND COALESCE(v_order.payment_status, 'unpaid') <> 'paid' THEN
      FOR v_item IN
        SELECT product_id, size, quantity
        FROM public.order_items
        WHERE order_id = v_order.id
        ORDER BY product_id, size
      LOOP
        SELECT * INTO v_variant
        FROM public.product_variants
        WHERE product_id = v_item.product_id AND size = v_item.size
        FOR UPDATE;

        IF NOT FOUND OR v_variant.stock < v_item.quantity THEN
          RAISE EXCEPTION 'Stok produk % ukuran % tidak mencukupi untuk mengaktifkan kembali pesanan ini.', v_item.product_id, v_item.size;
        END IF;

        UPDATE public.product_variants
        SET stock = stock - v_item.quantity
        WHERE product_id = v_item.product_id AND size = v_item.size;

        UPDATE public.products
        SET sold_count = sold_count + v_item.quantity
        WHERE id = v_item.product_id;
      END LOOP;
    END IF;

    v_next_status := CASE WHEN v_order.status IN ('pending_payment', 'expired', 'cancelled') THEN 'packed'::public.order_status ELSE v_order.status END;
    v_next_step := GREATEST(v_order.status_step, 1);

    UPDATE public.orders
    SET payment_status = 'paid',
        payment_confirmed_at = COALESCE(payment_confirmed_at, now()),
        payment_rejection_reason = NULL,
        status = v_next_status,
        status_step = v_next_step
    WHERE id = v_order.id;

    RETURN jsonb_build_object('paymentStatus', 'paid', 'status', v_next_status, 'statusStep', v_next_step);
  ELSE
    IF v_order.payment_status = 'paid' THEN
      RAISE EXCEPTION 'Pesanan yang sudah lunas tidak dapat ditolak buktinya.';
    END IF;

    UPDATE public.orders
    SET payment_status = 'rejected',
        payment_rejection_reason = COALESCE(NULLIF(TRIM(p_reason), ''), 'Bukti transfer tidak valid atau nominal tidak sesuai.')
    WHERE id = v_order.id;

    RETURN jsonb_build_object('paymentStatus', 'rejected');
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_verify_payment(uuid, boolean, text) TO authenticated;

-- 8. Harden create_order: limit active unpaid orders per user (max 5) & use 8-char high-entropy order numbers
CREATE OR REPLACE FUNCTION public.create_order(
  p_customer_name text,
  p_phone text,
  p_email text,
  p_address text,
  p_province text,
  p_city text,
  p_district text,
  p_postal_code text,
  p_notes text,
  p_payment_method public.payment_method_id,
  p_shipping_method public.shipping_method_id,
  p_promo_code text,
  p_items jsonb,
  p_clear_cart_keys text[] DEFAULT ARRAY[]::text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_pending_count integer := 0;
  v_item jsonb;
  v_product public.products%ROWTYPE;
  v_variant public.product_variants%ROWTYPE;
  v_size public.garment_size;
  v_qty integer;
  v_color text;
  v_subtotal integer := 0;
  v_discount integer := 0;
  v_shipping integer := 0;
  v_total integer := 0;
  v_promo public.promo_codes%ROWTYPE;
  v_clean_promo text := NULLIF(UPPER(TRIM(COALESCE(p_promo_code, ''))), '');
  v_applied_promo text := NULL;
  v_settings jsonb := '{}'::jsonb;
  v_reguler_cost integer := 20000;
  v_instant_cost integer := 35000;
  v_free_ship_min integer := 500000;
  v_deadline_mins integer := 60;
  v_order_id uuid;
  v_order_number text;
  v_payment_code text;
  v_expires_at timestamptz;
  v_rand text;
  v_order_items_json jsonb := '[]'::jsonb;
  v_key text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk (login) terlebih dahulu untuk membuat pesanan.';
  END IF;

  -- Prevent inventory hoarding DoS by capping concurrent unpaid orders per account
  SELECT COUNT(*) INTO v_pending_count
  FROM public.orders
  WHERE user_id = v_user_id
    AND status = 'pending_payment'
    AND COALESCE(payment_status, 'unpaid') IN ('unpaid', 'rejected')
    AND payment_expires_at > now();

  IF v_pending_count >= 5 THEN
    RAISE EXCEPTION 'Anda masih memiliki % pesanan menunggu pembayaran. Selesaikan atau batalkan sebelum membuat pesanan baru.', v_pending_count;
  END IF;

  IF NULLIF(TRIM(p_customer_name), '') IS NULL
     OR NULLIF(TRIM(p_phone), '') IS NULL
     OR NULLIF(TRIM(p_address), '') IS NULL
     OR NULLIF(TRIM(p_province), '') IS NULL
     OR NULLIF(TRIM(p_city), '') IS NULL
     OR NULLIF(TRIM(p_district), '') IS NULL
     OR NULLIF(TRIM(p_postal_code), '') IS NULL THEN
    RAISE EXCEPTION 'Data alamat penerima (provinsi, kota, kecamatan, alamat, kode pos) belum lengkap.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Pilih minimal 1 item untuk dibayar.';
  END IF;

  IF jsonb_array_length(p_items) > 30 THEN
    RAISE EXCEPTION 'Maksimal 30 jenis varian per transaksi.';
  END IF;

  SELECT COALESCE(settings, '{}'::jsonb) INTO v_settings
  FROM public.store_settings
  WHERE id = 'default';

  IF v_settings ? 'orders' THEN
    v_reguler_cost := GREATEST(0, COALESCE((v_settings -> 'orders' ->> 'regulerCost')::integer, 20000));
    v_instant_cost := GREATEST(0, COALESCE((v_settings -> 'orders' ->> 'instantCost')::integer, 35000));
    v_free_ship_min := GREATEST(0, COALESCE((v_settings -> 'orders' ->> 'freeShippingMinSubtotal')::integer, 500000));
    v_deadline_mins := GREATEST(15, COALESCE((v_settings -> 'orders' ->> 'paymentDeadlineMinutes')::integer, 60));
  END IF;

  v_expires_at := now() + make_interval(mins => v_deadline_mins);

  -- 1. Validate & lock inventory atomically in deterministic order
  FOR v_item IN
    SELECT value FROM jsonb_array_elements(p_items) AS t(value)
    ORDER BY value ->> 'product_id', value ->> 'size'
  LOOP
    v_size := (v_item ->> 'size')::public.garment_size;
    v_qty := (v_item ->> 'quantity')::integer;

    IF v_qty IS NULL OR v_qty < 1 OR v_qty > 10 THEN
      RAISE EXCEPTION 'Jumlah item harus antara 1 dan 10.';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = (v_item ->> 'product_id') AND is_active = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produk tidak ditemukan atau tidak aktif.';
    END IF;

    SELECT * INTO v_variant
    FROM public.product_variants
    WHERE product_id = v_product.id AND size = v_size
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Varian ukuran % untuk % tidak ditemukan.', v_size, v_product.name;
    END IF;

    IF v_variant.stock < v_qty THEN
      RAISE EXCEPTION 'Stok % ukuran % tidak mencukupi (tersisa %).', v_product.name, v_size, v_variant.stock;
    END IF;

    UPDATE public.product_variants
    SET stock = stock - v_qty
    WHERE id = v_variant.id;

    UPDATE public.products
    SET sold_count = sold_count + v_qty
    WHERE id = v_product.id;

    v_subtotal := v_subtotal + (v_product.price * v_qty);
  END LOOP;

  -- 2. Server-side promo validation
  IF v_clean_promo IS NOT NULL THEN
    SELECT * INTO v_promo
    FROM public.promo_codes
    WHERE code = v_clean_promo AND is_active = true
      AND (expires_at IS NULL OR expires_at > now())
      AND v_subtotal >= min_subtotal;

    IF FOUND THEN
      v_applied_promo := v_promo.code;
      v_discount := ROUND(v_subtotal * (v_promo.discount_percent / 100.0))::integer;
    END IF;
  END IF;

  -- 3. Server-side shipping calculation synced with store_settings
  IF p_shipping_method = 'instant' THEN
    v_shipping := v_instant_cost;
  ELSE
    v_shipping := CASE WHEN v_subtotal >= v_free_ship_min THEN 0 ELSE v_reguler_cost END;
  END IF;

  v_total := GREATEST(0, v_subtotal - v_discount) + v_shipping;

  -- 4. Generate high-entropy non-enumerable order number (OER-YYYY-XXXXXXXX)
  LOOP
    v_rand := UPPER(SUBSTR(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    v_order_number := format('OER-%s-%s', EXTRACT(YEAR FROM now())::integer, v_rand);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.orders WHERE order_number = v_order_number);
  END LOOP;

  v_payment_code := CASE p_payment_method
    WHEN 'qris' THEN format('QRIS-OER-%s-ID', v_rand)
    WHEN 'bca_va' THEN format('39010812%s', v_rand)
    WHEN 'mandiri_va' THEN format('88908812%s', v_rand)
    ELSE format('EWALLET-OER-%s', v_rand)
  END;

  -- 5. Insert Order
  INSERT INTO public.orders (
    order_number, user_id, customer_name, phone, email, address, province, city, district, postal_code, notes,
    payment_method, payment_code, shipping_method, shipping_cost,
    promo_code, discount_amount, subtotal_amount, total_amount,
    status, status_step, payment_expires_at
  ) VALUES (
    v_order_number, v_user_id, TRIM(p_customer_name), TRIM(p_phone), NULLIF(TRIM(COALESCE(p_email, '')), ''),
    TRIM(p_address), TRIM(p_province), TRIM(p_city), TRIM(p_district), TRIM(p_postal_code), NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    p_payment_method, v_payment_code, p_shipping_method, v_shipping,
    v_applied_promo, v_discount, v_subtotal, v_total,
    'pending_payment', 0, v_expires_at
  )
  RETURNING id INTO v_order_id;

  -- 6. Insert Order Items snapshot
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_size := (v_item ->> 'size')::public.garment_size;
    v_qty := (v_item ->> 'quantity')::integer;

    SELECT * INTO v_product FROM public.products WHERE id = (v_item ->> 'product_id');
    v_color := COALESCE(NULLIF(TRIM(v_item ->> 'variant_color'), ''), v_product.colorway);

    INSERT INTO public.order_items (
      order_id, product_id, product_name, size, variant_color, quantity, unit_price, image_url
    ) VALUES (
      v_order_id, v_product.id, v_product.name, v_size, v_color, v_qty, v_product.price, v_product.image_url
    );

    v_order_items_json := v_order_items_json || jsonb_build_object(
      'productId', v_product.id,
      'name', v_product.name,
      'size', v_size,
      'variantColor', v_color,
      'quantity', v_qty,
      'unitPrice', v_product.price,
      'image', v_product.image_url
    );
  END LOOP;

  -- 7. Clear paid cart items if requested
  IF p_clear_cart_keys IS NOT NULL AND array_length(p_clear_cart_keys, 1) > 0 THEN
    FOREACH v_key IN ARRAY p_clear_cart_keys
    LOOP
      DELETE FROM public.cart_items
      WHERE user_id = v_user_id
        AND (
          (product_id || '::' || size::text || '::' || selected_color) = v_key
          OR (product_id || '::' || size::text) = v_key
        );
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'id', v_order_id,
    'orderNumber', v_order_number,
    'createdAt', to_char(now() AT TIME ZONE 'Asia/Jakarta', 'DD Mon YYYY, HH24:MI'),
    'paymentExpiresAt', v_expires_at,
    'customerName', TRIM(p_customer_name),
    'phone', TRIM(p_phone),
    'address', TRIM(p_address),
    'province', TRIM(p_province),
    'city', TRIM(p_city),
    'district', TRIM(p_district),
    'postalCode', TRIM(p_postal_code),
    'notes', NULLIF(TRIM(COALESCE(p_notes, '')), ''),
    'paymentMethod', p_payment_method,
    'paymentCode', v_payment_code,
    'shippingMethod', p_shipping_method,
    'shippingCost', v_shipping,
    'discountAmount', v_discount,
    'totalAmount', v_total,
    'status', 'pending_payment',
    'statusStep', 0,
    'items', v_order_items_json
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_order(text, text, text, text, text, text, text, text, text, public.payment_method_id, public.shipping_method_id, text, jsonb, text[]) TO authenticated;

-- 9. Batch sweep function to expire all overdue orders (callable by cron or admin)
CREATE OR REPLACE FUNCTION public.expire_all_overdue_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_row record;
  v_item record;
  v_expired_count integer := 0;
BEGIN
  IF auth.role() = 'authenticated' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  FOR v_order_row IN
    SELECT id
    FROM public.orders
    WHERE status = 'pending_payment'
      AND COALESCE(payment_status, 'unpaid') IN ('unpaid', 'rejected')
      AND payment_expires_at <= now()
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.orders
    SET status = 'expired'
    WHERE id = v_order_row.id;

    FOR v_item IN
      SELECT product_id, size, quantity
      FROM public.order_items
      WHERE order_id = v_order_row.id
      ORDER BY product_id, size
    LOOP
      UPDATE public.product_variants
      SET stock = stock + v_item.quantity
      WHERE product_id = v_item.product_id AND size = v_item.size;

      UPDATE public.products
      SET sold_count = GREATEST(0, sold_count - v_item.quantity)
      WHERE id = v_item.product_id;
    END LOOP;

    v_expired_count := v_expired_count + 1;
  END LOOP;

  RETURN v_expired_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_all_overdue_orders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.expire_all_overdue_orders() TO authenticated, service_role;

-- 10. Persistent AI Rate-Limit & Quota Store (survives serverless cold starts)
CREATE TABLE IF NOT EXISTS public.ai_rate_limits (
  rate_key text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ai_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_ai_rate_limit(
  p_key text,
  p_max integer,
  p_window_seconds integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_rec public.ai_rate_limits%ROWTYPE;
  v_window_start timestamptz;
  v_next_count integer;
  v_reset_at timestamptz;
BEGIN
  IF p_key IS NULL OR length(TRIM(p_key)) = 0 OR p_max < 1 OR p_window_seconds < 1 THEN
    RAISE EXCEPTION 'Invalid rate limit parameters';
  END IF;

  SELECT * INTO v_rec
  FROM public.ai_rate_limits
  WHERE rate_key = p_key
  FOR UPDATE;

  IF NOT FOUND OR (v_now - v_rec.window_start) >= make_interval(secs => p_window_seconds) THEN
    v_window_start := v_now;
    v_next_count := 1;
    INSERT INTO public.ai_rate_limits (rate_key, window_start, request_count, updated_at)
    VALUES (p_key, v_window_start, v_next_count, v_now)
    ON CONFLICT (rate_key) DO UPDATE
      SET window_start = EXCLUDED.window_start,
          request_count = EXCLUDED.request_count,
          updated_at = EXCLUDED.updated_at;

    v_reset_at := v_window_start + make_interval(secs => p_window_seconds);
    RETURN jsonb_build_object(
      'allowed', true,
      'count', v_next_count,
      'remaining', GREATEST(0, p_max - v_next_count),
      'windowStartMs', (EXTRACT(EPOCH FROM v_window_start) * 1000)::bigint,
      'resetAtMs', (EXTRACT(EPOCH FROM v_reset_at) * 1000)::bigint
    );
  END IF;

  v_window_start := v_rec.window_start;
  v_reset_at := v_window_start + make_interval(secs => p_window_seconds);

  IF v_rec.request_count >= p_max THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'count', v_rec.request_count,
      'remaining', 0,
      'windowStartMs', (EXTRACT(EPOCH FROM v_window_start) * 1000)::bigint,
      'resetAtMs', (EXTRACT(EPOCH FROM v_reset_at) * 1000)::bigint
    );
  END IF;

  v_next_count := v_rec.request_count + 1;
  UPDATE public.ai_rate_limits
  SET request_count = v_next_count,
      updated_at = v_now
  WHERE rate_key = p_key;

  RETURN jsonb_build_object(
    'allowed', true,
    'count', v_next_count,
    'remaining', GREATEST(0, p_max - v_next_count),
    'windowStartMs', (EXTRACT(EPOCH FROM v_window_start) * 1000)::bigint,
    'resetAtMs', (EXTRACT(EPOCH FROM v_reset_at) * 1000)::bigint
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_ai_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_rate_limit(text, integer, integer) TO service_role;

GRANT EXECUTE ON FUNCTION public.save_order_midtrans_session(uuid, text, text, text) TO service_role;

NOTIFY pgrst, 'reload schema';
