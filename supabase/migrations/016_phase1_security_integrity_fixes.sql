-- ============================================================================
-- OerbanStore — Fase 14 (Phase 1 Stabilization):
-- Database Security, Inventory Integrity, Payment State Machine & Multi-Category Seed
-- Fixes:
--   1. Drop undropped legacy 12-argument public.create_order overload from 001
--   2. Fix SQL NULL authentication bypass in public.expire_overdue_order(uuid)
--   3. Revoke default PUBLIC/anon EXECUTE on privileged SECURITY DEFINER RPCs
--   4. Harden create_order against per-user TOCTOU concurrency, duplicate-SKU qty
--      bypass, and READ COMMITTED product price snapshot drift
--   5. Fix first-window race in consume_ai_rate_limit & add check_ai_rate_limit
--   6. Support 'refunded' payment_status and handle Midtrans failure/refund/chargeback
--   7. Add atomic admin_update_order_status & admin_delete_order RPCs with stock integrity
--   8. Prevent post-submission payment-proof overwrite in Storage + allow admin cleanup
--   9. Seed missing multi-category Parfum SKU (obsidian-cedar-edp-100ml)
--  10. Add missing operational & foreign-key indexes
-- ============================================================================

-- 1. Drop legacy 12-argument public.create_order overload from 001_initial_schema.sql
DROP FUNCTION IF EXISTS public.create_order(
  text,
  text,
  text,
  text,
  text,
  text,
  text,
  public.payment_method_id,
  public.shipping_method_id,
  text,
  jsonb,
  text[]
);

-- 2. Fix SQL NULL authentication bypass on public.expire_overdue_order(uuid)
CREATE OR REPLACE FUNCTION public.expire_overdue_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.orders%ROWTYPE;
  v_item record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: silakan masuk terlebih dahulu.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('expired', false, 'reason', 'not_found');
  END IF;

  IF v_order.user_id IS DISTINCT FROM v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF v_order.status = 'pending_payment'
     AND COALESCE(v_order.payment_status, 'unpaid') IN ('unpaid', 'rejected')
     AND v_order.payment_expires_at <= now() THEN
    UPDATE public.orders
    SET status = 'expired'
    WHERE id = v_order.id;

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

    RETURN jsonb_build_object('expired', true, 'status', 'expired');
  END IF;

  RETURN jsonb_build_object('expired', v_order.status = 'expired', 'status', v_order.status);
END;
$$;

REVOKE ALL ON FUNCTION public.expire_overdue_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.expire_overdue_order(uuid) TO authenticated;

