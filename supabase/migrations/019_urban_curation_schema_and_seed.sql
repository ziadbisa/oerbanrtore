-- ============================================================================
-- OerbanStore — Migration 019:
-- Platform Kurasi Konten Gaya Hidup Berbasis Bukti (Halaman /urban)
-- PRD v2.0 Schema + Idempotent Seed (content_sources, tag_dictionary, starter contents)
-- + RLS Policies + Deterministic Recommendation RPC
-- ============================================================================

-- 1. Daftar Whitelist Sumber Terpercaya
CREATE TABLE IF NOT EXISTS public.content_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key text NOT NULL UNIQUE,
  name text NOT NULL,
  pillar text NOT NULL CHECK (pillar IN ('fitness', 'nutrition', 'skincare', 'style', 'habits')),
  source_type text NOT NULL CHECK (source_type IN ('rss_article', 'podcast_rss', 'youtube_channel', 'evergreen_ref')),
  tier smallint NOT NULL CHECK (tier IN (1, 2)),
  feed_url text NOT NULL,
  external_handle text,
  credential_note text NOT NULL,
  locale text NOT NULL DEFAULT 'global' CHECK (locale IN ('id', 'global')),
  is_auto_ingest boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  last_fetched_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Staging Data Mentah Hasil Penarikan Otomatis
CREATE TABLE IF NOT EXISTS public.raw_ingestion_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES public.content_sources(id) ON DELETE RESTRICT,
  external_id text NOT NULL,
  canonical_url text NOT NULL,
  canonical_url_hash char(64) NOT NULL UNIQUE,
  raw_title text NOT NULL,
  raw_body_or_transcript text,
  published_at timestamptz,
  quality_score smallint NOT NULL DEFAULT 0 CHECK (quality_score BETWEEN 0 AND 100),
  red_flag_severity text NOT NULL DEFAULT 'NONE' CHECK (red_flag_severity IN ('NONE', 'SOFT', 'HARD')),
  red_flag_matches text[] NOT NULL DEFAULT '{}',
  has_sensitive_medical_trigger boolean NOT NULL DEFAULT false,
  pipeline_status text NOT NULL DEFAULT 'PENDING' CHECK (
    pipeline_status IN ('PENDING', 'READY_FOR_SYNTHESIS', 'HUMAN_REVIEW', 'SYNTHESIZED', 'REJECTED')
  ),
  ingested_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Kamus Tag Resmi Tertutup
CREATE TABLE IF NOT EXISTS public.tag_dictionary (
  slug text PRIMARY KEY,
  pillar text NOT NULL CHECK (pillar IN ('fitness', 'nutrition', 'skincare', 'style', 'habits', 'general')),
  tag_group text NOT NULL CHECK (tag_group IN ('hard_attribute', 'goal', 'context', 'ingredient_or_method')),
  label_id text NOT NULL
);

-- 4. Konten Final Terkurasi untuk Website & Aplikasi
CREATE TABLE IF NOT EXISTS public.contents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raw_item_id uuid UNIQUE REFERENCES public.raw_ingestion_items(id) ON DELETE SET NULL,
  source_id uuid NOT NULL REFERENCES public.content_sources(id) ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  pillar text NOT NULL CHECK (pillar IN ('fitness', 'nutrition', 'skincare', 'style', 'habits')),
  content_format text NOT NULL CHECK (
    content_format IN ('playbook', 'video_companion', 'fact_check', 'buying_criteria')
  ),
  verdict_badge text CHECK (verdict_badge IN ('PROVEN', 'CONDITIONAL', 'SKIP') OR verdict_badge IS NULL),
  tldr_points jsonb NOT NULL CHECK (jsonb_typeof(tldr_points) = 'array' AND jsonb_array_length(tldr_points) BETWEEN 3 AND 5),
  body_markdown text NOT NULL,
  video_embed_url text,
  video_timestamps jsonb,
  action_today text NOT NULL CHECK (length(trim(action_today)) >= 10),
  primary_source_url text NOT NULL,
  primary_source_label text NOT NULL,
  quality_score smallint NOT NULL CHECK (quality_score BETWEEN 60 AND 100),
  read_time_minutes smallint NOT NULL CHECK (read_time_minutes BETWEEN 1 AND 30),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_contents_updated_at ON public.contents;
CREATE TRIGGER trg_contents_updated_at
  BEFORE UPDATE ON public.contents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Relasi Konten <-> Tag Tervalidasi
CREATE TABLE IF NOT EXISTS public.content_tags (
  content_id uuid NOT NULL REFERENCES public.contents(id) ON DELETE CASCADE,
  tag_slug text NOT NULL REFERENCES public.tag_dictionary(slug) ON DELETE RESTRICT,
  PRIMARY KEY (content_id, tag_slug)
);

-- 6. Log Audit Penilaian Deterministik
CREATE TABLE IF NOT EXISTS public.content_quality_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raw_item_id uuid NOT NULL REFERENCES public.raw_ingestion_items(id) ON DELETE CASCADE,
  score_breakdown jsonb NOT NULL,
  decision text NOT NULL,
  evaluated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Jembatan Ringan ke Store Eksisting (Loose Coupling — store_product_id TEXT matches public.products.id)
CREATE TABLE IF NOT EXISTS public.store_product_content_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id uuid NOT NULL REFERENCES public.contents(id) ON DELETE CASCADE,
  store_product_id text NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  match_reason text NOT NULL,
  display_order smallint NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (content_id, store_product_id)
);

