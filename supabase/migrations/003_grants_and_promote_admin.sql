-- ============================================================================
-- OerbanStore — Table Grants for anon/authenticated & Promote Admin User
-- ============================================================================

-- 1. Grant schema & table privileges (RLS policies still enforce row-level access)
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.products, public.product_variants TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.products, public.product_variants, public.promo_codes TO authenticated;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cart_items, public.wishlists, public.restock_alerts TO authenticated;
GRANT SELECT, UPDATE ON public.orders TO authenticated;
GRANT SELECT ON public.order_items TO authenticated;

-- 2. Promote panda.redbud1918@eagereverest.com to admin
-- (Works whether profile row already exists or user signed up before trigger)
INSERT INTO public.profiles (id, email, role)
SELECT id, email, 'admin'::public.user_role
FROM auth.users
WHERE LOWER(email) = LOWER('panda.redbud1918@eagereverest.com')
ON CONFLICT (id) DO UPDATE
  SET role = 'admin'::public.user_role;
