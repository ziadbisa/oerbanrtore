-- ============================================================================
-- OerbanStore — Editorial Content Hub & Daily Automated AI Agent Schema
-- Supports daily auto-updated News, Video, Research & Education on
-- Lifestyle, Trends, and Habit topics.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.editorial_contents (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  excerpt text NOT NULL,
  body text NOT NULL,
  key_takeaways text[] NOT NULL DEFAULT '{}'::text[],
  content_type text NOT NULL CHECK (content_type IN ('news', 'video', 'research', 'education')),
  topic text NOT NULL CHECK (topic IN ('lifestyle', 'trends', 'habit')),
  thumbnail_url text NOT NULL,
  thumbnail_alt text NOT NULL DEFAULT '',
  video_url text,
  video_duration text,
  source_name text NOT NULL DEFAULT 'Oerban Editorial Agent',
  source_url text,
  author_name text NOT NULL DEFAULT 'Oerban AI Agent',
  read_time_minutes integer NOT NULL DEFAULT 4 CHECK (read_time_minutes > 0),
  is_trending boolean NOT NULL DEFAULT false,
  is_breaking_news boolean NOT NULL DEFAULT false,
  view_count integer NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  published_at timestamptz NOT NULL DEFAULT now(),
  edition_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Jakarta')::date),
  tags text[] NOT NULL DEFAULT '{}'::text[],
  generated_by_agent boolean NOT NULL DEFAULT true,
  agent_model text,
  related_product_slugs text[] NOT NULL DEFAULT '{}'::text[],
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_editorial_contents_published_at
  ON public.editorial_contents (published_at DESC);

CREATE INDEX IF NOT EXISTS idx_editorial_contents_edition_date
  ON public.editorial_contents (edition_date DESC);

CREATE INDEX IF NOT EXISTS idx_editorial_contents_type_topic
  ON public.editorial_contents (content_type, topic);

CREATE INDEX IF NOT EXISTS idx_editorial_contents_trending
  ON public.editorial_contents (is_trending DESC, published_at DESC);

CREATE TABLE IF NOT EXISTS public.content_agent_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('success', 'fallback', 'skipped', 'error')),
  trigger_source text NOT NULL DEFAULT 'auto_daily' CHECK (trigger_source IN ('vercel_cron', 'auto_daily', 'manual_admin')),
  items_generated integer NOT NULL DEFAULT 0,
  model_used text NOT NULL DEFAULT 'gemini-3.5-flash-lite',
  summary text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_content_agent_runs_edition
  ON public.content_agent_runs (edition_date DESC, created_at DESC);

-- Enable RLS
ALTER TABLE public.editorial_contents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_agent_runs ENABLE ROW LEVEL SECURITY;

-- Public read for published editorial content
DROP POLICY IF EXISTS "Public read published editorial_contents" ON public.editorial_contents;
CREATE POLICY "Public read published editorial_contents" ON public.editorial_contents
  FOR SELECT
  USING (is_published = true OR public.is_admin());

-- Admin write access for editorial_contents
DROP POLICY IF EXISTS "Admin manage editorial_contents" ON public.editorial_contents;
CREATE POLICY "Admin manage editorial_contents" ON public.editorial_contents
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Public read latest agent run status (summary metadata only)
DROP POLICY IF EXISTS "Public read content_agent_runs" ON public.content_agent_runs;
CREATE POLICY "Public read content_agent_runs" ON public.content_agent_runs
  FOR SELECT
  USING (true);

-- Admin manage agent runs
DROP POLICY IF EXISTS "Admin manage content_agent_runs" ON public.content_agent_runs;
CREATE POLICY "Admin manage content_agent_runs" ON public.content_agent_runs
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Safe view counter RPC callable by anon & authenticated users
CREATE OR REPLACE FUNCTION public.increment_editorial_view(p_slug text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_count integer;
BEGIN
  UPDATE public.editorial_contents
  SET view_count = view_count + 1,
      updated_at = now()
  WHERE slug = p_slug
    AND is_published = true
  RETURNING view_count INTO v_new_count;

  RETURN COALESCE(v_new_count, 0);
END;
$$;

GRANT SELECT ON public.editorial_contents TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.editorial_contents TO authenticated;
GRANT SELECT ON public.content_agent_runs TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.content_agent_runs TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_editorial_view(text) TO anon, authenticated;