-- 8. Fondasi Profil Data Real Konsumen (Siap Fase 2 Paid App)
CREATE TABLE IF NOT EXISTS public.user_lifestyle_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  skin_type text CHECK (skin_type IN ('oily_skin', 'dry_skin', 'combination_skin', 'sensitive_skin', 'normal_skin')),
  skin_concerns text[] NOT NULL DEFAULT '{}',
  workout_env text CHECK (workout_env IN ('home_workout', 'gym_workout')),
  diet_goal text CHECK (diet_goal IN ('calorie_deficit', 'maintenance', 'lean_bulk')),
  color_undertone text CHECK (color_undertone IN ('warm_undertone', 'cool_undertone', 'neutral_undertone')),
  daily_time_budget_min smallint CHECK (daily_time_budget_min BETWEEN 5 AND 180),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contents_pillar_status ON public.contents (pillar, status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_raw_items_status ON public.raw_ingestion_items (pipeline_status, ingested_at DESC);
CREATE INDEX IF NOT EXISTS idx_content_tags_slug ON public.content_tags (tag_slug);
CREATE INDEX IF NOT EXISTS idx_sources_auto_ingest ON public.content_sources (is_active, is_auto_ingest, pillar);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.content_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.raw_ingestion_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tag_dictionary ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_quality_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_product_content_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_lifestyle_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active content sources" ON public.content_sources;
CREATE POLICY "Public read active content sources" ON public.content_sources
  FOR SELECT USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage content sources" ON public.content_sources;
CREATE POLICY "Admin manage content sources" ON public.content_sources
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin manage raw ingestion items" ON public.raw_ingestion_items;
CREATE POLICY "Admin manage raw ingestion items" ON public.raw_ingestion_items
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public read tag dictionary" ON public.tag_dictionary;
CREATE POLICY "Public read tag dictionary" ON public.tag_dictionary
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin manage tag dictionary" ON public.tag_dictionary;
CREATE POLICY "Admin manage tag dictionary" ON public.tag_dictionary
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public read published contents" ON public.contents;
CREATE POLICY "Public read published contents" ON public.contents
  FOR SELECT USING (status = 'PUBLISHED' OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage contents" ON public.contents;
CREATE POLICY "Admin manage contents" ON public.contents
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public read content tags" ON public.content_tags;
CREATE POLICY "Public read content tags" ON public.content_tags
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin manage content tags" ON public.content_tags;
CREATE POLICY "Admin manage content tags" ON public.content_tags
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin read quality logs" ON public.content_quality_logs;
CREATE POLICY "Admin read quality logs" ON public.content_quality_logs
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Public read active store product content links" ON public.store_product_content_links;
CREATE POLICY "Public read active store product content links" ON public.store_product_content_links
  FOR SELECT USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage store product content links" ON public.store_product_content_links;
CREATE POLICY "Admin manage store product content links" ON public.store_product_content_links
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "User manage own lifestyle profile" ON public.user_lifestyle_profiles;
CREATE POLICY "User manage own lifestyle profile" ON public.user_lifestyle_profiles
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- SEED DATA IDEMPOTEN: content_sources (25 sumber terverifikasi dari seed_sources_and_tags.sql)
-- ============================================================================
INSERT INTO public.content_sources (
  source_key, name, pillar, source_type, tier, feed_url,
  external_handle, credential_note, locale, is_auto_ingest, is_active
) VALUES
  -- FITNESS (Auto-Ingestion Aktif)
  ('sciencedaily_health', 'ScienceDaily - Health & Medicine', 'fitness', 'rss_article', 1,
   'https://www.sciencedaily.com/rss/health_medicine.xml', NULL,
   'Agregasi rilis riset universitas & jurnal peer-reviewed (~37 studi/minggu)', 'global', TRUE, TRUE),
  ('stronger_by_science', 'Stronger By Science Podcast', 'fitness', 'podcast_rss', 1,
   'https://feeds.simplecast.com/x0Y0_z_f', NULL,
   'Dipimpin Greg Nuckols (MS Exercise Science), riset hipertrofi & kekuatan', 'global', TRUE, TRUE),
  ('jeff_nippard', 'Jeff Nippard', 'fitness', 'youtube_channel', 2,
   'https://www.youtube.com/@JeffNippard', '@JeffNippard',
   'BSc, komunikator sains kebugaran & natural bodybuilder berbasis riset', 'global', TRUE, TRUE),
  ('renaissance_periodization', 'Renaissance Periodization', 'fitness', 'youtube_channel', 2,
   'https://www.youtube.com/@RenaissancePeriodization', '@RenaissancePeriodization',
   'Dr. Mike Israetel (PhD Sport Physiology), volume latihan & pemulihan', 'global', TRUE, TRUE),
  ('caroline_girvan', 'Caroline Girvan', 'fitness', 'youtube_channel', 2,
   'https://www.youtube.com/@CarolineGirvan', '@CarolineGirvan',
   'Pelatih home workout dumbbell berbasis progressive overload (seri EPIC)', 'global', TRUE, TRUE),
  ('twoninefit_id', '2Nine Fit Indonesia (Bobby Ida)', 'fitness', 'youtube_channel', 2,
   'https://www.youtube.com/feeds/videos.xml?channel_id=UC945wnLjlNQoCTaPcSNh3hw', '@2NineFitIndonesia',
   'Edukator kebugaran, nutrisi, dan suplemen praktis lokal Indonesia', 'id', TRUE, TRUE),
  ('dunia_ade_rai', 'Dunia Ade Rai', 'fitness', 'youtube_channel', 2,
   'https://www.youtube.com/@duniaaderai6302', '@duniaaderai6302',
   'Praktisi kebugaran senior Indonesia, edukasi pola makan & otot jangka panjang', 'id', TRUE, TRUE),

  -- NUTRITION (Auto-Ingestion Aktif)
  ('nutritionfacts_podcast', 'NutritionFacts.org (Dr. Greger)', 'nutrition', 'podcast_rss', 1,
   'https://nutritionfacts.org/audio/feed/podcast/', NULL,
   'Lembaga nirlaba non-komersial tanpa sponsor, ulasan studi nutrisi peer-reviewed', 'global', TRUE, TRUE),
  ('biolayne', 'BioLayne (Dr. Layne Norton)', 'nutrition', 'youtube_channel', 2,
   'https://www.youtube.com/@biolayne', '@biolayne',
   'PhD Nutritional Sciences, fat loss & adaptasi metabolisme berbasis bukti', 'global', TRUE, TRUE),
  ('nutrition_made_simple', 'Nutrition Made Simple (Dr. Gil Carvalho)', 'nutrition', 'youtube_channel', 2,
   'https://www.youtube.com/@NutritionMadeSimple', '@NutritionMadeSimple',
   'Dokter & edukator sains nutrisi objektif', 'global', TRUE, TRUE),
  ('abbey_sharp', 'Abbey Sharp', 'nutrition', 'youtube_channel', 2,
   'https://www.youtube.com/@AbbeySharp', '@AbbeySharp',
   'Registered Dietitian (RD), cek fakta tren diet ekstrem', 'global', TRUE, TRUE),

  -- SKINCARE (Auto-Ingestion Aktif)
  ('lab_muffin_rss', 'Lab Muffin Beauty Science', 'skincare', 'rss_article', 1,
   'https://labmuffin.com/feed/', '@labmuffinbeautyscience',
   'Dr. Michelle Wong (PhD Kimia & Cosmetic Chemist), sains formulasi & sunscreen', 'global', TRUE, TRUE),
  ('dr_dray', 'Dr. Dray', 'skincare', 'youtube_channel', 2,
   'https://www.youtube.com/@DrDrayzday', '@DrDrayzday',
   'Board-certified dermatologist, rutinitas klinis & ulasan bahan aktif', 'global', TRUE, TRUE),
  ('doctorly', 'Doctorly (Dr. Shah & Dr. Maxfield)', 'skincare', 'youtube_channel', 2,
   'https://www.youtube.com/@Doctorly', '@Doctorly',
   'Board-certified dermatologists, edukasi jenis kulit & produk', 'global', TRUE, TRUE),

  -- STYLE (Auto-Ingestion Aktif)
  ('real_men_real_style', 'Real Men Real Style', 'style', 'rss_article', 2,
   'https://realmenrealstyle.com/feed', '@RealMenRealStyle',
   'Panduan fit pakaian, warna, dan grooming pria praktis', 'global', TRUE, TRUE),
  ('body_and_style', 'Ellie-Jean Royden (Body & Style)', 'style', 'youtube_channel', 2,
   'https://www.youtube.com/@elliejeanroyden', '@elliejeanroyden',
   'Style analyst: body matrix, color analysis, dan capsule wardrobe', 'global', TRUE, TRUE),
  ('color_class', 'Color Class', 'style', 'youtube_channel', 2,
   'https://www.youtube.com/@ColorClassInc', '@ColorClassInc',
   'Edukasi analisis warna musiman & efisiensi capsule wardrobe', 'global', TRUE, TRUE),

  -- HABITS & LIFESTYLE (Auto-Ingestion Aktif)
  ('bmj_journals_rss', 'BMJ Journals', 'habits', 'rss_article', 1,
   'https://journals.bmj.com/rss-feeds', NULL,
   'Portal RSS jurnal medis peer-reviewed untuk riset kesehatan & perilaku', 'global', TRUE, TRUE),
  ('huberman_lab', 'Huberman Lab', 'habits', 'youtube_channel', 2,
   'https://www.youtube.com/@hubermanlab', '@hubermanlab',
   'Dr. Andrew Huberman, protokol tidur, fokus, dan kebiasaan harian berbasis sains', 'global', TRUE, TRUE),

  -- EVERGREEN & DATABASE RUJUKAN (is_auto_ingest = FALSE)
  ('mayo_clinic_fitness', 'Mayo Clinic Press - Nutrition & Fitness', 'fitness', 'evergreen_ref', 1,
   'https://mcpress.mayoclinic.org/nutrition-fitness/', NULL,
   'Referensi klinis latihan & manajemen berat badan', 'global', FALSE, TRUE),
  ('examine_com', 'Examine.com', 'nutrition', 'evergreen_ref', 1,
   'https://examine.com/', NULL,
   'Database independen tanpa sponsor merangkum 10.000+ studi nutrisi & suplemen', 'global', FALSE, TRUE),
  ('harvard_nutrition', 'Harvard T.H. Chan - The Nutrition Source', 'nutrition', 'evergreen_ref', 1,
   'https://nutritionsource.hsph.harvard.edu/healthy-eating-plate/', NULL,
   'Panduan Healthy Eating Plate berbasis riset murni', 'global', FALSE, TRUE),
  ('alodokter_id', 'Alodokter', 'nutrition', 'evergreen_ref', 1,
   'https://www.alodokter.com/', NULL,
   'Portal referensi medis lokal Indonesia yang ditinjau dokter', 'id', FALSE, TRUE),
  ('dermnet_nz', 'DermNet New Zealand', 'skincare', 'evergreen_ref', 1,
   'https://dermnetnz.org/', NULL,
   '2.500+ topik dermatologi ditinjau spesialis kulit New Zealand Dermatological Society', 'global', FALSE, TRUE),
  ('aad_org', 'American Academy of Dermatology (AAD)', 'skincare', 'evergreen_ref', 1,
   'https://www.aad.org/', NULL,
   'Standar medis klasifikasi 5 jenis kulit & rutinitas dasar 3-4 langkah', 'global', FALSE, TRUE),
  ('incidecoder', 'INCIDecoder', 'skincare', 'evergreen_ref', 1,
   'https://incidecoder.com/', NULL,
   'Database fungsi & tingkat iritasi bahan aktif skincare', 'global', FALSE, TRUE),
  ('james_clear_evergreen', 'James Clear (Atomic Habits)', 'habits', 'evergreen_ref', 2,
   'https://jamesclear.com/habits', NULL,
   'Referensi evergreen habit stacking & perubahan perilaku (RSS tidak aktif)', 'global', FALSE, TRUE)
ON CONFLICT (source_key) DO UPDATE SET
  name = EXCLUDED.name,
  feed_url = EXCLUDED.feed_url,
  tier = EXCLUDED.tier,
  is_auto_ingest = EXCLUDED.is_auto_ingest,
  is_active = EXCLUDED.is_active;

-- ============================================================================
-- SEED DATA IDEMPOTEN: tag_dictionary (77 tag resmi tertutup)
-- ============================================================================
INSERT INTO public.tag_dictionary (slug, pillar, tag_group, label_id) VALUES
  -- FITNESS
  ('beginner', 'fitness', 'hard_attribute', 'Pemula'),
  ('intermediate', 'fitness', 'hard_attribute', 'Menengah'),
  ('advanced', 'fitness', 'hard_attribute', 'Lanjutan'),
  ('fat_loss', 'fitness', 'goal', 'Penurunan Lemak'),
  ('hypertrophy', 'fitness', 'goal', 'Pembentukan Otot'),
  ('strength', 'fitness', 'goal', 'Kekuatan Fisik'),
  ('mobility', 'fitness', 'goal', 'Mobilitas & Fleksibilitas'),
  ('home_workout', 'fitness', 'context', 'Latihan di Rumah'),
  ('gym_workout', 'fitness', 'context', 'Latihan di Gym'),
  ('no_equipment', 'fitness', 'context', 'Tanpa Alat'),
  ('dumbbell_only', 'fitness', 'context', 'Hanya Dumbbell'),
  ('under_20min', 'fitness', 'context', 'Di Bawah 20 Menit'),
  ('progressive_overload', 'fitness', 'ingredient_or_method', 'Progressive Overload'),
  ('calisthenics', 'fitness', 'ingredient_or_method', 'Kalistenik'),
  ('hiit', 'fitness', 'ingredient_or_method', 'HIIT'),
  ('recovery', 'fitness', 'ingredient_or_method', 'Pemulihan Otot'),

  -- NUTRITION
  ('omnivore', 'nutrition', 'hard_attribute', 'Omnivora'),
  ('plant_based', 'nutrition', 'hard_attribute', 'Nabati'),
  ('halal_local', 'nutrition', 'hard_attribute', 'Menu Lokal Halal'),
  ('calorie_deficit', 'nutrition', 'goal', 'Defisit Kalori'),
  ('maintenance', 'nutrition', 'goal', 'Jaga Berat Badan'),
  ('lean_bulk', 'nutrition', 'goal', 'Naik Massa Otot'),
  ('blood_sugar', 'nutrition', 'goal', 'Kontrol Gula Darah'),
  ('busy_schedule', 'nutrition', 'context', 'Jadwal Sibuk'),
  ('budget_friendly', 'nutrition', 'context', 'Hemat Anggaran'),
  ('meal_prep', 'nutrition', 'context', 'Meal Prep'),
  ('high_protein', 'nutrition', 'ingredient_or_method', 'Tinggi Protein'),
  ('whole_grains', 'nutrition', 'ingredient_or_method', 'Karbohidrat Utuh'),
  ('intermittent_fasting', 'nutrition', 'ingredient_or_method', 'Intermittent Fasting'),
  ('supplements', 'nutrition', 'ingredient_or_method', 'Suplemen'),

  -- SKINCARE
  ('oily_skin', 'skincare', 'hard_attribute', 'Kulit Berminyak'),
  ('dry_skin', 'skincare', 'hard_attribute', 'Kulit Kering'),
  ('combination_skin', 'skincare', 'hard_attribute', 'Kulit Kombinasi'),
  ('sensitive_skin', 'skincare', 'hard_attribute', 'Kulit Sensitif'),
  ('normal_skin', 'skincare', 'hard_attribute', 'Kulit Normal'),
  ('acne_control', 'skincare', 'goal', 'Kontrol Jerawat'),
  ('skin_barrier', 'skincare', 'goal', 'Perbaikan Skin Barrier'),
  ('brightening', 'skincare', 'goal', 'Mencerahkan Kulit'),
  ('anti_aging', 'skincare', 'goal', 'Anti-Penuaan'),
  ('tropical_climate', 'skincare', 'context', 'Iklim Tropis'),
  ('minimalist_3step', 'skincare', 'context', 'Rutinitas Minimalis 3 Langkah'),
  ('fragrance_free', 'skincare', 'context', 'Bebas Pewangi'),
  ('salicylic_acid', 'skincare', 'ingredient_or_method', 'Salicylic Acid (BHA)'),
  ('niacinamide', 'skincare', 'ingredient_or_method', 'Niacinamide'),
  ('retinol', 'skincare', 'ingredient_or_method', 'Retinol / Retinoid'),
  ('ceramide', 'skincare', 'ingredient_or_method', 'Ceramide'),
  ('spf30_plus', 'skincare', 'ingredient_or_method', 'Sunscreen SPF 30+'),

  -- STYLE
  ('menswear', 'style', 'hard_attribute', 'Gaya Pria'),
  ('womenswear', 'style', 'hard_attribute', 'Gaya Wanita'),
  ('warm_undertone', 'style', 'hard_attribute', 'Undertone Hangat'),
  ('cool_undertone', 'style', 'hard_attribute', 'Undertone Dingin'),
  ('neutral_undertone', 'style', 'hard_attribute', 'Undertone Netral'),
  ('capsule_wardrobe', 'style', 'goal', 'Capsule Wardrobe'),
  ('body_proportion', 'style', 'goal', 'Proporsi Tubuh'),
  ('grooming_basics', 'style', 'goal', 'Grooming Dasar'),
  ('tropical_breathable', 'style', 'context', 'Bahan Sejuk Tropis'),
  ('work_smart_casual', 'style', 'context', 'Smart Casual Kerja'),
  ('daily_casual', 'style', 'context', 'Kasual Harian'),
  ('worth_it_basics', 'style', 'context', 'Item Dasar Worth It'),
  ('color_analysis', 'style', 'ingredient_or_method', 'Analisis Warna'),
  ('fit_tailoring', 'style', 'ingredient_or_method', 'Ketepatan Fit'),
  ('layering_light', 'style', 'ingredient_or_method', 'Layering Ringan'),

  -- HABITS
  ('morning_person', 'habits', 'hard_attribute', 'Tipe Pagi'),
  ('night_owl', 'habits', 'hard_attribute', 'Tipe Malam'),
  ('office_worker', 'habits', 'hard_attribute', 'Pekerja Kantoran'),
  ('sleep_quality', 'habits', 'goal', 'Kualitas Tidur'),
  ('deep_focus', 'habits', 'goal', 'Fokus Mendalam'),
  ('energy_management', 'habits', 'goal', 'Manajemen Energi'),
  ('consistency', 'habits', 'goal', 'Konsistensi Kebiasaan'),
  ('zero_cost', 'habits', 'context', 'Tanpa Biaya'),
  ('under_10min', 'habits', 'context', 'Di Bawah 10 Menit'),
  ('daily_routine', 'habits', 'context', 'Rutinitas Harian'),
  ('habit_stacking', 'habits', 'ingredient_or_method', 'Habit Stacking'),
  ('circadian_light', 'habits', 'ingredient_or_method', 'Cahaya Sirkadian'),
  ('dopamine_control', 'habits', 'ingredient_or_method', 'Kontrol Dopamin')
ON CONFLICT (slug) DO UPDATE SET
  pillar = EXCLUDED.pillar,
  tag_group = EXCLUDED.tag_group,
  label_id = EXCLUDED.label_id;

-- ============================================================================
-- SEED STARTER CURATED CONTENTS (10 Konten Lintas 5 Pilar & 4 Format Editorial)
-- ============================================================================
INSERT INTO public.contents (
  source_id, slug, title, pillar, content_format, verdict_badge,
  tldr_points, body_markdown, video_embed_url, video_timestamps,
  action_today, primary_source_url, primary_source_label,
  quality_score, read_time_minutes, status, published_at
)
SELECT
  cs.id,
  v.slug,
  v.title,
  v.pillar,
  v.content_format,
  v.verdict_badge,
  v.tldr_points::jsonb,
  v.body_markdown,
  v.video_embed_url,
  v.video_timestamps::jsonb,
  v.action_today,
  v.primary_source_url,
  v.primary_source_label,
  v.quality_score,
  v.read_time_minutes,
  'PUBLISHED',
  v.published_at::timestamptz
FROM (VALUES
  (
    'stronger_by_science',
    'playbook-progressive-overload-pemula-di-rumah',
    'Playbook Progressive Overload 20 Menit untuk Pemula di Rumah',
    'fitness', 'playbook', NULL,
    '["Otot bertumbuh karena peningkatan stimulus bertahap (beban, repetisi, atau tempo), bukan sekadar rasa pegal.","Pemula cukup 3 sesi full-body per minggu dengan 6–10 set efektif per kelompok otot besar.","Catat repetisi terakhir di tiap sesi; naikkan beban atau variasi gerakan begitu melampaui rentang target.","Istirahat 90–120 detik antar set utama menjaga kualitas gerakan dan output tenaga."]',
    E'## Mengapa Banyak Latihan di Rumah Stagnan?\nSebagian besar pemula mengulang video latihan acak setiap hari tanpa melacak progres beban atau repetisi. Berdasarkan tinjauan riset hipertrofi dari Stronger By Science, sinyal adaptasi otot terjadi saat otot menghadapi tantangan mekanis yang sedikit lebih tinggi dari pekan sebelumnya.\n\n## Protokol 3 Hari (Di Bawah 20 Menit)\n- **Gerakan Dorong (Push):** Push-up miring atau lantai — 3 set × 8–12 repetisi.\n- **Gerakan Tarik (Pull):** Dumbbell row atau inverted towel row — 3 set × 10–12 repetisi.\n- **Kaki (Lower Body):** Goblet squat atau split squat — 3 set × 10–15 repetisi.\n- **Core:** Dead bug atau plank terkontrol — 2 set × 45 detik.',
    NULL, NULL,
    'Siapkan catatan di ponsel dan tulis 3 gerakan dasar hari ini (push, pull, squat) lengkap dengan jumlah repetisi bersih yang sanggup Anda selesaikan.',
    'https://www.strongerbyscience.com/complete-strength-training-guide/',
    'Stronger By Science — Complete Training Guide',
    95, 4, '2026-12-20T08:00:00Z'
  ),
  (
    'twoninefit_id',
    'video-companion-latihan-beban-vs-kardio-fat-loss',
    'Latihan Beban vs Kardio untuk Fat Loss: Mana yang Lebih Worth It?',
    'fitness', 'video_companion', NULL,
    '["Defisit kalori tetap menjadi penentu utama turunnya lemak tubuh, bukan jenis keringat saat olahraga.","Latihan beban mempertahankan massa otot saat defisit kalori sehingga bentuk badan tetap kencang.","Jalan kaki harian (NEAT 7.000–10.000 langkah) lebih konsisten dijaga dibanding HIIT ekstrem setiap hari."]',
    E'## Ringkasan 60 Detik Konteks Lokal\nBanyak pemula langsung memaksakan HIIT berat 7 hari seminggu saat ingin menurunkan berat badan. Dampaknya nafsu makan melonjak dan berhenti di pekan kedua.\n\n## Kombinasi Paling Realistis\n- **Prioritas 1:** Latihan beban 3× seminggu (30–40 menit).\n- **Prioritas 2:** Jalan kaki santai 15–20 menit setelah makan.\n- **Prioritas 3:** Kardio intensitas sedang 1–2× seminggu.',
    NULL,
    '[{"time":"00:00","label":"Mitos keringat & pembakaran lemak lokal"},{"time":"03:15","label":"Peran latihan beban menjaga metabolisme saat defisit"},{"time":"06:40","label":"Strategi jalan kaki (NEAT) bagi pekerja kantoran"},{"time":"09:20","label":"Jadwal mingguan realistis untuk pemula"}]',
    'Tambahkan target jalan kaki santai 15 menit setelah makan malam hari ini dan jadwalkan 3 sesi latihan beban untuk pekan ini.',
    'https://www.youtube.com/@2NineFitIndonesia',
    '2Nine Fit Indonesia (Bobby Ida) — YouTube Channel',
    84, 3, '2026-12-18T08:00:00Z'
  ),
  (
    'harvard_nutrition',
    'adaptasi-healthy-eating-plate-menu-warteg-halal',
    'Adaptasi Healthy Eating Plate untuk Menu Warteg & Bekal Halal Harian',
    'nutrition', 'playbook', NULL,
    '["Gunakan komposisi piring visual: 1/2 sayur, 1/4 protein berkualitas, 1/4 karbohidrat utuh — tanpa ribet timbang gram.","Menu lokal halal seperti tempe, telur, dada ayam bakar, dan tumis sayur mudah memenuhi target protein.","Kurangi kalori cair (es teh manis & kopi susu gula aren) terlebih dahulu sebelum memotong nasi secara ekstrem."]',
    E'## Mengapa Diet Ketat Sering Gagal di Minggu Kedua?\nDiet yang memaksa bahan impor mahal sulit dipertahankan di tengah jadwal sibuk. Prinsip Healthy Eating Plate dari Harvard T.H. Chan sangat mudah diadaptasi ke warung makan lokal halal.\n\n## Formula Pesan Makan Siang\n- **Protein (1/4 piring+):** Dada ayam bakar/pepes ikan + tempe atau telur rebus.\n- **Sayur (1/2 piring):** Capcay kuah atau tumis sayuran segar.\n- **Karbohidrat (1/4 piring):** Nasi merah atau setengah porsi nasi putih.\n- **Minuman:** Air mineral atau teh tawar.',
    NULL, NULL,
    'Pada makan siang hari ini, tukar minuman manis dengan air mineral atau teh tawar dan tambah satu porsi protein ekstra (telur rebus atau tempe).',
    'https://nutritionsource.hsph.harvard.edu/healthy-eating-plate/',
    'Harvard T.H. Chan — The Healthy Eating Plate',
    95, 4, '2026-12-19T08:00:00Z'
  ),
  (
    'examine_com',
    'worth-it-vs-skip-suplemen-creatine-monohydrate',
    'Worth It vs Skip: Suplemen Creatine Monohydrate untuk Latihan & Fokus',
    'nutrition', 'fact_check', 'PROVEN',
    '["Creatine Monohydrate adalah salah satu suplemen dengan bukti klinis terkuat untuk kekuatan otot dan performa repetisi.","Dosis standar 3–5 gram per hari sudah cukup; fase loading dosis tinggi tidak wajib.","Pilih jenis Monohydrate murni tanpa campuran mahal — versi HCL tidak terbukti lebih unggul."]',
    E'## Putusan Bukti: PROVEN (Worth It)\nMenurut rangkuman independen Examine.com terhadap ratusan uji klinis acak (RCT), Creatine Monohydrate secara konsisten meningkatkan simpanan fosfokreatin otot untuk tenaga eksplosif.\n\n## Yang Perlu Di-Skip\n- **Fase loading 20g/hari:** Tidak wajib dan sering memicu rasa kurang nyaman di lambung.',
    NULL, NULL,
    'Sebelum membeli suplemen apa pun, pastikan asupan protein harian dari makanan utuh sudah stabil minimal 1,4–1,6 g/kg berat badan terlebih dahulu.',
    'https://examine.com/supplements/creatine/',
    'Examine.com — Creatine Evidence Summary',
    95, 3, '2026-12-17T08:00:00Z'
  ),
  (
    'aad_org',
    'rutinitas-skincare-3-langkah-kulit-berminyak-tropis',
    'Rutinitas Skincare 3 Langkah Kulit Berminyak di Iklim Tropis',
    'skincare', 'playbook', NULL,
    '["Kulit berminyak di cuaca lembap Indonesia cukup 3 langkah inti: Cleanser lembut, Barrier Treatment ringan, dan Sunscreen SPF 30+.","Gunakan pembersih wajah pH seimbang dengan Salicylic Acid (BHA) lembut tanpa rasa kering ketarik.","Sunscreen water-based non-comedogenic wajib dipakai setiap pagi meski kerja di dekat jendela."]',
    E'## Mengapa Layering Terlalu Banyak Memicu Jerawat?\nDi suhu tropis 30–34°C, tumpukan produk berlapis menghambat penguapan keringat dan menyumbat pori. Standar AAD menekankan konsistensi 3 langkah inti.\n\n## Protokol Pagi & Malam\n- **Pagi:** Gentle facial wash → Sunscreen SPF 35+ bebas whitecast.\n- **Malam:** Facial wash pembersih minyak → Serum/pelembap Ceramide untuk skin barrier.',
    NULL, NULL,
    'Sederhanakan rak skincare Anda malam ini: sisakan hanya 1 pembersih lembut, 1 pelembap/serum barrier, dan 1 sunscreen pagi selama 14 hari ke depan.',
    'https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-tips-dermatologists-use',
    'American Academy of Dermatology (AAD) — Skin Care Basics',
    95, 4, '2026-12-22T08:00:00Z'
  ),
  (
    'lab_muffin_rss',
    'worth-it-vs-skip-pakai-sunscreen-di-dalam-ruangan',
    'Worth It vs Skip: Wajibkah Pakai Sunscreen Saat Kerja Indoor?',
    'skincare', 'fact_check', 'CONDITIONAL',
    '["Sinar UVA menembus kaca jendela biasa dan memicu penuaan dini serta flek gelap.","Jika meja kerja berada < 2 meter dari jendela dengan cahaya langit langsung, sunscreen tetap disarankan.","Jika ruangan tanpa paparan cahaya matahari langsung, fokuskan pemakaian saat komuter keluar rumah."]',
    E'## Putusan Bukti: CONDITIONAL\nDr. Michelle Wong (Lab Muffin Beauty Science) menjelaskan bahwa kaca jendela memblokir UVB, namun meloloskan sebagian besar UVA yang menembus dermis kulit.',
    NULL, NULL,
    'Cek posisi meja kerja Anda siang ini: jika terkena cahaya langit langsung atau Anda keluar beli makan siang, jadikan sunscreen SPF 35+ langkah wajib pagi hari.',
    'https://labmuffin.com/should-you-wear-sunscreen-indoors-an-analysis-with-video/',
    'Lab Muffin Beauty Science — Sunscreen Indoors Analysis',
    95, 3, '2026-12-21T08:00:00Z'
  ),
  (
    'real_men_real_style',
    'kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria',
    'Kriteria Memilih Kaos & Item Dasar Pria yang Awet untuk Capsule Wardrobe',
    'style', 'buying_criteria', NULL,
    '["Kerah rib tebal (>= 2,5–3 cm) dan jahitan rantai bahu menentukan ketahanan kaos setelah 30+ kali cuci.","Katun combed 24s heavyweight memberi siluet jatuh tegas tanpa menerawang di iklim tropis.","Periksa ukuran flatlay lebar dada & panjang baju dalam cm, bukan sekadar label huruf S/M/L/XL."]',
    E'## 4 Kriteria Objektif Sebelum Membeli Item Dasar Pria\n1. **Gramasi Kain:** 100% katun combed tebal (24s) yang sejuk dan berstruktur.\n2. **Proporsi Bahu & Panjang:** Potongan boxy membantu proporsi tubuh lebih seimbang.\n3. **Palet Netral:** Charcoal, obsidian, olive, dan bone white saling mengunci.\n4. **Perawatan Uap:** Steamer menjaga serat kain lebih awet.',
    NULL, NULL,
    'Buka lemari Anda 5 menit hari ini, ambil 1 kaos paling nyaman dipakai, lalu ukur lebar dada dan panjangnya (cm) sebagai patokan belanja selamanya.',
    'https://www.realmenrealstyle.com/t-shirt-fit-guide/',
    'Real Men Real Style — T-Shirt Fit & Wardrobe Essentials',
    85, 4, '2026-12-23T08:00:00Z'
  ),
  (
    'body_and_style',
    'aturan-proporsi-sepertiga-smart-casual-wanita-tropis',
    'Aturan Proporsi 1/3–2/3 untuk Gaya Smart Casual Wanita yang Rapi & Sejuk',
    'style', 'playbook', NULL,
    '["Membagi siluet tubuh menjadi rasio 1/3 atasan dan 2/3 bawahan (rule of thirds) menciptakan efek jenjang.","Padukan celana high-waist lipit lebar dengan kemeja poplin bernapas untuk kantor hingga makan malam.","Pilih bahan katun poplin atau poly-rayon anti-kusut untuk iklim tropis."]',
    E'## Formula Praktis Smart Casual Wanita\n- **Atasan Terstruktur:** Kemeja poplin 145 GSM dengan French tuck atau jaket cropped.\n- **Bawahan High-Waist:** Celana kulot lipit dua depan warna netral.\n- **Alas Kaki:** Sneakers kulit minimalis putih bersih.',
    NULL, NULL,
    'Coba satu setelan kerja Anda besok dengan teknik French tuck (masukkan bagian depan kemeja ke celana high-waist) dan lihat perbedaan proporsinya di cermin.',
    'https://www.youtube.com/@elliejeanroyden',
    'Ellie-Jean Royden (Body & Style) — Proportion & Capsule Framework',
    85, 4, '2026-12-22T10:00:00Z'
  ),
  (
    'huberman_lab',
    'protokol-cahaya-pagi-10-menit-tidur-lebih-nyenyak',
    'Protokol Cahaya Pagi 10 Menit untuk Energi Siang & Tidur Lebih Nyenyak',
    'habits', 'playbook', NULL,
    '["Paparan cahaya matahari pagi dalam 30–60 menit setelah bangun menyetel ulang jam sirkadian otak.","Cukup 5–10 menit di luar ruangan saat cerah — tanpa biaya dan jangan lewat kaca jendela.","Tunda kafein 60–90 menit setelah bangun untuk mencegah crash energi di sore hari."]',
    E'## Protokol 3 Langkah Tanpa Biaya (Di Bawah 10 Menit)\n1. **Pagi:** Keluar ke teras/jalan kaki 10 menit segera setelah bangun.\n2. **Jeda Kafein:** Minum air putih dulu; kopi pertama 60–90 menit setelah bangun.\n3. **Malam:** Redupkan cahaya terang 1 jam sebelum tidur.',
    NULL, NULL,
    'Besok pagi, luangkan 10 menit berdiri di luar rumah/balkon sambil minum segelas air putih sebelum membuka media sosial atau meminum kopi.',
    'https://www.hubermanlab.com/newsletter/toolkit-for-sleep',
    'Huberman Lab — Evidence-Based Sleep & Circadian Toolkit',
    86, 3, '2026-12-24T08:00:00Z'
  ),
  (
    'james_clear_evergreen',
    'habit-stacking-2-menit-konsisten-tanpa-motivasi',
    'Habit Stacking 2 Menit: Cara Konsisten Berubah Tanpa Menunggu Motivasi',
    'habits', 'playbook', NULL,
    '["Motivasi naik-turun, tetapi pemicu rutinitas lama terjadi otomatis setiap hari.","Rumus Habit Stacking: Setelah [KEBIASAAN LAMA], lakukan [KEBIASAAN BARU 2 MENIT].","Jaga konsistensi dengan aturan jangan bolong dua hari berturut-turut (never miss twice)."]',
    E'## 3 Contoh Praktis Habit Stacking Lintas Pilar\n- **Skincare:** Setelah sikat gigi pagi, langsung oleskan sunscreen.\n- **Fitness:** Setelah melepas sepatu pulang kerja, langsung lakukan 10 push-up.\n- **Fokus:** Setelah mode diam ponsel jam 22.00, baca 3 halaman buku.',
    NULL, NULL,
    'Tulis satu kalimat Habit Stacking di catatan ponsel Anda sekarang dan letakkan barang pemicunya di tempat yang langsung terlihat mata besok pagi.',
    'https://jamesclear.com/habit-stacking',
    'James Clear — Habit Stacking Guide (Evergreen Reference)',
    82, 3, '2026-12-23T12:00:00Z'
  )
) AS v(
  source_key, slug, title, pillar, content_format, verdict_badge,
  tldr_points, body_markdown, video_embed_url, video_timestamps,
  action_today, primary_source_url, primary_source_label,
  quality_score, read_time_minutes, published_at
)
JOIN public.content_sources cs ON cs.source_key = v.source_key
ON CONFLICT (slug) DO NOTHING;

-- Attach validated tags from closed tag_dictionary to starter contents
INSERT INTO public.content_tags (content_id, tag_slug)
SELECT c.id, t.tag_slug
FROM (VALUES
  ('playbook-progressive-overload-pemula-di-rumah', 'beginner'),
  ('playbook-progressive-overload-pemula-di-rumah', 'hypertrophy'),
  ('playbook-progressive-overload-pemula-di-rumah', 'strength'),
  ('playbook-progressive-overload-pemula-di-rumah', 'home_workout'),
  ('playbook-progressive-overload-pemula-di-rumah', 'no_equipment'),
  ('playbook-progressive-overload-pemula-di-rumah', 'under_20min'),
  ('playbook-progressive-overload-pemula-di-rumah', 'progressive_overload'),
  ('playbook-progressive-overload-pemula-di-rumah', 'calisthenics'),
  ('video-companion-latihan-beban-vs-kardio-fat-loss', 'beginner'),
  ('video-companion-latihan-beban-vs-kardio-fat-loss', 'fat_loss'),
  ('video-companion-latihan-beban-vs-kardio-fat-loss', 'home_workout'),
  ('video-companion-latihan-beban-vs-kardio-fat-loss', 'dumbbell_only'),
  ('video-companion-latihan-beban-vs-kardio-fat-loss', 'recovery'),
  ('adaptasi-healthy-eating-plate-menu-warteg-halal', 'omnivore'),
  ('adaptasi-healthy-eating-plate-menu-warteg-halal', 'halal_local'),
  ('adaptasi-healthy-eating-plate-menu-warteg-halal', 'calorie_deficit'),
  ('adaptasi-healthy-eating-plate-menu-warteg-halal', 'blood_sugar'),
  ('adaptasi-healthy-eating-plate-menu-warteg-halal', 'busy_schedule'),
  ('adaptasi-healthy-eating-plate-menu-warteg-halal', 'budget_friendly'),
  ('adaptasi-healthy-eating-plate-menu-warteg-halal', 'high_protein'),
  ('adaptasi-healthy-eating-plate-menu-warteg-halal', 'whole_grains'),
  ('worth-it-vs-skip-suplemen-creatine-monohydrate', 'omnivore'),
  ('worth-it-vs-skip-suplemen-creatine-monohydrate', 'plant_based'),
  ('worth-it-vs-skip-suplemen-creatine-monohydrate', 'lean_bulk'),
  ('worth-it-vs-skip-suplemen-creatine-monohydrate', 'maintenance'),
  ('worth-it-vs-skip-suplemen-creatine-monohydrate', 'budget_friendly'),
  ('worth-it-vs-skip-suplemen-creatine-monohydrate', 'supplements'),
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'oily_skin'),
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'combination_skin'),
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'acne_control'),
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'skin_barrier'),
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'tropical_climate'),
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'minimalist_3step'),
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'salicylic_acid'),
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'ceramide'),
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'spf30_plus'),
  ('worth-it-vs-skip-pakai-sunscreen-di-dalam-ruangan', 'oily_skin'),
  ('worth-it-vs-skip-pakai-sunscreen-di-dalam-ruangan', 'dry_skin'),
  ('worth-it-vs-skip-pakai-sunscreen-di-dalam-ruangan', 'sensitive_skin'),
  ('worth-it-vs-skip-pakai-sunscreen-di-dalam-ruangan', 'anti_aging'),
  ('worth-it-vs-skip-pakai-sunscreen-di-dalam-ruangan', 'brightening'),
  ('worth-it-vs-skip-pakai-sunscreen-di-dalam-ruangan', 'tropical_climate'),
  ('worth-it-vs-skip-pakai-sunscreen-di-dalam-ruangan', 'spf30_plus'),
  ('kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria', 'menswear'),
  ('kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria', 'neutral_undertone'),
  ('kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria', 'capsule_wardrobe'),
  ('kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria', 'body_proportion'),
  ('kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria', 'tropical_breathable'),
  ('kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria', 'daily_casual'),
  ('kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria', 'worth_it_basics'),
  ('kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria', 'fit_tailoring'),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'womenswear'),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'warm_undertone'),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'neutral_undertone'),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'capsule_wardrobe'),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'body_proportion'),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'tropical_breathable'),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'work_smart_casual'),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'fit_tailoring'),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'layering_light'),
  ('protokol-cahaya-pagi-10-menit-tidur-lebih-nyenyak', 'morning_person'),
  ('protokol-cahaya-pagi-10-menit-tidur-lebih-nyenyak', 'office_worker'),
  ('protokol-cahaya-pagi-10-menit-tidur-lebih-nyenyak', 'sleep_quality'),
  ('protokol-cahaya-pagi-10-menit-tidur-lebih-nyenyak', 'energy_management'),
  ('protokol-cahaya-pagi-10-menit-tidur-lebih-nyenyak', 'zero_cost'),
  ('protokol-cahaya-pagi-10-menit-tidur-lebih-nyenyak', 'under_10min'),
  ('protokol-cahaya-pagi-10-menit-tidur-lebih-nyenyak', 'daily_routine'),
  ('protokol-cahaya-pagi-10-menit-tidur-lebih-nyenyak', 'circadian_light'),
  ('habit-stacking-2-menit-konsisten-tanpa-motivasi', 'office_worker'),
  ('habit-stacking-2-menit-konsisten-tanpa-motivasi', 'deep_focus'),
  ('habit-stacking-2-menit-konsisten-tanpa-motivasi', 'consistency'),
  ('habit-stacking-2-menit-konsisten-tanpa-motivasi', 'zero_cost'),
  ('habit-stacking-2-menit-konsisten-tanpa-motivasi', 'under_10min'),
  ('habit-stacking-2-menit-konsisten-tanpa-motivasi', 'daily_routine'),
  ('habit-stacking-2-menit-konsisten-tanpa-motivasi', 'habit_stacking'),
  ('habit-stacking-2-menit-konsisten-tanpa-motivasi', 'dopamine_control')
) AS t(slug, tag_slug)
JOIN public.contents c ON c.slug = t.slug
ON CONFLICT (content_id, tag_slug) DO NOTHING;