-- 3. Revoke default PUBLIC/anon EXECUTE privileges on privileged SECURITY DEFINER RPCs
REVOKE ALL ON FUNCTION public.submit_payment_proof(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_payment_proof(uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_verify_payment(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_verify_payment(uuid, boolean, text) TO authenticated;

REVOKE ALL ON FUNCTION public.owner_list_admin_accounts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_list_admin_accounts() TO authenticated;

REVOKE ALL ON FUNCTION public.owner_add_admin_by_email(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_add_admin_by_email(text) TO authenticated;

REVOKE ALL ON FUNCTION public.owner_remove_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_remove_admin(uuid) TO authenticated;

-- 4. Harden 14-argument create_order:
--    - Serialize per-user concurrent checkouts via transaction advisory lock (fixes pending-order cap TOCTOU)
--    - Aggregate duplicate (product_id, size) entries so max 10 qty per variant cannot be bypassed
--    - Lock products FOR SHARE and snapshot resolved line items once (fixes READ COMMITTED price drift)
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
  v_agg record;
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
  v_resolved_items jsonb := '[]'::jsonb;
  v_order_items_json jsonb := '[]'::jsonb;
  v_key text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk (login) terlebih dahulu untuk membuat pesanan.';
  END IF;

  -- Serialize concurrent checkouts per user to prevent pending-order cap TOCTOU bypass
  PERFORM pg_advisory_xact_lock(hashtext('create_order_user:' || v_user_id::text));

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

  -- Validate every element's quantity bounds upfront before aggregation
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) AS t(value)
  LOOP
    v_qty := (v_item ->> 'quantity')::integer;
    IF v_qty IS NULL OR v_qty < 1 OR v_qty > 10 THEN
      RAISE EXCEPTION 'Jumlah item harus antara 1 dan 10.';
    END IF;
  END LOOP;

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

  -- 1. Aggregate per (product_id, size), lock deterministically, deduct stock & snapshot prices once
  FOR v_agg IN
    SELECT
      (value ->> 'product_id') AS product_id,
      (value ->> 'size')::public.garment_size AS size,
      SUM((value ->> 'quantity')::integer)::integer AS total_qty,
      MIN(NULLIF(TRIM(COALESCE(value ->> 'variant_color', '')), '')) AS variant_color
    FROM jsonb_array_elements(p_items) AS t(value)
    GROUP BY (value ->> 'product_id'), (value ->> 'size')::public.garment_size
    ORDER BY (value ->> 'product_id'), (value ->> 'size')::public.garment_size
  LOOP
    v_size := v_agg.size;
    v_qty := v_agg.total_qty;

    IF v_qty IS NULL OR v_qty < 1 OR v_qty > 10 THEN
      RAISE EXCEPTION 'Maksimal total 10 pcs per varian produk dalam satu pesanan.';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_agg.product_id AND is_active = true
    FOR SHARE;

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

    v_color := COALESCE(v_agg.variant_color, v_product.colorway);
    v_subtotal := v_subtotal + (v_product.price * v_qty);

    v_resolved_items := v_resolved_items || jsonb_build_object(
      'productId', v_product.id,
      'name', v_product.name,
      'size', v_size,
      'variantColor', v_color,
      'quantity', v_qty,
      'unitPrice', v_product.price,
      'image', v_product.image_url
    );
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

  -- 6. Insert Order Items from locked Loop 1 price snapshot
  FOR v_item IN SELECT value FROM jsonb_array_elements(v_resolved_items) AS t(value)
  LOOP
    INSERT INTO public.order_items (
      order_id, product_id, product_name, size, variant_color, quantity, unit_price, image_url
    ) VALUES (
      v_order_id,
      v_item ->> 'productId',
      v_item ->> 'name',
      (v_item ->> 'size')::public.garment_size,
      v_item ->> 'variantColor',
      (v_item ->> 'quantity')::integer,
      (v_item ->> 'unitPrice')::integer,
      v_item ->> 'image'
    );
  END LOOP;

  v_order_items_json := v_resolved_items;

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
    'userId', v_user_id,
    'orderNumber', v_order_number,
    'createdAt', to_char(now() AT TIME ZONE 'Asia/Jakarta', 'DD Mon YYYY, HH24:MI'),
    'createdAtIso', now(),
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
    'subtotalAmount', v_subtotal,
    'totalAmount', v_total,
    'status', 'pending_payment',
    'statusStep', 0,
    'paymentStatus', 'unpaid',
    'items', v_order_items_json
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_order(text, text, text, text, text, text, text, text, text, public.payment_method_id, public.shipping_method_id, text, jsonb, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_order(text, text, text, text, text, text, text, text, text, public.payment_method_id, public.shipping_method_id, text, jsonb, text[]) TO authenticated;

-- 5. Fix first-window race condition in consume_ai_rate_limit & add check_ai_rate_limit
CREATE OR REPLACE FUNCTION public.check_ai_rate_limit(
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
  v_reset_at timestamptz;
BEGIN
  IF p_key IS NULL OR length(TRIM(p_key)) = 0 OR p_max < 1 OR p_window_seconds < 1 THEN
    RAISE EXCEPTION 'Invalid rate limit parameters';
  END IF;

  SELECT * INTO v_rec
  FROM public.ai_rate_limits
  WHERE rate_key = p_key;

  IF NOT FOUND OR (v_now - v_rec.window_start) >= make_interval(secs => p_window_seconds) THEN
    v_window_start := v_now;
    v_reset_at := v_window_start + make_interval(secs => p_window_seconds);
    RETURN jsonb_build_object(
      'allowed', true,
      'count', 0,
      'remaining', p_max,
      'windowStartMs', (EXTRACT(EPOCH FROM v_window_start) * 1000)::bigint,
      'resetAtMs', (EXTRACT(EPOCH FROM v_reset_at) * 1000)::bigint
    );
  END IF;

  v_window_start := v_rec.window_start;
  v_reset_at := v_window_start + make_interval(secs => p_window_seconds);

  RETURN jsonb_build_object(
    'allowed', v_rec.request_count < p_max,
    'count', v_rec.request_count,
    'remaining', GREATEST(0, p_max - v_rec.request_count),
    'windowStartMs', (EXTRACT(EPOCH FROM v_window_start) * 1000)::bigint,
    'resetAtMs', (EXTRACT(EPOCH FROM v_reset_at) * 1000)::bigint
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_ai_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_ai_rate_limit(text, integer, integer) TO service_role;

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

  -- Ensure row exists before row-level locking to eliminate first-window race condition
  INSERT INTO public.ai_rate_limits (rate_key, window_start, request_count, updated_at)
  VALUES (p_key, v_now, 0, v_now)
  ON CONFLICT (rate_key) DO NOTHING;

  SELECT * INTO v_rec
  FROM public.ai_rate_limits
  WHERE rate_key = p_key
  FOR UPDATE;

  IF (v_now - v_rec.window_start) >= make_interval(secs => p_window_seconds) THEN
    v_window_start := v_now;
    v_next_count := 1;
    UPDATE public.ai_rate_limits
    SET window_start = v_window_start,
        request_count = v_next_count,
        updated_at = v_now
    WHERE rate_key = p_key;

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

-- 6. Support 'refunded' in orders.payment_status & handle failure/refund/chargeback in Midtrans RPC
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_payment_status_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN ('unpaid', 'awaiting_verification', 'paid', 'rejected', 'refunded'));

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

  ELSIF v_tx_status IN ('expire', 'cancel', 'deny', 'failure') AND COALESCE(v_order.payment_status, 'unpaid') <> 'paid' THEN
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

  ELSIF v_tx_status IN ('refund', 'partial_refund', 'chargeback') THEN
    v_next_payment_status := 'refunded';
    v_note := format('REFUND / CHARGEBACK MIDTRANS (%s): Hentikan pengiriman dan periksa mutasi di Midtrans MAP.', UPPER(v_tx_status));

    -- If goods have not been shipped yet, cancel order and restore stock atomically
    IF v_order.status IN ('pending_payment', 'packed') THEN
      v_next_status := 'cancelled';
      v_next_step := 0;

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
    SET payment_status = 'refunded',
        payment_rejection_reason = v_note,
        status = v_next_status,
        status_step = v_next_step,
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

-- 7. Atomic Admin Order Status & Delete RPCs (preserves stock & sold_count invariants)
CREATE OR REPLACE FUNCTION public.admin_update_order_status(
  p_order_id uuid,
  p_status public.order_status,
  p_status_step integer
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
  v_was_released boolean;
  v_will_release boolean;
  v_safe_step integer := LEAST(3, GREATEST(0, COALESCE(p_status_step, 0)));
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: hanya admin yang dapat memperbarui status pesanan.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  -- Block advancing an unpaid/refunded order into fulfillment states
  IF p_status IN ('packed', 'shipped', 'completed') AND COALESCE(v_order.payment_status, 'unpaid') <> 'paid' THEN
    RAISE EXCEPTION 'Pesanan belum berstatus Lunas. Konfirmasi pembayaran terlebih dahulu sebelum mengubah status ke %.', p_status;
  END IF;

  v_was_released := v_order.status IN ('cancelled', 'expired');
  v_will_release := p_status IN ('cancelled', 'expired');

  IF NOT v_was_released AND v_will_release THEN
    -- Transitioning from stock-held -> cancelled/expired: restore stock & decrement sold_count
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
  ELSIF v_was_released AND NOT v_will_release THEN
    -- Transitioning from cancelled/expired -> active: verify stock & re-deduct atomically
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

  UPDATE public.orders
  SET status = p_status,
      status_step = v_safe_step
  WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'status', p_status,
    'statusStep', v_safe_step
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_order_status(uuid, public.order_status, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_order_status(uuid, public.order_status, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_item record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: hanya admin yang dapat menghapus pesanan.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  -- Restore stock if order was still holding unshipped inventory
  IF v_order.status IN ('pending_payment', 'packed') THEN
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

  DELETE FROM public.orders WHERE id = v_order.id;

  RETURN jsonb_build_object('deleted', true, 'orderId', v_order.id, 'orderNumber', v_order.order_number);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_order(uuid) TO authenticated;

-- 8. Prevent customers from overwriting submitted payment proofs in Storage + allow admin delete
DROP POLICY IF EXISTS "Customer update own payment-proofs" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete payment-proofs" ON storage.objects;
CREATE POLICY "Admin delete payment-proofs" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'payment-proofs' AND public.is_admin());

-- 9. Seed missing multi-category Parfum SKU so DB catalog matches multi-category storefront
INSERT INTO public.products (
  id, slug, name, short_tag, tag_variant, category, filter_tags,
  price, rating, sold_count, batch_label, image_url, image_alt,
  fabric_spec, fit_silhouette, description, colorway, color_options, is_active
) VALUES (
  'obsidian-cedar-edp-100ml',
  'obsidian-cedar-eau-de-parfum-100ml',
  'Obsidian Cedar Eau de Parfum 100ml',
  'Best Seller',
  'primary',
  'UNISEX',
  ARRAY['Semua', 'Pria', 'Wanita', 'Parfum'],
  279000,
  4.9,
  168,
  NULL,
  'local:obsidian-cedar-edp-100ml',
  'Botol kaca smoked obsidian parfum Obsidian Cedar Eau de Parfum 100ml dengan tutup hitam matte di atas batu travertine',
  'Bergamot · Atlas Cedarwood · White Musk',
  '100 ml Eau de Parfum · Tahan 8–10 Jam',
  'Parfum harian berkarakter woody-clean yang dibuka dengan kesegaran bergamot lembut lalu mengendap menjadi aroma cedarwood hangat dan white musk yang bersih. Ringan dipakai di iklim tropis untuk pria maupun wanita.',
  'Smoked Obsidian 100ml',
  ARRAY['100 ml Full Bottle'],
  true
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.product_variants (product_id, size, stock, chest, length, shoulder, sleeve)
SELECT p.id, s.size, 15, 24, 28, 12, 8
FROM public.products p
CROSS JOIN (VALUES ('S'::public.garment_size), ('M'::public.garment_size), ('L'::public.garment_size), ('XL'::public.garment_size)) AS s(size)
WHERE p.id = 'obsidian-cedar-edp-100ml'
ON CONFLICT (product_id, size) DO NOTHING;

-- 10. Add missing foreign-key & operational query indexes
CREATE INDEX IF NOT EXISTS idx_order_items_product_id
  ON public.order_items(product_id);

CREATE INDEX IF NOT EXISTS idx_orders_created_at_desc
  ON public.orders(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_pending_expires_at
  ON public.orders(payment_expires_at)
  WHERE status = 'pending_payment';

NOTIFY pgrst, 'reload schema';
