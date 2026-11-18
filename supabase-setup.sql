-- =====================================================
-- FRIENDS OF SOCIETY — Supabase Database Setup
-- Run this entire file in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/zxfgtrdsgnxmrsfhvzps/sql/new
--
-- What this script does:
--   1. Enables pgcrypto for password hashing
--   2. Creates all tables
--   3. Seeds the default admin account
--   4. Creates all RPC functions
--   5. Applies Row Level Security policies
--   6. Creates the 'fos-images' storage bucket
--   7. Sets storage access policies
-- =====================================================


-- =====================================================
-- 1. EXTENSIONS
-- =====================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;


-- =====================================================
-- 2. TABLES
-- =====================================================

-- admins: FOS admin accounts (passwords bcrypt-hashed)
CREATE TABLE IF NOT EXISTS public.admins (
  id            uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  name          text        NOT NULL,
  email         text        NOT NULL UNIQUE,
  password_hash text        NOT NULL,
  created_at    timestamptz DEFAULT now()
);

-- members: community registrations (Auth user + profile)
CREATE TABLE IF NOT EXISTS public.members (
  id          uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  auth_id     uuid        REFERENCES auth.users(id) ON DELETE CASCADE,
  name        text        NOT NULL,
  email       text        NOT NULL UNIQUE,
  phone       text        NOT NULL,
  newsletter  boolean     DEFAULT false,
  created_at  timestamptz DEFAULT now()
);

-- articles: community-submitted field stories
CREATE TABLE IF NOT EXISTS public.articles (
  id               bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_name      text        NOT NULL,
  author_location  text        NOT NULL,
  title            text        NOT NULL,
  category         text        NOT NULL,
  body             text        NOT NULL,
  author_contact   text        NOT NULL,
  status           text        NOT NULL DEFAULT 'pending'
                               CHECK (status IN ('pending','approved','rejected')),
  submitted_at     timestamptz DEFAULT now(),
  approved_at      timestamptz
);

-- programs: admin-posted program listings
CREATE TABLE IF NOT EXISTS public.programs (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title       text        NOT NULL,
  category    text        NOT NULL,
  description text        NOT NULL,
  image_url   text,
  posted_at   timestamptz DEFAULT now()
);

-- events: admin-posted events
CREATE TABLE IF NOT EXISTS public.events (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title       text        NOT NULL,
  event_date  date        NOT NULL,
  location    text        NOT NULL,
  status      text        NOT NULL DEFAULT 'Upcoming'
                          CHECK (status IN ('Upcoming','Ongoing','Recurring','Completed')),
  description text        NOT NULL,
  image_url   text,
  posted_at   timestamptz DEFAULT now()
);

-- enquiries: contact form submissions
CREATE TABLE IF NOT EXISTS public.enquiries (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name         text        NOT NULL,
  email        text        NOT NULL,
  interest     text        NOT NULL,
  message      text        NOT NULL,
  submitted_at timestamptz DEFAULT now()
);


-- =====================================================
-- 3. SEED DEFAULT ADMIN
-- Password: fos2024admin
-- Change it immediately via the Admin Dashboard →
-- Change Password tab after first login.
-- =====================================================
INSERT INTO public.admins (name, email, password_hash)
VALUES (
  'FOS Admin',
  'admin@fos.org',
  crypt('fos2024admin', gen_salt('bf'))
)
ON CONFLICT (email) DO NOTHING;


-- =====================================================
-- 4. RPC FUNCTIONS
-- =====================================================