-- Loose-coupled Store Bridge links (only inserts when matching product exists in public.products)
INSERT INTO public.store_product_content_links (content_id, store_product_id, match_reason, display_order, is_active)
SELECT c.id, p.id, l.match_reason, l.display_order, true
FROM (VALUES
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'salises-oil-control-facewash', 'Pembersih bebas sabun dengan Salicylic Acid 1.5% + Zinc PCA untuk kontrol minyak harian.', 1),
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'daily-sunscreen-spf35', 'Sunscreen water-based SPF 35 PA++++ non-comedogenic tanpa whitecast untuk iklim tropis.', 2),
  ('rutinitas-skincare-3-langkah-kulit-berminyak-tropis', 'barrier-night-serum-30ml', 'Serum malam Ceramide NP + Hyaluronic untuk menjaga elastisitas skin barrier.', 3),
  ('worth-it-vs-skip-pakai-sunscreen-di-dalam-ruangan', 'daily-sunscreen-spf35', 'Formula water-based ringan nyaman dipakai setiap hari di bawah aktivitas kantor maupun luar ruang.', 1),
  ('kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria', 'boxy-tee-charcoal', '100% Heavy Combed Cotton 24s dengan rib kerah 3cm anti-melar dan ukuran flatlay 1:1.', 1),
  ('kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria', 'cargo-pants-olive', 'Bawahan relaxed straight warna netral olive drab yang mudah dipadukan untuk capsule wardrobe.', 2),
  ('kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria', 'vulcanized-low-sneakers-bone', 'Sneakers kanvas warna bone white serbaguna dengan ukuran EU terstandar.', 3),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'poplin-shirt-chalk', 'Kemeja katun poplin 145 GSM sejuk dan rapi untuk tampilan kerja hybrid tropis.', 1),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'pleated-trousers-espresso', 'Celana high-waist double-pleat yang langsung membangun rasio proporsi 1/3–2/3.', 2),
  ('aturan-proporsi-sepertiga-smart-casual-wanita-tropis', 'minimal-court-sneakers-white', 'Sneakers kulit minimalis putih bersih yang menyatu rapi dengan celana lebar.', 3)
) AS l(slug, product_id, match_reason, display_order)
JOIN public.contents c ON c.slug = l.slug
JOIN public.products p ON p.id = l.product_id
ON CONFLICT (content_id, store_product_id) DO NOTHING;

