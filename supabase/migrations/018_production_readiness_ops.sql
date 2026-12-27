-- ============================================================================
-- OerbanStore — Migration 018:
-- 1. Indonesian Regional Shipping Cost Function & Hardened create_order RPC
-- 2. Transactional Order Notification Audit Logs (Email / WhatsApp)
-- 3. Production Runtime Error Monitoring Logs (app_error_logs)
-- ============================================================================

-- 1. Deterministic Indonesian Regional Shipping Cost Helper
-- Mirrors src/utils/shippingZones.ts identically so client estimate & server total always match.
CREATE OR REPLACE FUNCTION public.calculate_regional_shipping_cost(
  p_province text,
  p_city text,
  p_shipping_method public.shipping_method_id,
  p_subtotal integer,
  p_total_units integer,
  p_reguler_base_cost integer DEFAULT 20000,
  p_instant_base_cost integer DEFAULT 35000,
  p_free_ship_min integer DEFAULT 500000
)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_prov text := LOWER(TRIM(COALESCE(p_province, '')));
  v_city text := LOWER(TRIM(COALESCE(p_city, '')));
  v_zone text;
  v_surcharge integer := 0;
  v_is_jabodetabek boolean := false;
  v_base_reg integer := GREATEST(0, COALESCE(p_reguler_base_cost, 20000));
  v_base_inst integer := GREATEST(0, COALESCE(p_instant_base_cost, 35000));
  v_free_min integer := GREATEST(0, COALESCE(p_free_ship_min, 500000));
  v_units integer := GREATEST(1, COALESCE(p_total_units, 1));
  v_weight_grams integer := GREATEST(350, v_units * 350);
  v_billable_kg integer := GREATEST(1, CEIL(v_weight_grams / 1000.0)::integer);
  v_first_kg_rate integer;
  v_extra_kg_rate integer;
  v_raw_cost integer;
  v_subsidy integer := 0;
BEGIN
  v_is_jabodetabek :=
    (v_prov = '' AND v_city = '')
    OR v_prov = 'dki jakarta'
    OR (
      (v_prov IN ('jawa barat', 'banten', ''))
      AND (
        v_city LIKE '%jakarta%'
        OR v_city LIKE '%bogor%'
        OR v_city LIKE '%depok%'
        OR v_city LIKE '%tangerang%'
        OR v_city LIKE '%bekasi%'
      )
    );

  IF p_shipping_method = 'instant' THEN
    IF NOT v_is_jabodetabek THEN
      RAISE EXCEPTION 'Pengiriman Instant Same-Day hanya tersedia untuk wilayah Jabodetabek. Pilih pengiriman Reguler Nasional.';
    END IF;
    RETURN v_base_inst;
  END IF;

  IF v_is_jabodetabek THEN
    v_zone := 'jabodetabek';
    v_surcharge := 0;
  ELSIF v_prov IN ('dki jakarta', 'jawa barat', 'banten', 'jawa tengah', 'di yogyakarta', 'yogyakarta', 'jawa timur') THEN
    v_zone := 'jawa';
    v_surcharge := 5000;
  ELSIF v_prov IN (
    'bali', 'aceh', 'sumatera utara', 'sumatera barat', 'riau', 'kepulauan riau',
    'jambi', 'sumatera selatan', 'kepulauan bangka belitung', 'bengkulu', 'lampung'
  ) THEN
    v_zone := 'sumatera_bali';
    v_surcharge := 18000;
  ELSIF v_prov LIKE 'maluku%' OR v_prov LIKE 'papua%' THEN
    v_zone := 'maluku_papua';
    v_surcharge := 48000;
  ELSE
    v_zone := 'kalimantan_sulawesi_nt';
    v_surcharge := 28000;
  END IF;

  v_first_kg_rate := v_base_reg + v_surcharge;
  v_extra_kg_rate := ROUND(v_first_kg_rate * 0.65)::integer;
  v_raw_cost := v_first_kg_rate + ((v_billable_kg - 1) * v_extra_kg_rate);

  IF COALESCE(p_subtotal, 0) >= v_free_min AND v_raw_cost > 0 THEN
    IF v_zone IN ('jabodetabek', 'jawa') THEN
      v_subsidy := v_raw_cost;
    ELSE
      v_subsidy := LEAST(v_raw_cost, v_base_reg + 5000);
    END IF;
  END IF;

  RETURN GREATEST(0, v_raw_cost - v_subsidy);
END;
$$;

