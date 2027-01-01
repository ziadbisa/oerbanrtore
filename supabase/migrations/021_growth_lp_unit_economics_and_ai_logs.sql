-- ============================================================================
-- OerbanStore — Migration 021 (Growth Add-On — Option A):
-- 1. HPP / COGS in IDR (products.cost_price + order_items.unit_cost_price snapshot trigger)
-- 2. Dynamic Promo Landing Pages (/lp/:slug) + Order UTM/LP Attribution
-- 3. Privacy-Safe Funnel Telemetry (funnel_events)
-- 4. Daily Ad Spend Tracker in IDR (ad_spends)
-- 5. Deterministic SQL Unit Economics View (vw_lp_unit_economics_daily_idr)
-- 6. Closed-Loop AI 4-Pillar Strategy Logs (ai_strategy_logs)
-- 7. Strict Least-Privilege RLS & Explicit Grants (Zero 42501 errors)
-- ============================================================================

-- 1. Add HPP / Cost Price (IDR) to products & snapshot column to order_items
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS cost_price integer NOT NULL DEFAULT 0 CHECK (cost_price >= 0);

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS unit_cost_price integer NOT NULL DEFAULT 0 CHECK (unit_cost_price >= 0);

-- Automatically snapshot product HPP into order_items on every insert (zero change to create_order RPC)
CREATE OR REPLACE FUNCTION public.snapshot_order_item_cost_price()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.unit_cost_price, 0) = 0 AND NEW.product_id IS NOT NULL THEN
    SELECT COALESCE(p.cost_price, 0)
    INTO NEW.unit_cost_price
    FROM public.products p
    WHERE p.id = NEW.product_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_snapshot_order_item_cost_price ON public.order_items;
CREATE TRIGGER trg_snapshot_order_item_cost_price
  BEFORE INSERT ON public.order_items
  FOR EACH ROW EXECUTE FUNCTION public.snapshot_order_item_cost_price();

-- 2. Add nullable LP & UTM attribution columns to orders (100% backward-compatible)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS landing_page_slug text,
  ADD COLUMN IF NOT EXISTS utm_source text,
  ADD COLUMN IF NOT EXISTS utm_campaign text;

CREATE INDEX IF NOT EXISTS idx_orders_lp_slug_created
  ON public.orders(landing_page_slug, created_at DESC)
  WHERE landing_page_slug IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_utm_source_created
  ON public.orders(utm_source, created_at DESC)
  WHERE utm_source IS NOT NULL;

-- Safe RPC for newly created orders to attach LP / UTM attribution once (owner only, within 15 min)
CREATE OR REPLACE FUNCTION public.attach_order_attribution(
  p_order_id uuid,
  p_landing_page_slug text DEFAULT NULL,
  p_utm_source text DEFAULT NULL,
  p_utm_campaign text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_slug text := NULLIF(LEFT(LOWER(TRIM(COALESCE(p_landing_page_slug, ''))), 120), '');
  v_source text := NULLIF(LEFT(TRIM(COALESCE(p_utm_source, '')), 80), '');
  v_campaign text := NULLIF(LEFT(TRIM(COALESCE(p_utm_campaign, '')), 120), '');
  v_updated integer := 0;
BEGIN
  IF v_uid IS NULL OR p_order_id IS NULL THEN
    RETURN false;
  END IF;

  IF v_slug IS NULL AND v_source IS NULL AND v_campaign IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.orders
  SET landing_page_slug = COALESCE(landing_page_slug, v_slug),
      utm_source = COALESCE(utm_source, v_source),
      utm_campaign = COALESCE(utm_campaign, v_campaign)
  WHERE id = p_order_id
    AND user_id = v_uid
    AND created_at >= (now() - interval '15 minutes');

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.attach_order_attribution(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attach_order_attribution(uuid, text, text, text) TO authenticated, service_role;

-- 3. Dynamic Promo Landing Pages (/lp/:slug)
CREATE TABLE IF NOT EXISTS public.landing_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,100}$'),
  title text NOT NULL CHECK (length(trim(title)) >= 3),
  subtitle text NOT NULL DEFAULT '',
  badge_label text NOT NULL DEFAULT 'PROMO EKSKLUSIF',
  primary_product_id text NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  hero_image_url text,
  highlights jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(highlights) = 'array'),
  offer_note text,
  cta_label text NOT NULL DEFAULT 'Beli Sekarang — Checkout Instan',
  promo_code text,
  pixel_config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(pixel_config) = 'object'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_landing_pages_status_slug
  ON public.landing_pages(status, slug);