-- ============================================================================
-- DETERMINISTIC SQL RECOMMENDATION ENGINE (PRD Algorithm 2)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_urban_recommendations(
  p_pillar text DEFAULT NULL,
  p_hard_attributes text[] DEFAULT ARRAY[]::text[],
  p_goals text[] DEFAULT ARRAY[]::text[],
  p_contexts text[] DEFAULT ARRAY[]::text[],
  p_limit integer DEFAULT 6
)
RETURNS TABLE (
  content_id uuid,
  slug text,
  title text,
  pillar text,
  content_format text,
  verdict_badge text,
  quality_score smallint,
  match_score numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH requested AS (
    SELECT
      COALESCE(p_hard_attributes, ARRAY[]::text[]) AS hard_arr,
      COALESCE(p_goals, ARRAY[]::text[]) AS goal_arr,
      COALESCE(p_contexts, ARRAY[]::text[]) AS ctx_arr
  ),
  skin_group AS (SELECT ARRAY['oily_skin','dry_skin','combination_skin','sensitive_skin','normal_skin']::text[] AS grp),
  level_group AS (SELECT ARRAY['beginner','intermediate','advanced']::text[] AS grp),
  diet_group AS (SELECT ARRAY['omnivore','plant_based']::text[] AS grp),
  gender_group AS (SELECT ARRAY['menswear','womenswear']::text[] AS grp),
  scored AS (
    SELECT
      c.id AS content_id,
      c.slug,
      c.title,
      c.pillar,
      c.content_format,
      c.verdict_badge,
      c.quality_score,
      c.published_at,
      COALESCE(array_agg(ct.tag_slug) FILTER (WHERE ct.tag_slug IS NOT NULL), ARRAY[]::text[]) AS tags
    FROM public.contents c
    LEFT JOIN public.content_tags ct ON ct.content_id = c.id
    WHERE c.status = 'PUBLISHED'
      AND (p_pillar IS NULL OR p_pillar = '' OR c.pillar = p_pillar)
    GROUP BY c.id
  )
  SELECT
    s.content_id,
    s.slug,
    s.title,
    s.pillar,
    s.content_format,
    s.verdict_badge,
    s.quality_score,
    ROUND((
      CASE
        WHEN COALESCE(array_length(r.hard_arr, 1), 0) = 0
         AND COALESCE(array_length(r.goal_arr, 1), 0) = 0
         AND COALESCE(array_length(r.ctx_arr, 1), 0) = 0
        THEN (s.quality_score::numeric / 100.0)
        ELSE
          (0.45 * CASE WHEN COALESCE(array_length(r.hard_arr, 1), 0) > 0
            THEN (SELECT COUNT(*)::numeric FROM unnest(r.hard_arr) t WHERE t = ANY(s.tags)) / array_length(r.hard_arr, 1)
            ELSE 0 END)
          + (0.30 * CASE WHEN COALESCE(array_length(r.goal_arr, 1), 0) > 0
            THEN (SELECT COUNT(*)::numeric FROM unnest(r.goal_arr) t WHERE t = ANY(s.tags)) / array_length(r.goal_arr, 1)
            ELSE 0 END)
          + (0.15 * CASE WHEN COALESCE(array_length(r.ctx_arr, 1), 0) > 0
            THEN (SELECT COUNT(*)::numeric FROM unnest(r.ctx_arr) t WHERE t = ANY(s.tags)) / array_length(r.ctx_arr, 1)
            ELSE 0 END)
          + (0.10 * (s.quality_score::numeric / 100.0))
      END
    )::numeric, 4) AS match_score
  FROM scored s
  CROSS JOIN requested r
  CROSS JOIN skin_group sg
  CROSS JOIN level_group lg
  CROSS JOIN diet_group dg
  CROSS JOIN gender_group gg
  WHERE NOT (
    -- Hard-attribute conflict exclusion: skin_type
    (r.hard_arr && sg.grp AND s.tags && sg.grp AND NOT ((r.hard_arr && s.tags) AND EXISTS (SELECT 1 FROM unnest(r.hard_arr) x WHERE x = ANY(sg.grp) AND x = ANY(s.tags))))
    OR (r.hard_arr && lg.grp AND s.tags && lg.grp AND NOT EXISTS (SELECT 1 FROM unnest(r.hard_arr) x WHERE x = ANY(lg.grp) AND x = ANY(s.tags)))
    OR (r.hard_arr && dg.grp AND s.tags && dg.grp AND NOT EXISTS (SELECT 1 FROM unnest(r.hard_arr) x WHERE x = ANY(dg.grp) AND x = ANY(s.tags)))
    OR (r.hard_arr && gg.grp AND s.tags && gg.grp AND NOT EXISTS (SELECT 1 FROM unnest(r.hard_arr) x WHERE x = ANY(gg.grp) AND x = ANY(s.tags)))
  )
  ORDER BY match_score DESC, s.quality_score DESC, s.published_at DESC
  LIMIT LEAST(20, GREATEST(1, COALESCE(p_limit, 6)));
$$;

GRANT EXECUTE ON FUNCTION public.get_urban_recommendations(text, text[], text[], text[], integer) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
