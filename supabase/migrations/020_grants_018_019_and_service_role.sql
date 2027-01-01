-- ============================================================================
-- OerbanStore — Migration 020:
-- Explicit Least-Privilege Grants for Migrations 018–019 & Server service_role
--
-- Fixes PostgreSQL `42501 permission denied` errors caused by missing explicit
-- table/function GRANTs on tables created in 018 & 019 and on core tables
-- queried by Vercel Serverless APIs via SUPABASE_SERVICE_ROLE_KEY.
--
-- All row-level restrictions remain enforced by existing RLS policies.
-- Safe to run multiple times (100% idempotent).
-- ============================================================================

-- 1. Schema usage
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- ============================================================================
-- 2. Migration 018: Operational Audit & Error Logs (NO anon access)
--    RLS restricts authenticated SELECT strictly to public.is_admin().
--    Server APIs write via service_role.
-- ============================================================================
REVOKE ALL ON TABLE public.order_notification_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.order_notification_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.order_notification_logs TO service_role;

REVOKE ALL ON TABLE public.app_error_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.app_error_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.app_error_logs TO service_role;

REVOKE ALL ON FUNCTION public.calculate_regional_shipping_cost(
  text, text, public.shipping_method_id, integer, integer, integer, integer, integer
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.calculate_regional_shipping_cost(
  text, text, public.shipping_method_id, integer, integer, integer, integer, integer
) TO authenticated, service_role;

-- ============================================================================
-- 3. Migration 019: Evidence-Based Urban Curation Platform (/urban)
-- ============================================================================

-- 3a. Public-readable catalog/editorial tables (anon SELECT only; admin writes via RLS)
REVOKE ALL ON TABLE
  public.content_sources,
  public.tag_dictionary,
  public.contents,
  public.content_tags,
  public.store_product_content_links
FROM PUBLIC;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE
  public.content_sources,
  public.tag_dictionary,
  public.contents,
  public.content_tags,
  public.store_product_content_links
FROM anon;

GRANT SELECT ON TABLE
  public.content_sources,
  public.tag_dictionary,
  public.contents,
  public.content_tags,
  public.store_product_content_links
TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.content_sources,
  public.tag_dictionary,
  public.contents,
  public.content_tags,
  public.store_product_content_links
TO authenticated, service_role;

-- 3b. Admin & Server Pipeline-only staging/audit tables (ZERO anon access)
REVOKE ALL ON TABLE public.raw_ingestion_items FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.raw_ingestion_items TO authenticated, service_role;

REVOKE ALL ON TABLE public.content_quality_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.content_quality_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.content_quality_logs TO service_role;

-- 3c. Member personal lifestyle profile (ZERO anon access; RLS enforces auth.uid() = user_id)
REVOKE ALL ON TABLE public.user_lifestyle_profiles FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_lifestyle_profiles TO authenticated, service_role;

-- 3d. Deterministic Urban Recommendation RPC
REVOKE ALL ON FUNCTION public.get_urban_recommendations(text, text[], text[], text[], integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_urban_recommendations(text, text[], text[], text[], integer) TO anon, authenticated, service_role;

-- ============================================================================
-- 4. Core Store Tables for Backend service_role (Midtrans, OG Meta, Sitemap,
--    Notifications, AI CS/Stylist, Admin Ops verification)
--    Does NOT alter existing anon/authenticated grants or RLS policies.
-- ============================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.products,
  public.product_variants,
  public.profiles,
  public.promo_codes,
  public.store_settings,
  public.orders,
  public.order_items,
  public.ai_rate_limits
TO service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Refresh PostgREST schema & privilege cache immediately
NOTIFY pgrst, 'reload schema';
