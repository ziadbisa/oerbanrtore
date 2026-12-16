-- ============================================================================
-- OerbanStore — Fase 9: Owner (Super Admin) Role & Admin Management RPCs
-- ============================================================================

-- 1. Add is_owner column to public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_owner boolean NOT NULL DEFAULT false;

-- 2. Helper: Check if current authenticated user is Owner (Super Admin)
CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_owner = true
  );
$$;

-- 3. Update handle_new_user() so ziadbisa@gmail.com automatically receives admin + owner
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
  v_is_owner boolean;
BEGIN
  v_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'customer_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'name'), '')
  );

  v_is_owner := LOWER(COALESCE(NEW.email, '')) = 'ziadbisa@gmail.com';

  INSERT INTO public.profiles (id, email, role, is_owner, customer_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    CASE WHEN v_is_owner THEN 'admin'::public.user_role ELSE 'customer'::public.user_role END,
    v_is_owner,
    v_name
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        role = CASE WHEN v_is_owner THEN 'admin'::public.user_role ELSE public.profiles.role END,
        is_owner = CASE WHEN v_is_owner THEN true ELSE public.profiles.is_owner END,
        customer_name = COALESCE(NULLIF(public.profiles.customer_name, ''), EXCLUDED.customer_name);

  RETURN NEW;
END;
$$;

-- 4. Strictly allow ONLY Owner (or SQL Admin/service_role) to change role or is_owner
CREATE OR REPLACE FUNCTION public.prevent_role_self_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_owner IS DISTINCT FROM OLD.is_owner) THEN
    IF auth.role() = 'authenticated' AND NOT public.is_owner() THEN
      RAISE EXCEPTION 'Forbidden: hanya Owner (Super Admin) yang dapat mengubah role atau status owner.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 5. Promote ziadbisa@gmail.com right now if already registered in auth.users
INSERT INTO public.profiles (id, email, role, is_owner, customer_name)
SELECT
  id,
  email,
  'admin'::public.user_role,
  true,
  COALESCE(
    NULLIF(TRIM(raw_user_meta_data ->> 'customer_name'), ''),
    NULLIF(TRIM(raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(TRIM(raw_user_meta_data ->> 'name'), '')
  )
FROM auth.users
WHERE LOWER(email) = 'ziadbisa@gmail.com'
ON CONFLICT (id) DO UPDATE
  SET role = 'admin'::public.user_role,
      is_owner = true;

-- 6. RPC: List all Admin & Owner accounts (Owner only)
CREATE OR REPLACE FUNCTION public.owner_list_admin_accounts()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'Forbidden: hanya Owner (Super Admin) yang dapat melihat daftar admin.';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', id,
          'email', email,
          'customerName', customer_name,
          'role', role,
          'isOwner', is_owner,
          'createdAt', created_at
        )
        ORDER BY is_owner DESC, created_at ASC
      )
      FROM public.profiles
      WHERE role = 'admin' OR is_owner = true
    ),
    '[]'::jsonb
  );
END;
$$;

-- 7. RPC: Add / promote a registered account to Admin by email (Owner only)
CREATE OR REPLACE FUNCTION public.owner_add_admin_by_email(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_user_id uuid;
  v_name text;
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'Forbidden: hanya Owner (Super Admin) yang dapat menambahkan admin.';
  END IF;

  v_email := LOWER(TRIM(COALESCE(p_email, '')));
  IF v_email = '' THEN
    RAISE EXCEPTION 'Masukkan alamat email yang valid.';
  END IF;

  SELECT
    id,
    COALESCE(
      NULLIF(TRIM(raw_user_meta_data ->> 'customer_name'), ''),
      NULLIF(TRIM(raw_user_meta_data ->> 'full_name'), ''),
      NULLIF(TRIM(raw_user_meta_data ->> 'name'), '')
    )
  INTO v_user_id, v_name
  FROM auth.users
  WHERE LOWER(email) = v_email
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Akun dengan email "%" belum terdaftar. Minta pengguna login atau daftar terlebih dahulu.', v_email;
  END IF;

  INSERT INTO public.profiles (id, email, role, is_owner, customer_name)
  VALUES (v_user_id, v_email, 'admin'::public.user_role, false, v_name)
  ON CONFLICT (id) DO UPDATE
    SET role = 'admin'::public.user_role
  RETURNING * INTO v_profile;

  RETURN jsonb_build_object(
    'id', v_profile.id,
    'email', v_profile.email,
    'customerName', v_profile.customer_name,
    'role', v_profile.role,
    'isOwner', v_profile.is_owner,
    'createdAt', v_profile.created_at
  );
END;
$$;

-- 8. RPC: Remove Admin access (demote back to customer, Owner only, cannot remove Owner)
CREATE OR REPLACE FUNCTION public.owner_remove_admin(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target public.profiles%ROWTYPE;
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'Forbidden: hanya Owner (Super Admin) yang dapat menghapus akses admin.';
  END IF;

  SELECT * INTO v_target
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun tidak ditemukan.';
  END IF;

  IF v_target.is_owner OR v_target.id = auth.uid() THEN
    RAISE EXCEPTION 'Akun Owner (Super Admin) tidak dapat dihapus akses adminnya.';
  END IF;

  UPDATE public.profiles
  SET role = 'customer'::public.user_role
  WHERE id = p_user_id;

  RETURN jsonb_build_object('removed', true, 'id', p_user_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION public.owner_list_admin_accounts() TO authenticated;
GRANT EXECUTE ON FUNCTION public.owner_add_admin_by_email(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.owner_remove_admin(uuid) TO authenticated;

-- Reload PostgREST schema cache so RPCs are immediately callable
NOTIFY pgrst, 'reload schema';