-- verify_admin: checks credentials, returns admin row
-- (SECURITY DEFINER = runs as DB owner, admins table
--  never needs to be exposed to the anon role)
CREATE OR REPLACE FUNCTION public.verify_admin(p_email text, p_password text)
RETURNS TABLE (id uuid, name text, email text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT a.id, a.name, a.email
  FROM   public.admins a
  WHERE  a.email = lower(p_email)
    AND  a.password_hash = crypt(p_password, a.password_hash);
END;
$$;

-- change_admin_password
CREATE OR REPLACE FUNCTION public.change_admin_password(
  p_email        text,
  p_old_password text,
  p_new_password text
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

-- admin_get_articles
CREATE OR REPLACE FUNCTION public.admin_get_articles()
RETURNS SETOF public.articles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN RETURN QUERY SELECT * FROM public.articles ORDER BY submitted_at DESC; END; $$;

-- admin_update_article_status
CREATE OR REPLACE FUNCTION public.admin_update_article_status(p_id bigint, p_status text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.articles
  SET status      = p_status,
      approved_at = CASE WHEN p_status = 'approved' THEN now() ELSE NULL END
  WHERE id = p_id;
END;
$$;

-- admin_insert_program
CREATE OR REPLACE FUNCTION public.admin_insert_program(
  p_title text, p_category text, p_description text, p_image_url text
)
RETURNS SETOF public.programs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  INSERT INTO public.programs (title, category, description, image_url)
  VALUES (p_title, p_category, p_description, nullif(p_image_url,''))
  RETURNING *;
END;
$$;

-- admin_delete_program
CREATE OR REPLACE FUNCTION public.admin_delete_program(p_id bigint)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN DELETE FROM public.programs WHERE id = p_id; END; $$;

-- admin_insert_event
CREATE OR REPLACE FUNCTION public.admin_insert_event(
  p_title text, p_event_date date, p_location text,
  p_status text, p_description text, p_image_url text
)
RETURNS SETOF public.events
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  INSERT INTO public.events (title, event_date, location, status, description, image_url)
  VALUES (p_title, p_event_date, p_location, p_status, p_description, nullif(p_image_url,''))
  RETURNING *;
END;
$$;

-- admin_delete_event
CREATE OR REPLACE FUNCTION public.admin_delete_event(p_id bigint)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN DELETE FROM public.events WHERE id = p_id; END; $$;

-- admin_get_members
CREATE OR REPLACE FUNCTION public.admin_get_members()
RETURNS SETOF public.members
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN RETURN QUERY SELECT * FROM public.members ORDER BY created_at DESC; END; $$;

-- admin_get_enquiries
CREATE OR REPLACE FUNCTION public.admin_get_enquiries()
RETURNS SETOF public.enquiries
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN RETURN QUERY SELECT * FROM public.enquiries ORDER BY submitted_at DESC; END; $$;


-- =====================================================
-- 5. ROW LEVEL SECURITY
-- =====================================================

-- admins: zero direct API access
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

-- members
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members_insert"      ON public.members;
DROP POLICY IF EXISTS "members_select_own"  ON public.members;
DROP POLICY IF EXISTS "members_update_own"  ON public.members;

CREATE POLICY "members_insert"     ON public.members FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "members_select_own" ON public.members FOR SELECT TO authenticated USING (auth_id = auth.uid());
CREATE POLICY "members_update_own" ON public.members FOR UPDATE TO authenticated USING (auth_id = auth.uid());

-- articles
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "articles_insert"           ON public.articles;
DROP POLICY IF EXISTS "articles_select_approved"  ON public.articles;

CREATE POLICY "articles_insert"          ON public.articles FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "articles_select_approved" ON public.articles FOR SELECT TO anon, authenticated USING (status = 'approved');

-- programs
ALTER TABLE public.programs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "programs_select" ON public.programs;
CREATE POLICY "programs_select" ON public.programs FOR SELECT TO anon, authenticated USING (true);

-- events
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "events_select" ON public.events;
CREATE POLICY "events_select" ON public.events FOR SELECT TO anon, authenticated USING (true);

-- enquiries
ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "enquiries_insert" ON public.enquiries;
CREATE POLICY "enquiries_insert" ON public.enquiries FOR INSERT TO anon, authenticated WITH CHECK (true);


-- =====================================================
-- 6. STORAGE BUCKET: fos-images
-- Public bucket — anyone can read images.
-- Only authenticated + service role can upload
-- (uploads are done via the setup tool, not the website).
-- =====================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('fos-images', 'fos-images', true)
ON CONFLICT (id) DO NOTHING;


-- =====================================================
-- 7. STORAGE POLICIES
-- =====================================================

-- Allow anyone to read (download) images
DROP POLICY IF EXISTS "fos_images_public_read" ON storage.objects;
CREATE POLICY "fos_images_public_read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'fos-images');

-- Allow anon to upload (needed for the setup tool)
DROP POLICY IF EXISTS "fos_images_upload" ON storage.objects;
CREATE POLICY "fos_images_upload"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'fos-images');

-- Allow anon to update/upsert (re-upload same filename)
DROP POLICY IF EXISTS "fos_images_update" ON storage.objects;
CREATE POLICY "fos_images_update"
  ON storage.objects FOR UPDATE
  TO anon, authenticated
  USING (bucket_id = 'fos-images');