-- 2. Upgrade create_order RPC to enforce operationalStatus, maxQtyPerItem, & regional shipping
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
  v_total_units integer := 0;
  v_discount integer := 0;
  v_shipping integer := 0;
  v_total integer := 0;
  v_promo public.promo_codes%ROWTYPE;
  v_clean_promo text := NULLIF(UPPER(TRIM(COALESCE(p_promo_code, ''))), '');
  v_applied_promo text := NULL;
  v_settings jsonb := '{}'::jsonb;
  v_operational_status text := 'open';
  v_maintenance_msg text := 'Toko sedang tidak menerima pesanan baru untuk sementara.';
  v_max_qty_per_item integer := 10;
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

  SELECT COALESCE(settings, '{}'::jsonb) INTO v_settings
  FROM public.store_settings
  WHERE id = 'default';

  IF v_settings ? 'storefront' THEN
    v_operational_status := LOWER(COALESCE(v_settings -> 'storefront' ->> 'operationalStatus', 'open'));
    v_maintenance_msg := COALESCE(
      NULLIF(TRIM(COALESCE(v_settings -> 'storefront' ->> 'maintenanceMessage', '')), ''),
      v_maintenance_msg
    );
  END IF;

  IF v_operational_status <> 'open' THEN
    RAISE EXCEPTION '%', v_maintenance_msg;
  END IF;

  IF v_settings ? 'products' THEN
    v_max_qty_per_item := LEAST(10, GREATEST(1, COALESCE((v_settings -> 'products' ->> 'maxQtyPerItem')::integer, 10)));
  END IF;

  IF v_settings ? 'orders' THEN
    v_reguler_cost := GREATEST(0, COALESCE((v_settings -> 'orders' ->> 'regulerCost')::integer, 20000));
    v_instant_cost := GREATEST(0, COALESCE((v_settings -> 'orders' ->> 'instantCost')::integer, 35000));
    v_free_ship_min := GREATEST(0, COALESCE((v_settings -> 'orders' ->> 'freeShippingMinSubtotal')::integer, 500000));
    v_deadline_mins := GREATEST(15, COALESCE((v_settings -> 'orders' ->> 'paymentDeadlineMinutes')::integer, 60));
  END IF;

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
    IF v_qty IS NULL OR v_qty < 1 OR v_qty > v_max_qty_per_item THEN
      RAISE EXCEPTION 'Jumlah item harus antara 1 dan %.', v_max_qty_per_item;
    END IF;
  END LOOP;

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

    IF v_qty IS NULL OR v_qty < 1 OR v_qty > v_max_qty_per_item THEN
      RAISE EXCEPTION 'Maksimal total % pcs per varian produk dalam satu pesanan.', v_max_qty_per_item;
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
    v_total_units := v_total_units + v_qty;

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

  -- 3. Authoritative server-side Indonesian regional shipping calculation
  v_shipping := public.calculate_regional_shipping_cost(
    p_province,
    p_city,
    p_shipping_method,
    v_subtotal,
    v_total_units,
    v_reguler_cost,
    v_instant_cost,
    v_free_ship_min
  );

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

-- 3. Transactional Notification Audit Logs (Email / WhatsApp)
CREATE TABLE IF NOT EXISTS public.order_notification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_number text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('payment_paid', 'shipping_shipped', 'payment_rejected')),
  channel text NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  provider text NOT NULL DEFAULT 'none',
  recipient text NOT NULL DEFAULT '',
  status text NOT NULL CHECK (status IN ('sent', 'skipped', 'failed')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_notif_logs_lookup
  ON public.order_notification_logs(order_id, event_type, channel, status);

CREATE INDEX IF NOT EXISTS idx_order_notif_logs_created_at
  ON public.order_notification_logs(created_at DESC);

ALTER TABLE public.order_notification_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin read order notification logs" ON public.order_notification_logs;
CREATE POLICY "Admin read order notification logs" ON public.order_notification_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- 4. Production Runtime Error Monitoring Logs
CREATE TABLE IF NOT EXISTS public.app_error_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL DEFAULT 'frontend',
  level text NOT NULL DEFAULT 'error' CHECK (level IN ('error', 'warning')),
  message text NOT NULL,
  stack text,
  route text,
  user_agent text,
  release text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_error_logs_created_at
  ON public.app_error_logs(created_at DESC);

ALTER TABLE public.app_error_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin read app error logs" ON public.app_error_logs;
CREATE POLICY "Admin read app error logs" ON public.app_error_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

NOTIFY pgrst, 'reload schema';
