-- ============================================================================
-- OerbanStore — Fase 8: Google OAuth Profile Trigger & Admin Role Preservation
-- ============================================================================

-- 1. Update handle_new_user() to read Google OAuth metadata (full_name / name)
--    and NEVER downgrade existing admin roles on conflict.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
BEGIN
  v_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'customer_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'name'), '')
  );

  INSERT INTO public.profiles (id, email, role, customer_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    'customer',
    v_name
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        customer_name = COALESCE(NULLIF(public.profiles.customer_name, ''), EXCLUDED.customer_name);

  RETURN NEW;
END;
$$;

-- 2. Re-ensure admin role stays assigned to designated admin email(s)
INSERT INTO public.profiles (id, email, role)
SELECT id, email, 'admin'::public.user_role
FROM auth.users
WHERE LOWER(email) = LOWER('panda.redbud1918@eagereverest.com')
ON CONFLICT (id) DO UPDATE
  SET role = 'admin'::public.user_role;
