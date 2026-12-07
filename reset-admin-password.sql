-- =====================================================
-- FOS Admin Fix — Run this in Supabase SQL Editor
-- https://supabase.com/dashboard/project/zxfgtrdsgnxmrsfhvzps/sql/new
-- =====================================================

-- Step 1: Enable pgcrypto (must exist before crypt() can be used)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Step 2: Recreate verify_admin now that pgcrypto is active
CREATE OR REPLACE FUNCTION public.verify_admin(p_email text, p_password text)
RETURNS TABLE (id uuid, name text, email text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT a.id, a.name, a.email
  FROM   public.admins a
  WHERE  a.email = lower(p_email)
    AND  a.password_hash = crypt(p_password, a.password_hash);
END;
$$;

-- Step 3: Recreate change_admin_password too
CREATE OR REPLACE FUNCTION public.change_admin_password(
  p_email        text,
  p_old_password text,
  p_new_password text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_count int;
BEGIN
  UPDATE public.admins
  SET    password_hash = crypt(p_new_password, gen_salt('bf'))
  WHERE  email = lower(p_email)
    AND  password_hash = crypt(p_old_password, password_hash);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count > 0;
END;
$$;

-- Step 4: Wipe and re-seed the admin account with a fresh hash
DELETE FROM public.admins WHERE email = 'admin@fos.org';

INSERT INTO public.admins (name, email, password_hash)
VALUES (
  'FOS Admin',
  'admin@fos.org',
  crypt('Fos@2024', gen_salt('bf'))
);

-- Step 5: Confirm — should return a row with the admin name and email
SELECT * FROM public.verify_admin('admin@fos.org', 'Fos@2024');
