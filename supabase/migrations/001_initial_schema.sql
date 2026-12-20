  -- ============================================================================
  -- OerbanStore (UrbanStore) — Supabase Initial Schema, RLS, Triggers & RPC
  -- ============================================================================

  -- 1. Custom Enum Types
  DO $$ BEGIN
    CREATE TYPE public.user_role AS ENUM ('customer', 'admin');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;

  DO $$ BEGIN
    CREATE TYPE public.garment_size AS ENUM ('S', 'M', 'L', 'XL');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;

  DO $$ BEGIN
    CREATE TYPE public.product_segment AS ENUM ('PRIA', 'WANITA', 'UNISEX');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;

  DO $$ BEGIN
    CREATE TYPE public.tag_variant AS ENUM ('volt', 'primary', 'secondary', 'danger');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;

  DO $$ BEGIN
    CREATE TYPE public.payment_method_id AS ENUM ('qris', 'bca_va', 'mandiri_va', 'gopay', 'shopeepay');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;

  DO $$ BEGIN
    CREATE TYPE public.shipping_method_id AS ENUM ('reguler', 'instant');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;

  DO $$ BEGIN
    CREATE TYPE public.order_status AS ENUM ('pending_payment', 'packed', 'shipped', 'completed', 'cancelled');
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;

  -- 2. Shared Timestamp Trigger Helper
  CREATE OR REPLACE FUNCTION public.set_updated_at()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    NEW.updated_at = now();
    RETURN NEW;
  END;
  $$;

  -- 3. Profiles Table (1:1 with auth.users)
  CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email text NOT NULL,
    role public.user_role NOT NULL DEFAULT 'customer',
    customer_name text,
    phone text,
    address text,
    city text,
    postal_code text,
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

  DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
  CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

  -- Helper: Check if current authenticated user is admin
  CREATE OR REPLACE FUNCTION public.is_admin()
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public
  AS $$
    SELECT EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    );
  $$;

  -- Trigger: Auto-create customer profile on Supabase Auth signup
  CREATE OR REPLACE FUNCTION public.handle_new_user()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = public
  AS $$
  BEGIN
    INSERT INTO public.profiles (id, email, role, customer_name)
    VALUES (
      NEW.id,
      COALESCE(NEW.email, ''),
      'customer',
      NULLIF(TRIM(NEW.raw_user_meta_data ->> 'customer_name'), '')
    )
    ON CONFLICT (id) DO UPDATE
      SET email = EXCLUDED.email;
    RETURN NEW;
  END;
  $$;

  DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
  CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

  -- Trigger: Prevent non-admin users from elevating their own role
  CREATE OR REPLACE FUNCTION public.prevent_role_self_escalation()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = public
  AS $$
  BEGIN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      IF auth.role() = 'authenticated' AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'Forbidden: hanya admin yang dapat mengubah role pengguna.';
      END IF;
    END IF;
    RETURN NEW;
  END;
  $$;

  DROP TRIGGER IF EXISTS trg_profiles_prevent_role_escalation ON public.profiles;
  CREATE TRIGGER trg_profiles_prevent_role_escalation
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.prevent_role_self_escalation();

  -- 4. Products & Variants (Per-Size Stock & 1:1 Measurements)
  CREATE TABLE IF NOT EXISTS public.products (
    id text PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    short_tag text,
    tag_variant public.tag_variant DEFAULT 'primary',
    category public.product_segment NOT NULL,
    filter_tags text[] NOT NULL DEFAULT ARRAY['Semua']::text[],
    price integer NOT NULL CHECK (price >= 0),
    rating numeric(2,1) CHECK (rating IS NULL OR (rating >= 0 AND rating <= 5)),
    sold_count integer NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
    batch_label text,
    image_url text NOT NULL,
    image_alt text NOT NULL,
    fabric_spec text NOT NULL,
    fit_silhouette text NOT NULL,
    description text NOT NULL,
    colorway text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS idx_products_active ON public.products(is_active);
  CREATE INDEX IF NOT EXISTS idx_products_sold_count ON public.products(sold_count DESC);

  DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
  CREATE TRIGGER trg_products_updated_at
    BEFORE UPDATE ON public.products
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

  CREATE TABLE IF NOT EXISTS public.product_variants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id text NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    size public.garment_size NOT NULL,
    stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
    chest integer NOT NULL CHECK (chest > 0),
    length integer NOT NULL CHECK (length > 0),
    shoulder integer NOT NULL CHECK (shoulder > 0),
    sleeve integer NOT NULL CHECK (sleeve > 0),
    UNIQUE (product_id, size)
  );

  CREATE INDEX IF NOT EXISTS idx_product_variants_product ON public.product_variants(product_id);

  -- 5. Wishlists, Restock Alerts & Cart Items (Per User)
  CREATE TABLE IF NOT EXISTS public.wishlists (
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    product_id text NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, product_id)
  );

  CREATE TABLE IF NOT EXISTS public.restock_alerts (
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    product_id text NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, product_id)
  );

  CREATE TABLE IF NOT EXISTS public.cart_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    product_id text NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    size public.garment_size NOT NULL,
    quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 10),
    selected boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, product_id, size)
  );

  CREATE INDEX IF NOT EXISTS idx_cart_items_user ON public.cart_items(user_id);

  DROP TRIGGER IF EXISTS trg_cart_items_updated_at ON public.cart_items;
  CREATE TRIGGER trg_cart_items_updated_at
    BEFORE UPDATE ON public.cart_items
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

  -- 6. Promo Codes
  CREATE TABLE IF NOT EXISTS public.promo_codes (
    code text PRIMARY KEY,
    discount_percent integer NOT NULL CHECK (discount_percent BETWEEN 1 AND 90),
    min_subtotal integer NOT NULL DEFAULT 0 CHECK (min_subtotal >= 0),
    is_active boolean NOT NULL DEFAULT true,
    expires_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  -- 7. Orders & Order Items
  CREATE TABLE IF NOT EXISTS public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number text NOT NULL UNIQUE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
    customer_name text NOT NULL,
    phone text NOT NULL,
    email text,
    address text NOT NULL,
    city text NOT NULL,
    postal_code text NOT NULL,
    notes text,
    payment_method public.payment_method_id NOT NULL,
    payment_code text NOT NULL,
    shipping_method public.shipping_method_id NOT NULL,
    shipping_cost integer NOT NULL CHECK (shipping_cost >= 0),
    promo_code text REFERENCES public.promo_codes(code),
    discount_amount integer NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    subtotal_amount integer NOT NULL CHECK (subtotal_amount >= 0),
    total_amount integer NOT NULL CHECK (total_amount >= 0),
    status public.order_status NOT NULL DEFAULT 'pending_payment',
    status_step integer NOT NULL DEFAULT 0 CHECK (status_step BETWEEN 0 AND 3),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS idx_orders_user_created ON public.orders(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_orders_number ON public.orders(order_number);

  DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
  CREATE TRIGGER trg_orders_updated_at
    BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

  CREATE TABLE IF NOT EXISTS public.order_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    product_id text NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    product_name text NOT NULL,
    size public.garment_size NOT NULL,
    quantity integer NOT NULL CHECK (quantity > 0),
    unit_price integer NOT NULL CHECK (unit_price >= 0),
    image_url text NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);

  -- ============================================================================
  -- 8. Row Level Security (RLS)
  -- ============================================================================
  ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.restock_alerts ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

  -- Profiles Policies
  DROP POLICY IF EXISTS "Profiles: own or admin read" ON public.profiles;
  CREATE POLICY "Profiles: own or admin read" ON public.profiles
    FOR SELECT USING (auth.uid() = id OR public.is_admin());

  DROP POLICY IF EXISTS "Profiles: own update" ON public.profiles;
  CREATE POLICY "Profiles: own update" ON public.profiles
    FOR UPDATE USING (auth.uid() = id OR public.is_admin())
    WITH CHECK (auth.uid() = id OR public.is_admin());

  -- Products & Variants Policies (Public storefront read, Admin write)
  DROP POLICY IF EXISTS "Products: public read active or admin" ON public.products;
  CREATE POLICY "Products: public read active or admin" ON public.products
    FOR SELECT USING (is_active = true OR public.is_admin());

  DROP POLICY IF EXISTS "Products: admin manage" ON public.products;
  CREATE POLICY "Products: admin manage" ON public.products
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Product variants: public read" ON public.product_variants;
  CREATE POLICY "Product variants: public read" ON public.product_variants
    FOR SELECT USING (true);

  DROP POLICY IF EXISTS "Product variants: admin manage" ON public.product_variants;
  CREATE POLICY "Product variants: admin manage" ON public.product_variants
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

  -- Wishlists, Restock Alerts & Cart Policies (Owner only)
  DROP POLICY IF EXISTS "Wishlists: owner manage" ON public.wishlists;
  CREATE POLICY "Wishlists: owner manage" ON public.wishlists
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

  DROP POLICY IF EXISTS "Restock alerts: owner manage" ON public.restock_alerts;
  CREATE POLICY "Restock alerts: owner manage" ON public.restock_alerts
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

  DROP POLICY IF EXISTS "Cart items: owner manage" ON public.cart_items;
  CREATE POLICY "Cart items: owner manage" ON public.cart_items
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

  -- Promo Codes Policies (Admin manages; customers validate via RPC)
  DROP POLICY IF EXISTS "Promo codes: admin manage" ON public.promo_codes;
  CREATE POLICY "Promo codes: admin manage" ON public.promo_codes
    FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

  -- Orders & Order Items Policies
  DROP POLICY IF EXISTS "Orders: owner or admin read" ON public.orders;
  CREATE POLICY "Orders: owner or admin read" ON public.orders
    FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

  DROP POLICY IF EXISTS "Orders: admin update status" ON public.orders;
  CREATE POLICY "Orders: admin update status" ON public.orders
    FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

  DROP POLICY IF EXISTS "Order items: owner or admin read" ON public.order_items;
  CREATE POLICY "Order items: owner or admin read" ON public.order_items
    FOR SELECT USING (
      EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = order_id AND (o.user_id = auth.uid() OR public.is_admin())
      )
    );

  -- ============================================================================
  -- 9. RPC Functions (Promo Validation & Atomic Order Creation)
  -- ============================================================================
  CREATE OR REPLACE FUNCTION public.validate_promo_code(p_code text, p_subtotal integer)
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path = public
  AS $$
  DECLARE
    v_promo public.promo_codes%ROWTYPE;
    v_clean text := UPPER(TRIM(COALESCE(p_code, '')));
  BEGIN
    IF v_clean = '' THEN
      RETURN jsonb_build_object('valid', false, 'discount_percent', 0, 'discount_amount', 0, 'message', 'Kode promo kosong.');
    END IF;

    SELECT * INTO v_promo
    FROM public.promo_codes
    WHERE code = v_clean AND is_active = true
      AND (expires_at IS NULL OR expires_at > now());

    IF NOT FOUND THEN
      RETURN jsonb_build_object('valid', false, 'discount_percent', 0, 'discount_amount', 0, 'message', 'Kode promo tidak berlaku.');
    END IF;

    IF p_subtotal < v_promo.min_subtotal THEN
      RETURN jsonb_build_object(
        'valid', false,
        'discount_percent', v_promo.discount_percent,
        'discount_amount', 0,
        'message', format('Minimal belanja Rp %s untuk kode ini.', v_promo.min_subtotal)
      );
    END IF;

    RETURN jsonb_build_object(
      'valid', true,
      'code', v_promo.code,
      'discount_percent', v_promo.discount_percent,
      'discount_amount', ROUND(p_subtotal * (v_promo.discount_percent / 100.0))::integer,
      'message', format('Diskon %s%% aktif.', v_promo.discount_percent)
    );
  END;
  $$;

  CREATE OR REPLACE FUNCTION public.create_order(
    p_customer_name text,
    p_phone text,
    p_email text,
    p_address text,
    p_city text,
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
    v_subtotal integer := 0;
    v_discount integer := 0;
    v_shipping integer := 0;
    v_total integer := 0;
    v_promo public.promo_codes%ROWTYPE;
    v_clean_promo text := NULLIF(UPPER(TRIM(COALESCE(p_promo_code, ''))), '');
    v_applied_promo text := NULL;
    v_order_id uuid;
    v_order_number text;
    v_payment_code text;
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
      OR NULLIF(TRIM(p_city), '') IS NULL
      OR NULLIF(TRIM(p_postal_code), '') IS NULL THEN
      RAISE EXCEPTION 'Data alamat penerima belum lengkap.';
    END IF;

    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
      RAISE EXCEPTION 'Pilih minimal 1 item untuk dibayar.';
    END IF;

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

    -- 3. Server-side shipping calculation
    IF p_shipping_method = 'instant' THEN
      v_shipping := 25000;
    ELSE
      v_shipping := CASE WHEN v_subtotal >= 300000 THEN 0 ELSE 18000 END;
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
      order_number, user_id, customer_name, phone, email, address, city, postal_code, notes,
      payment_method, payment_code, shipping_method, shipping_cost,
      promo_code, discount_amount, subtotal_amount, total_amount,
      status, status_step
    ) VALUES (
      v_order_number, v_user_id, TRIM(p_customer_name), TRIM(p_phone), NULLIF(TRIM(COALESCE(p_email, '')), ''),
      TRIM(p_address), TRIM(p_city), TRIM(p_postal_code), NULLIF(TRIM(COALESCE(p_notes, '')), ''),
      p_payment_method, v_payment_code, p_shipping_method, v_shipping,
      v_applied_promo, v_discount, v_subtotal, v_total,
      'pending_payment', 0
    )
    RETURNING id INTO v_order_id;

    -- 6. Insert Order Items snapshot
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      v_size := (v_item ->> 'size')::public.garment_size;
      v_qty := (v_item ->> 'quantity')::integer;

      SELECT * INTO v_product FROM public.products WHERE id = (v_item ->> 'product_id');

      INSERT INTO public.order_items (
        order_id, product_id, product_name, size, quantity, unit_price, image_url
      ) VALUES (
        v_order_id, v_product.id, v_product.name, v_size, v_qty, v_product.price, v_product.image_url
      );

      v_order_items_json := v_order_items_json || jsonb_build_object(
        'productId', v_product.id,
        'name', v_product.name,
        'size', v_size,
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
          AND (product_id || '::' || size::text) = v_key;
      END LOOP;
    END IF;

    RETURN jsonb_build_object(
      'id', v_order_id,
      'orderNumber', v_order_number,
      'createdAt', to_char(now() AT TIME ZONE 'Asia/Jakarta', 'DD Mon YYYY, HH24:MI'),
      'customerName', TRIM(p_customer_name),
      'phone', TRIM(p_phone),
      'address', TRIM(p_address),
      'city', TRIM(p_city),
      'postalCode', TRIM(p_postal_code),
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

  GRANT EXECUTE ON FUNCTION public.validate_promo_code(text, integer) TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.create_order(text, text, text, text, text, text, text, public.payment_method_id, public.shipping_method_id, text, jsonb, text[]) TO authenticated;
