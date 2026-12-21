-- ============================================================================
-- OerbanStore — Fase 10: Security, Storage Enumeration, Grants & Shipping Sync
-- ============================================================================

-- 1. Ensure complete table grants for later-phase tables (RLS still enforces row access)
GRANT SELECT ON public.promo_codes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_addresses TO authenticated;
GRANT SELECT ON public.store_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.store_settings TO authenticated;

-- 2. Prevent anonymous bucket listing/enumeration of sensitive customer payment proofs
--    (Direct public image URLs continue working via public bucket asset delivery,
--     while storage.objects metadata listing is restricted to the owner or admins.)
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

-- 3. Scope product_variants public SELECT to active products (or admins)
DROP POLICY IF EXISTS "Product variants: public read" ON public.product_variants;
CREATE POLICY "Product variants: public read" ON public.product_variants
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM public.products p
      WHERE p.id = product_id
        AND (p.is_active = true OR public.is_admin())
    )
  );

-- 4. Harden submit_payment_proof against non-HTTPS / script URI injection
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
  v_clean_url text := TRIM(COALESCE(p_proof_url, ''));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk terlebih dahulu.';
  END IF;

  IF v_clean_url = '' OR length(v_clean_url) > 2048 OR v_clean_url !~* '^https://' THEN
    RAISE EXCEPTION 'URL bukti transfer harus menggunakan tautan HTTPS yang valid.';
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

  IF v_order.status = 'expired' OR (
    v_order.status = 'pending_payment'
    AND v_order.payment_status IN ('unpaid', 'rejected')
    AND v_order.payment_expires_at <= now()
  ) THEN
    RAISE EXCEPTION 'Batas waktu pembayaran 1 jam telah berakhir.';
  END IF;

  IF v_order.payment_status = 'paid' THEN
    RAISE EXCEPTION 'Pesanan ini sudah dikonfirmasi lunas.';
  END IF;

  UPDATE public.orders
  SET payment_proof_url = v_clean_url,
      payment_proof_uploaded_at = now(),
      payment_status = 'awaiting_verification',
      payment_rejection_reason = NULL
  WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'paymentStatus', 'awaiting_verification',
    'paymentProofUrl', v_clean_url,
    'paymentProofUploadedAt', now()
  );
END;
$$;

-- 5. Sync create_order shipping tariff with store_settings (fallback: 20000 / 35000 / 500000)
--    and guard item array bounds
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

  -- Read dynamic store_settings if configured by admin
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

  -- 1. Validate & lock inventory atomically
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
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

  -- 4. Generate unique order number & payment reference
  LOOP
    v_rand := LPAD((FLOOR(1000 + RANDOM() * 9000))::integer::text, 4, '0');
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

GRANT EXECUTE ON FUNCTION public.submit_payment_proof(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_order(text, text, text, text, text, text, text, text, text, public.payment_method_id, public.shipping_method_id, text, jsonb, text[]) TO authenticated;

NOTIFY pgrst, 'reload schema';