DROP TRIGGER IF EXISTS trg_landing_pages_updated_at ON public.landing_pages;
CREATE TRIGGER trg_landing_pages_updated_at
  BEFORE UPDATE ON public.landing_pages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.landing_pages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published landing pages" ON public.landing_pages;
CREATE POLICY "Public read published landing pages" ON public.landing_pages
  FOR SELECT USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage landing pages" ON public.landing_pages;
CREATE POLICY "Admin manage landing pages" ON public.landing_pages
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4. Privacy-Safe Funnel Telemetry (Zero PII; server-only write via /api/ops?action=track-funnel)
CREATE TABLE IF NOT EXISTS public.funnel_events (
  id bigserial PRIMARY KEY,
  landing_page_id uuid REFERENCES public.landing_pages(id) ON DELETE CASCADE,
  landing_page_slug text NOT NULL,
  session_id text NOT NULL,
  event_name text NOT NULL CHECK (
    event_name IN ('page_view', 'view_content', 'add_to_cart', 'initiate_checkout', 'purchase')
  ),
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  device_type text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_funnel_events_lp_date
  ON public.funnel_events(landing_page_slug, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_funnel_events_event_date
  ON public.funnel_events(event_name, created_at DESC);

ALTER TABLE public.funnel_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin read funnel events" ON public.funnel_events;
CREATE POLICY "Admin read funnel events" ON public.funnel_events
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- 5. Daily Ad Spend Tracker (IDR)
CREATE TABLE IF NOT EXISTS public.ad_spends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  spend_date date NOT NULL,
  landing_page_id uuid REFERENCES public.landing_pages(id) ON DELETE SET NULL,
  platform text NOT NULL CHECK (platform IN ('meta', 'tiktok', 'google', 'other')),
  campaign_name text NOT NULL DEFAULT '',
  amount_spent integer NOT NULL DEFAULT 0 CHECK (amount_spent >= 0),
  tax_amount integer NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  impressions integer NOT NULL DEFAULT 0 CHECK (impressions >= 0),
  clicks integer NOT NULL DEFAULT 0 CHECK (clicks >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ad_spends_date_lp
  ON public.ad_spends(spend_date DESC, landing_page_id);

ALTER TABLE public.ad_spends ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin manage ad spends" ON public.ad_spends;
CREATE POLICY "Admin manage ad spends" ON public.ad_spends
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. Deterministic-First AI 4-Pillar Strategy Logs (Closed-Loop Tracking)
CREATE TABLE IF NOT EXISTS public.ai_strategy_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_label text NOT NULL,
  focus_topic text NOT NULL DEFAULT 'all',
  grounded_metrics_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  ai_diagnosis jsonb NOT NULL DEFAULT '{}'::jsonb,
  action_status text NOT NULL DEFAULT 'proposed' CHECK (
    action_status IN ('proposed', 'adopted', 'dismissed', 'completed')
  ),
  adopted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  outcome_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_strategy_logs_created
  ON public.ai_strategy_logs(created_at DESC);

DROP TRIGGER IF EXISTS trg_ai_strategy_logs_updated_at ON public.ai_strategy_logs;
CREATE TRIGGER trg_ai_strategy_logs_updated_at
  BEFORE UPDATE ON public.ai_strategy_logs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.ai_strategy_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin manage ai strategy logs" ON public.ai_strategy_logs;
CREATE POLICY "Admin manage ai strategy logs" ON public.ai_strategy_logs
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7. Deterministic SQL Unit Economics View per Landing Page (IDR, security_invoker = true)
CREATE OR REPLACE VIEW public.vw_lp_unit_economics_daily_idr
WITH (security_invoker = true)
AS
WITH lp_funnel AS (
  SELECT
    fe.landing_page_slug AS slug,
    DATE(fe.created_at AT TIME ZONE 'Asia/Jakarta') AS report_date,
    COUNT(*) FILTER (WHERE fe.event_name = 'page_view')::integer AS page_views,
    COUNT(*) FILTER (WHERE fe.event_name = 'initiate_checkout')::integer AS checkout_starts
  FROM public.funnel_events fe
  GROUP BY 1, 2
),
lp_order_cogs AS (
  SELECT
    oi.order_id,
    SUM(
      oi.quantity * COALESCE(NULLIF(oi.unit_cost_price, 0), COALESCE(p.cost_price, 0))
    )::bigint AS order_cogs_idr
  FROM public.order_items oi
  LEFT JOIN public.products p ON p.id = oi.product_id
  GROUP BY oi.order_id
),
lp_orders AS (
  SELECT
    o.landing_page_slug AS slug,
    DATE(o.created_at AT TIME ZONE 'Asia/Jakarta') AS report_date,
    COUNT(o.id)::integer AS total_orders,
    COUNT(o.id) FILTER (WHERE o.payment_status = 'paid')::integer AS paid_orders,
    COUNT(o.id) FILTER (WHERE o.status IN ('expired', 'cancelled'))::integer AS failed_orders,
    COALESCE(SUM(o.total_amount) FILTER (WHERE o.payment_status = 'paid'), 0)::bigint AS paid_revenue_idr,
    COALESCE(SUM(c.order_cogs_idr) FILTER (WHERE o.payment_status = 'paid'), 0)::bigint AS total_cogs_idr
  FROM public.orders o
  LEFT JOIN lp_order_cogs c ON c.order_id = o.id
  WHERE o.landing_page_slug IS NOT NULL
  GROUP BY 1, 2
),
lp_ads AS (
  SELECT
    lp.slug,
    a.spend_date AS report_date,
    COALESCE(SUM(a.amount_spent + a.tax_amount), 0)::bigint AS total_ad_spend_idr,
    COALESCE(SUM(a.impressions), 0)::bigint AS total_impressions,
    COALESCE(SUM(a.clicks), 0)::bigint AS total_clicks
  FROM public.ad_spends a
  JOIN public.landing_pages lp ON lp.id = a.landing_page_id
  GROUP BY 1, 2
),
all_keys AS (
  SELECT slug, report_date FROM lp_funnel
  UNION
  SELECT slug, report_date FROM lp_orders
  UNION
  SELECT slug, report_date FROM lp_ads
)
SELECT
  lp.id AS landing_page_id,
  lp.slug,
  lp.title AS landing_page_title,
  lp.status AS landing_page_status,
  lp.primary_product_id,
  k.report_date,
  COALESCE(f.page_views, 0) AS page_views,
  COALESCE(f.checkout_starts, 0) AS checkout_starts,
  COALESCE(o.total_orders, 0) AS total_orders,
  COALESCE(o.paid_orders, 0) AS paid_orders,
  COALESCE(o.failed_orders, 0) AS failed_orders,
  CASE
    WHEN COALESCE(f.page_views, 0) > 0
      THEN ROUND((COALESCE(o.paid_orders, 0)::numeric / f.page_views) * 100, 2)
    ELSE 0::numeric
  END AS cvr_pct,
  COALESCE(o.paid_revenue_idr, 0) AS paid_revenue_idr,
  COALESCE(o.total_cogs_idr, 0) AS total_cogs_idr,
  (COALESCE(o.paid_revenue_idr, 0) - COALESCE(o.total_cogs_idr, 0)) AS gross_profit_idr,
  COALESCE(a.total_ad_spend_idr, 0) AS total_ad_spend_idr,
  COALESCE(a.total_impressions, 0) AS total_impressions,
  COALESCE(a.total_clicks, 0) AS total_clicks,
  (
    COALESCE(o.paid_revenue_idr, 0)
    - COALESCE(o.total_cogs_idr, 0)
    - COALESCE(a.total_ad_spend_idr, 0)
  ) AS net_contribution_profit_idr,
  CASE
    WHEN COALESCE(a.total_ad_spend_idr, 0) > 0
      THEN ROUND(COALESCE(o.paid_revenue_idr, 0)::numeric / a.total_ad_spend_idr, 2)
    ELSE 0::numeric
  END AS roas,
  CASE
    WHEN COALESCE(a.total_ad_spend_idr, 0) > 0
      THEN ROUND((COALESCE(o.paid_revenue_idr, 0) - COALESCE(o.total_cogs_idr, 0))::numeric / a.total_ad_spend_idr, 2)
    ELSE 0::numeric
  END AS poas
FROM public.landing_pages lp
LEFT JOIN all_keys k ON k.slug = lp.slug
LEFT JOIN lp_funnel f ON f.slug = k.slug AND f.report_date = k.report_date
LEFT JOIN lp_orders o ON o.slug = k.slug AND o.report_date = k.report_date
LEFT JOIN lp_ads a ON a.slug = k.slug AND a.report_date = k.report_date;

-- 8. Starter Seed: 1 Example Published Promo LP (inserts only if matching product exists)
INSERT INTO public.landing_pages (
  slug,
  title,
  subtitle,
  badge_label,
  primary_product_id,
  highlights,
  offer_note,
  cta_label,
  promo_code,
  status
)
SELECT
  'boxy-tee-promo',
  'Boxy Heavyweight Tee 24s — Siluet Tegas, Adem Dipakai Seharian',
  'Potongan boxy proporsional dengan kerah rib tebal anti-melar dan ukuran flatlay terverifikasi. Pembayaran QRIS & VA otomatis tanpa ribet.',
  'BESTSELLER PROMO',
  p.id,
  '["100% Heavy Combed Cotton 24s breathable untuk iklim tropis","Rib kerah tebal 3 cm yang tetap tegak setelah puluhan kali cuci","Pembayaran QRIS / BCA VA / Mandiri VA terverifikasi otomatis","Pengiriman nasional 5 zona & garansi tukar ukuran transparan"]'::jsonb,
  'Gunakan kode promo OERBAN10 (otomatis terpasang di checkout) untuk potongan 10%.',
  'Pesan Sekarang — Checkout Instan',
  'OERBAN10',
  'published'
FROM public.products p
WHERE p.id = 'boxy-tee-charcoal'
ON CONFLICT (slug) DO NOTHING;

-- 9. Explicit Least-Privilege Grants (Zero 42501 permission denied issues)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- landing_pages: anon SELECT published only (RLS); authenticated admin writes (RLS); service_role full
REVOKE ALL ON TABLE public.landing_pages FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.landing_pages FROM anon;
GRANT SELECT ON TABLE public.landing_pages TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.landing_pages TO authenticated, service_role;

-- funnel_events: ZERO anon direct access (server writes via /api/ops); admin SELECT via RLS
REVOKE ALL ON TABLE public.funnel_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.funnel_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.funnel_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.funnel_events_id_seq TO service_role;

-- ad_spends: ZERO anon access; admin ALL via RLS; service_role full
REVOKE ALL ON TABLE public.ad_spends FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ad_spends TO authenticated, service_role;

-- ai_strategy_logs: ZERO anon access; admin ALL via RLS; service_role full
REVOKE ALL ON TABLE public.ai_strategy_logs FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_strategy_logs TO authenticated, service_role;

-- Deterministic SQL View: ZERO anon access; admin SELECT (via security_invoker RLS); service_role SELECT
REVOKE ALL ON TABLE public.vw_lp_unit_economics_daily_idr FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.vw_lp_unit_economics_daily_idr TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
