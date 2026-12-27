import type {
  UrbanContentItem,
  UrbanContentSource,
  UrbanTagEntry,
} from '../utils/urbanCuration.ts';

// Exact 1:1 mirror of seed_sources_and_tags.sql (25 verified whitelist sources)
export const URBAN_CONTENT_SOURCES: UrbanContentSource[] = [
  // FITNESS (Auto-Ingestion Aktif)
  {
    sourceKey: 'sciencedaily_health',
    name: 'ScienceDaily - Health & Medicine',
    pillar: 'fitness',
    sourceType: 'rss_article',
    tier: 1,
    feedUrl: 'https://www.sciencedaily.com/rss/health_medicine.xml',
    externalHandle: null,
    credentialNote: 'Agregasi rilis riset universitas & jurnal peer-reviewed (~37 studi/minggu)',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'stronger_by_science',
    name: 'Stronger By Science Podcast',
    pillar: 'fitness',
    sourceType: 'podcast_rss',
    tier: 1,
    feedUrl: 'https://feeds.simplecast.com/x0Y0_z_f',
    externalHandle: null,
    credentialNote: 'Dipimpin Greg Nuckols (MS Exercise Science), riset hipertrofi & kekuatan',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'jeff_nippard',
    name: 'Jeff Nippard',
    pillar: 'fitness',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@JeffNippard',
    externalHandle: '@JeffNippard',
    credentialNote: 'BSc, komunikator sains kebugaran & natural bodybuilder berbasis riset',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'renaissance_periodization',
    name: 'Renaissance Periodization',
    pillar: 'fitness',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@RenaissancePeriodization',
    externalHandle: '@RenaissancePeriodization',
    credentialNote: 'Dr. Mike Israetel (PhD Sport Physiology), volume latihan & pemulihan',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'caroline_girvan',
    name: 'Caroline Girvan',
    pillar: 'fitness',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@CarolineGirvan',
    externalHandle: '@CarolineGirvan',
    credentialNote: 'Pelatih home workout dumbbell berbasis progressive overload (seri EPIC)',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'twoninefit_id',
    name: '2Nine Fit Indonesia (Bobby Ida)',
    pillar: 'fitness',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/feeds/videos.xml?channel_id=UC945wnLjlNQoCTaPcSNh3hw',
    externalHandle: '@2NineFitIndonesia',
    credentialNote: 'Edukator kebugaran, nutrisi, dan suplemen praktis lokal Indonesia',
    locale: 'id',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'dunia_ade_rai',
    name: 'Dunia Ade Rai',
    pillar: 'fitness',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@duniaaderai6302',
    externalHandle: '@duniaaderai6302',
    credentialNote: 'Praktisi kebugaran senior Indonesia, edukasi pola makan & otot jangka panjang',
    locale: 'id',
    isAutoIngest: true,
    isActive: true,
  },

  // NUTRITION (Auto-Ingestion Aktif)
  {
    sourceKey: 'nutritionfacts_podcast',
    name: 'NutritionFacts.org (Dr. Greger)',
    pillar: 'nutrition',
    sourceType: 'podcast_rss',
    tier: 1,
    feedUrl: 'https://nutritionfacts.org/audio/feed/podcast/',
    externalHandle: null,
    credentialNote: 'Lembaga nirlaba non-komersial tanpa sponsor, ulasan studi nutrisi peer-reviewed',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'biolayne',
    name: 'BioLayne (Dr. Layne Norton)',
    pillar: 'nutrition',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@biolayne',
    externalHandle: '@biolayne',
    credentialNote: 'PhD Nutritional Sciences, fat loss & adaptasi metabolisme berbasis bukti',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'nutrition_made_simple',
    name: 'Nutrition Made Simple (Dr. Gil Carvalho)',
    pillar: 'nutrition',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@NutritionMadeSimple',
    externalHandle: '@NutritionMadeSimple',
    credentialNote: 'Dokter & edukator sains nutrisi objektif',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'abbey_sharp',
    name: 'Abbey Sharp',
    pillar: 'nutrition',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@AbbeySharp',
    externalHandle: '@AbbeySharp',
    credentialNote: 'Registered Dietitian (RD), cek fakta tren diet ekstrem',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },

  // SKINCARE (Auto-Ingestion Aktif)
  {
    sourceKey: 'lab_muffin_rss',
    name: 'Lab Muffin Beauty Science',
    pillar: 'skincare',
    sourceType: 'rss_article',
    tier: 1,
    feedUrl: 'https://labmuffin.com/feed/',
    externalHandle: '@labmuffinbeautyscience',
    credentialNote: 'Dr. Michelle Wong (PhD Kimia & Cosmetic Chemist), sains formulasi & sunscreen',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'dr_dray',
    name: 'Dr. Dray',
    pillar: 'skincare',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@DrDrayzday',
    externalHandle: '@DrDrayzday',
    credentialNote: 'Board-certified dermatologist, rutinitas klinis & ulasan bahan aktif',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'doctorly',
    name: 'Doctorly (Dr. Shah & Dr. Maxfield)',
    pillar: 'skincare',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@Doctorly',
    externalHandle: '@Doctorly',
    credentialNote: 'Board-certified dermatologists, edukasi jenis kulit & produk',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },

  // STYLE (Auto-Ingestion Aktif)
  {
    sourceKey: 'real_men_real_style',
    name: 'Real Men Real Style',
    pillar: 'style',
    sourceType: 'rss_article',
    tier: 2,
    feedUrl: 'https://realmenrealstyle.com/feed',
    externalHandle: '@RealMenRealStyle',
    credentialNote: 'Panduan fit pakaian, warna, dan grooming pria praktis',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'body_and_style',
    name: 'Ellie-Jean Royden (Body & Style)',
    pillar: 'style',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@elliejeanroyden',
    externalHandle: '@elliejeanroyden',
    credentialNote: 'Style analyst: body matrix, color analysis, dan capsule wardrobe',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'color_class',
    name: 'Color Class',
    pillar: 'style',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@ColorClassInc',
    externalHandle: '@ColorClassInc',
    credentialNote: 'Edukasi analisis warna musiman & efisiensi capsule wardrobe',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },

  // HABITS & LIFESTYLE (Auto-Ingestion Aktif)
  {
    sourceKey: 'bmj_journals_rss',
    name: 'BMJ Journals',
    pillar: 'habits',
    sourceType: 'rss_article',
    tier: 1,
    feedUrl: 'https://journals.bmj.com/rss-feeds',
    externalHandle: null,
    credentialNote: 'Portal RSS jurnal medis peer-reviewed untuk riset kesehatan & perilaku',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },
  {
    sourceKey: 'huberman_lab',
    name: 'Huberman Lab',
    pillar: 'habits',
    sourceType: 'youtube_channel',
    tier: 2,
    feedUrl: 'https://www.youtube.com/@hubermanlab',
    externalHandle: '@hubermanlab',
    credentialNote: 'Dr. Andrew Huberman, protokol tidur, fokus, dan kebiasaan harian berbasis sains',
    locale: 'global',
    isAutoIngest: true,
    isActive: true,
  },

  // EVERGREEN & DATABASE RUJUKAN (is_auto_ingest = FALSE)
  {
    sourceKey: 'mayo_clinic_fitness',
    name: 'Mayo Clinic Press - Nutrition & Fitness',
    pillar: 'fitness',
    sourceType: 'evergreen_ref',
    tier: 1,
    feedUrl: 'https://mcpress.mayoclinic.org/nutrition-fitness/',
    externalHandle: null,
    credentialNote: 'Referensi klinis latihan & manajemen berat badan',
    locale: 'global',
    isAutoIngest: false,
    isActive: true,
  },
  {
    sourceKey: 'examine_com',
    name: 'Examine.com',
    pillar: 'nutrition',
    sourceType: 'evergreen_ref',
    tier: 1,
    feedUrl: 'https://examine.com/',
    externalHandle: null,
    credentialNote: 'Database independen tanpa sponsor merangkum 10.000+ studi nutrisi & suplemen',
    locale: 'global',
    isAutoIngest: false,
    isActive: true,
  },
  {
    sourceKey: 'harvard_nutrition',
    name: 'Harvard T.H. Chan - The Nutrition Source',
    pillar: 'nutrition',
    sourceType: 'evergreen_ref',
    tier: 1,
    feedUrl: 'https://nutritionsource.hsph.harvard.edu/healthy-eating-plate/',
    externalHandle: null,
    credentialNote: 'Panduan Healthy Eating Plate berbasis riset murni',
    locale: 'global',
    isAutoIngest: false,
    isActive: true,
  },
  {
    sourceKey: 'alodokter_id',
    name: 'Alodokter',
    pillar: 'nutrition',
    sourceType: 'evergreen_ref',
    tier: 1,
    feedUrl: 'https://www.alodokter.com/',
    externalHandle: null,
    credentialNote: 'Portal referensi medis lokal Indonesia yang ditinjau dokter',
    locale: 'id',
    isAutoIngest: false,
    isActive: true,
  },
  {
    sourceKey: 'dermnet_nz',
    name: 'DermNet New Zealand',
    pillar: 'skincare',
    sourceType: 'evergreen_ref',
    tier: 1,
    feedUrl: 'https://dermnetnz.org/',
    externalHandle: null,
    credentialNote: '2.500+ topik dermatologi ditinjau spesialis kulit New Zealand Dermatological Society',
    locale: 'global',
    isAutoIngest: false,
    isActive: true,
  },
  {
    sourceKey: 'aad_org',
    name: 'American Academy of Dermatology (AAD)',
    pillar: 'skincare',
    sourceType: 'evergreen_ref',
    tier: 1,
    feedUrl: 'https://www.aad.org/',
    externalHandle: null,
    credentialNote: 'Standar medis klasifikasi 5 jenis kulit & rutinitas dasar 3-4 langkah',
    locale: 'global',
    isAutoIngest: false,
    isActive: true,
  },
  {
    sourceKey: 'incidecoder',
    name: 'INCIDecoder',
    pillar: 'skincare',
    sourceType: 'evergreen_ref',
    tier: 1,
    feedUrl: 'https://incidecoder.com/',
    externalHandle: null,
    credentialNote: 'Database fungsi & tingkat iritasi bahan aktif skincare',
    locale: 'global',
    isAutoIngest: false,
    isActive: true,
  },
  {
    sourceKey: 'james_clear_evergreen',
    name: 'James Clear (Atomic Habits)',
    pillar: 'habits',
    sourceType: 'evergreen_ref',
    tier: 2,
    feedUrl: 'https://jamesclear.com/habits',
    externalHandle: null,
    credentialNote: 'Referensi evergreen habit stacking & perubahan perilaku (RSS tidak aktif)',
    locale: 'global',
    isAutoIngest: false,
    isActive: true,
  },
];

// Exact 1:1 mirror of seed_sources_and_tags.sql (77 closed-dictionary tags)
export const URBAN_TAG_DICTIONARY: UrbanTagEntry[] = [
  // FITNESS
  { slug: 'beginner', pillar: 'fitness', tagGroup: 'hard_attribute', labelId: 'Pemula' },
  { slug: 'intermediate', pillar: 'fitness', tagGroup: 'hard_attribute', labelId: 'Menengah' },
  { slug: 'advanced', pillar: 'fitness', tagGroup: 'hard_attribute', labelId: 'Lanjutan' },
  { slug: 'fat_loss', pillar: 'fitness', tagGroup: 'goal', labelId: 'Penurunan Lemak' },
  { slug: 'hypertrophy', pillar: 'fitness', tagGroup: 'goal', labelId: 'Pembentukan Otot' },
  { slug: 'strength', pillar: 'fitness', tagGroup: 'goal', labelId: 'Kekuatan Fisik' },
  { slug: 'mobility', pillar: 'fitness', tagGroup: 'goal', labelId: 'Mobilitas & Fleksibilitas' },
  { slug: 'home_workout', pillar: 'fitness', tagGroup: 'context', labelId: 'Latihan di Rumah' },
  { slug: 'gym_workout', pillar: 'fitness', tagGroup: 'context', labelId: 'Latihan di Gym' },
  { slug: 'no_equipment', pillar: 'fitness', tagGroup: 'context', labelId: 'Tanpa Alat' },
  { slug: 'dumbbell_only', pillar: 'fitness', tagGroup: 'context', labelId: 'Hanya Dumbbell' },
  { slug: 'under_20min', pillar: 'fitness', tagGroup: 'context', labelId: 'Di Bawah 20 Menit' },
  { slug: 'progressive_overload', pillar: 'fitness', tagGroup: 'ingredient_or_method', labelId: 'Progressive Overload' },
  { slug: 'calisthenics', pillar: 'fitness', tagGroup: 'ingredient_or_method', labelId: 'Kalistenik' },
  { slug: 'hiit', pillar: 'fitness', tagGroup: 'ingredient_or_method', labelId: 'HIIT' },
  { slug: 'recovery', pillar: 'fitness', tagGroup: 'ingredient_or_method', labelId: 'Pemulihan Otot' },

  // NUTRITION
  { slug: 'omnivore', pillar: 'nutrition', tagGroup: 'hard_attribute', labelId: 'Omnivora' },
  { slug: 'plant_based', pillar: 'nutrition', tagGroup: 'hard_attribute', labelId: 'Nabati' },
  { slug: 'halal_local', pillar: 'nutrition', tagGroup: 'hard_attribute', labelId: 'Menu Lokal Halal' },
  { slug: 'calorie_deficit', pillar: 'nutrition', tagGroup: 'goal', labelId: 'Defisit Kalori' },
  { slug: 'maintenance', pillar: 'nutrition', tagGroup: 'goal', labelId: 'Jaga Berat Badan' },
  { slug: 'lean_bulk', pillar: 'nutrition', tagGroup: 'goal', labelId: 'Naik Massa Otot' },
  { slug: 'blood_sugar', pillar: 'nutrition', tagGroup: 'goal', labelId: 'Kontrol Gula Darah' },
  { slug: 'busy_schedule', pillar: 'nutrition', tagGroup: 'context', labelId: 'Jadwal Sibuk' },
  { slug: 'budget_friendly', pillar: 'nutrition', tagGroup: 'context', labelId: 'Hemat Anggaran' },
  { slug: 'meal_prep', pillar: 'nutrition', tagGroup: 'context', labelId: 'Meal Prep' },
  { slug: 'high_protein', pillar: 'nutrition', tagGroup: 'ingredient_or_method', labelId: 'Tinggi Protein' },
  { slug: 'whole_grains', pillar: 'nutrition', tagGroup: 'ingredient_or_method', labelId: 'Karbohidrat Utuh' },
  { slug: 'intermittent_fasting', pillar: 'nutrition', tagGroup: 'ingredient_or_method', labelId: 'Intermittent Fasting' },
  { slug: 'supplements', pillar: 'nutrition', tagGroup: 'ingredient_or_method', labelId: 'Suplemen' },

  // SKINCARE
  { slug: 'oily_skin', pillar: 'skincare', tagGroup: 'hard_attribute', labelId: 'Kulit Berminyak' },
  { slug: 'dry_skin', pillar: 'skincare', tagGroup: 'hard_attribute', labelId: 'Kulit Kering' },
  { slug: 'combination_skin', pillar: 'skincare', tagGroup: 'hard_attribute', labelId: 'Kulit Kombinasi' },
  { slug: 'sensitive_skin', pillar: 'skincare', tagGroup: 'hard_attribute', labelId: 'Kulit Sensitif' },
  { slug: 'normal_skin', pillar: 'skincare', tagGroup: 'hard_attribute', labelId: 'Kulit Normal' },
  { slug: 'acne_control', pillar: 'skincare', tagGroup: 'goal', labelId: 'Kontrol Jerawat' },
  { slug: 'skin_barrier', pillar: 'skincare', tagGroup: 'goal', labelId: 'Perbaikan Skin Barrier' },
  { slug: 'brightening', pillar: 'skincare', tagGroup: 'goal', labelId: 'Mencerahkan Kulit' },
  { slug: 'anti_aging', pillar: 'skincare', tagGroup: 'goal', labelId: 'Anti-Penuaan' },
  { slug: 'tropical_climate', pillar: 'skincare', tagGroup: 'context', labelId: 'Iklim Tropis' },
  { slug: 'minimalist_3step', pillar: 'skincare', tagGroup: 'context', labelId: 'Rutinitas Minimalis 3 Langkah' },
  { slug: 'fragrance_free', pillar: 'skincare', tagGroup: 'context', labelId: 'Bebas Pewangi' },
  { slug: 'salicylic_acid', pillar: 'skincare', tagGroup: 'ingredient_or_method', labelId: 'Salicylic Acid (BHA)' },
  { slug: 'niacinamide', pillar: 'skincare', tagGroup: 'ingredient_or_method', labelId: 'Niacinamide' },
  { slug: 'retinol', pillar: 'skincare', tagGroup: 'ingredient_or_method', labelId: 'Retinol / Retinoid' },
  { slug: 'ceramide', pillar: 'skincare', tagGroup: 'ingredient_or_method', labelId: 'Ceramide' },
  { slug: 'spf30_plus', pillar: 'skincare', tagGroup: 'ingredient_or_method', labelId: 'Sunscreen SPF 30+' },

  // STYLE
  { slug: 'menswear', pillar: 'style', tagGroup: 'hard_attribute', labelId: 'Gaya Pria' },
  { slug: 'womenswear', pillar: 'style', tagGroup: 'hard_attribute', labelId: 'Gaya Wanita' },
  { slug: 'warm_undertone', pillar: 'style', tagGroup: 'hard_attribute', labelId: 'Undertone Hangat' },
  { slug: 'cool_undertone', pillar: 'style', tagGroup: 'hard_attribute', labelId: 'Undertone Dingin' },
  { slug: 'neutral_undertone', pillar: 'style', tagGroup: 'hard_attribute', labelId: 'Undertone Netral' },
  { slug: 'capsule_wardrobe', pillar: 'style', tagGroup: 'goal', labelId: 'Capsule Wardrobe' },
  { slug: 'body_proportion', pillar: 'style', tagGroup: 'goal', labelId: 'Proporsi Tubuh' },
  { slug: 'grooming_basics', pillar: 'style', tagGroup: 'goal', labelId: 'Grooming Dasar' },
  { slug: 'tropical_breathable', pillar: 'style', tagGroup: 'context', labelId: 'Bahan Sejuk Tropis' },
  { slug: 'work_smart_casual', pillar: 'style', tagGroup: 'context', labelId: 'Smart Casual Kerja' },
  { slug: 'daily_casual', pillar: 'style', tagGroup: 'context', labelId: 'Kasual Harian' },
  { slug: 'worth_it_basics', pillar: 'style', tagGroup: 'context', labelId: 'Item Dasar Worth It' },
  { slug: 'color_analysis', pillar: 'style', tagGroup: 'ingredient_or_method', labelId: 'Analisis Warna' },
  { slug: 'fit_tailoring', pillar: 'style', tagGroup: 'ingredient_or_method', labelId: 'Ketepatan Fit' },
  { slug: 'layering_light', pillar: 'style', tagGroup: 'ingredient_or_method', labelId: 'Layering Ringan' },

  // HABITS
  { slug: 'morning_person', pillar: 'habits', tagGroup: 'hard_attribute', labelId: 'Tipe Pagi' },
  { slug: 'night_owl', pillar: 'habits', tagGroup: 'hard_attribute', labelId: 'Tipe Malam' },
  { slug: 'office_worker', pillar: 'habits', tagGroup: 'hard_attribute', labelId: 'Pekerja Kantoran' },
  { slug: 'sleep_quality', pillar: 'habits', tagGroup: 'goal', labelId: 'Kualitas Tidur' },
  { slug: 'deep_focus', pillar: 'habits', tagGroup: 'goal', labelId: 'Fokus Mendalam' },
  { slug: 'energy_management', pillar: 'habits', tagGroup: 'goal', labelId: 'Manajemen Energi' },
  { slug: 'consistency', pillar: 'habits', tagGroup: 'goal', labelId: 'Konsistensi Kebiasaan' },
  { slug: 'zero_cost', pillar: 'habits', tagGroup: 'context', labelId: 'Tanpa Biaya' },
  { slug: 'under_10min', pillar: 'habits', tagGroup: 'context', labelId: 'Di Bawah 10 Menit' },
  { slug: 'daily_routine', pillar: 'habits', tagGroup: 'context', labelId: 'Rutinitas Harian' },
  { slug: 'habit_stacking', pillar: 'habits', tagGroup: 'ingredient_or_method', labelId: 'Habit Stacking' },
  { slug: 'circadian_light', pillar: 'habits', tagGroup: 'ingredient_or_method', labelId: 'Cahaya Sirkadian' },
  { slug: 'dopamine_control', pillar: 'habits', tagGroup: 'ingredient_or_method', labelId: 'Kontrol Dopamin' },
];

export const VALID_TAG_SLUG_SET: ReadonlySet<string> = new Set(
  URBAN_TAG_DICTIONARY.map((t) => t.slug)
);

// 10 Evidence-Based Starter Curated Contents across all 5 Pillars & 4 Editorial Formats
export const URBAN_SEED_CONTENTS: UrbanContentItem[] = [
  // 1. FITNESS — Playbook (Tier 1: Stronger By Science)
  {
    id: 'urban-fit-progressive-overload',
    sourceKey: 'stronger_by_science',
    sourceName: 'Stronger By Science Podcast',
    sourceTier: 1,
    slug: 'playbook-progressive-overload-pemula-di-rumah',
    title: 'Playbook Progressive Overload 20 Menit untuk Pemula di Rumah',
    pillar: 'fitness',
    contentFormat: 'playbook',
    verdictBadge: null,
    tldrPoints: [
      'Otot bertumbuh karena peningkatan stimulus bertahap (beban, repetisi, atau tempo), bukan sekadar rasa pegal.',
      'Pemula cukup 3 sesi full-body per minggu dengan 6–10 set efektif per kelompok otot besar.',
      'Catat repetisi terakhir di tiap sesi; naikkan beban atau variasi gerakan begitu melampaui rentang target.',
      'Istirahat 90–120 detik antar set utama menjaga kualitas gerakan dan output tenaga.',
    ],
    bodyMarkdown: `## Mengapa Banyak Latihan di Rumah Stagnan?
Sebagian besar pemula mengulang video latihan acak setiap hari tanpa melacak progres beban atau repetisi. Berdasarkan tinjauan riset hipertrofi dari Stronger By Science, sinyal adaptasi otot terjadi saat otot menghadapi tantangan mekanis yang sedikit lebih tinggi dari pekan sebelumnya.

## Protokol 3 Hari (Di Bawah 20 Menit)
- **Gerakan Dorong (Push):** Push-up miring atau lantai — 3 set × 8–12 repetisi.
- **Gerakan Tarik (Pull):** Dumbbell row atau inverted towel row — 3 set × 10–12 repetisi.
- **Kaki (Lower Body):** Goblet squat atau split squat — 3 set × 10–15 repetisi.
- **Core:** Dead bug atau plank terkontrol — 2 set × 45 detik.

## Kesalahan Umum yang Perlu Dihindari
- Mengejar keringat berlebihan dengan gerakan terlalu cepat hingga teknik rusak.
- Mengganti program latihan setiap minggu sebelum tubuh sempat beradaptasi.
- Mengabaikan tidur malam (< 6 jam) yang langsung memangkas pemulihan sintesis protein otot.`,
    actionToday:
      'Siapkan catatan di ponsel dan tulis 3 gerakan dasar hari ini (push, pull, squat) lengkap dengan jumlah repetisi bersih yang sanggup Anda selesaikan.',
    primarySourceUrl: 'https://www.strongerbyscience.com/complete-strength-training-guide/',
    primarySourceLabel: 'Stronger By Science — Complete Training Guide',
    qualityScore: 95,
    readTimeMinutes: 4,
    status: 'PUBLISHED',
    publishedAt: '2026-12-20T08:00:00Z',
    tagSlugs: ['beginner', 'hypertrophy', 'strength', 'home_workout', 'no_equipment', 'under_20min', 'progressive_overload', 'calisthenics'],
    storeLinks: [],
  },

  // 2. FITNESS — Video Companion (Tier 2 Lokal: 2Nine Fit Indonesia)
  {
    id: 'urban-fit-home-fatloss-video',
    sourceKey: 'twoninefit_id',
    sourceName: '2Nine Fit Indonesia (Bobby Ida)',
    sourceTier: 2,
    slug: 'video-companion-latihan-beban-vs-kardio-fat-loss',
    title: 'Latihan Beban vs Kardio untuk Fat Loss: Mana yang Lebih Worth It?',
    pillar: 'fitness',
    contentFormat: 'video_companion',
    verdictBadge: null,
    tldrPoints: [
      'Defisit kalori tetap menjadi penentu utama turunnya lemak tubuh, bukan jenis keringat saat olahraga.',
      'Latihan beban mempertahankan massa otot saat defisit kalori sehingga bentuk badan tetap kencang.',
      'Jalan kaki harian (NEAT 7.000–10.000 langkah) jauh lebih mudah dijaga konsistensinya dibanding HIIT ekstrem setiap hari.',
    ],
    bodyMarkdown: `## Ringkasan 60 Detik Konteks Lokal
Banyak pemula di Indonesia langsung memaksakan lari jauh atau HIIT berat 7 hari seminggu saat ingin menurunkan berat badan. Dampaknya: nafsu makan melonjak, sendi kelelahan, lalu berhenti di pekan kedua.

## Kombinasi Paling Realistis untuk Pekerja Sibuk
- **Prioritas 1:** Latihan beban 3× seminggu (30–40 menit, cukup dumbbell atau berat badan).
- **Prioritas 2:** Tambah jalan kaki santai 15–20 menit setelah makan siang atau sore.
- **Prioritas 3:** Gunakan kardio intensitas sedang 1–2× seminggu hanya sebagai pelengkap kesehatan jantung.`,
    videoEmbedUrl: null,
    videoTimestamps: [
      { time: '00:00', label: 'Mitos keringat & pembakaran lemak lokal' },
      { time: '03:15', label: 'Peran latihan beban menjaga metabolisme saat defisit' },
      { time: '06:40', label: 'Strategi jalan kaki (NEAT) bagi pekerja kantoran' },
      { time: '09:20', label: 'Jadwal mingguan realistis untuk pemula' },
    ],
    actionToday:
      'Tambahkan target jalan kaki santai 15 menit setelah makan malam hari ini dan jadwalkan 3 sesi latihan beban untuk pekan ini.',
    primarySourceUrl: 'https://www.youtube.com/@2NineFitIndonesia',
    primarySourceLabel: '2Nine Fit Indonesia (Bobby Ida) — YouTube Channel',
    qualityScore: 84,
    readTimeMinutes: 3,
    status: 'PUBLISHED',
    publishedAt: '2026-12-18T08:00:00Z',
    tagSlugs: ['beginner', 'fat_loss', 'home_workout', 'dumbbell_only', 'recovery'],
    storeLinks: [],
  },

  // 3. NUTRITION — Playbook (Tier 1: Harvard T.H. Chan)
  {
    id: 'urban-nut-piring-lokal-halal',
    sourceKey: 'harvard_nutrition',
    sourceName: 'Harvard T.H. Chan - The Nutrition Source',
    sourceTier: 1,
    slug: 'adaptasi-healthy-eating-plate-menu-warteg-halal',
    title: 'Adaptasi Healthy Eating Plate untuk Menu Warteg & Bekal Halal Harian',
    pillar: 'nutrition',
    contentFormat: 'playbook',
    verdictBadge: null,
    tldrPoints: [
      'Gunakan komposisi piring visual: 1/2 sayur, 1/4 protein berkualitas, 1/4 karbohidrat utuh — tanpa ribet timbang gram.',
      'Menu lokal halal seperti tempe bacem/kukus, telur dadar tipis minyak, dada ayam bakar, dan tumis buncis mudah memenuhi target protein.',
      'Kurangi kalori cair (es teh manis & kopi susu gula aren) terlebih dahulu sebelum memotong nasi secara ekstrem.',
      'Pola makan yang hemat dan tersedia di sekitar kantor adalah pola makan yang paling bisa bertahan jangka panjang.',
    ],
    bodyMarkdown: `## Mengapa Diet Ketat Sering Gagal di Minggu Kedua?
Diet yang memaksa bahan impor mahal sulit dipertahankan di tengah jadwal sibuk. Prinsip *Healthy Eating Plate* dari Harvard T.H. Chan justru sangat cocok diadaptasi ke warung makan lokal halal.

## Formula Pesan Makan Siang (Budget-Friendly)
- **Protein (1/4 piring+):** Pilih 2 sumber protein rendah minyak — misal dada ayam bakar/pepes ikan + 1 potong tempe atau 1 telur rebus/balado.
- **Sayur (1/2 piring):** Capcay kuah, tumis kangkung/buncis, atau pecel dengan bumbu secukupnya.
- **Karbohidrat (1/4 piring):** Nasi merah atau setengah porsi nasi putih biasa.
- **Minuman:** Air mineral atau teh tawar hangat/es tanpa gula.

## Dampak pada Energi Sore Hari
Kombinasi serat sayur + protein tinggi memperlambat lonjakan gula darah setelah makan siang, sehingga rasa kantuk berat jam 14.00 berkurang drastis.`,
    actionToday:
      'Pada makan siang hari ini, tukar minuman manis dengan air mineral atau teh tawar dan tambah satu porsi protein ekstra (telur rebus atau tempe).',
    primarySourceUrl: 'https://nutritionsource.hsph.harvard.edu/healthy-eating-plate/',
    primarySourceLabel: 'Harvard T.H. Chan — The Healthy Eating Plate',
    qualityScore: 95,
    readTimeMinutes: 4,
    status: 'PUBLISHED',
    publishedAt: '2026-12-19T08:00:00Z',
    tagSlugs: ['omnivore', 'halal_local', 'calorie_deficit', 'blood_sugar', 'busy_schedule', 'budget_friendly', 'high_protein', 'whole_grains'],
    storeLinks: [],
  },

  // 4. NUTRITION — Fact Check (Tier 1: Examine.com)
  {
    id: 'urban-nut-factcheck-creatine',
    sourceKey: 'examine_com',
    sourceName: 'Examine.com',
    sourceTier: 1,
    slug: 'worth-it-vs-skip-suplemen-creatine-monohydrate',
    title: 'Worth It vs Skip: Suplemen Creatine Monohydrate untuk Latihan & Fokus',
    pillar: 'nutrition',
    contentFormat: 'fact_check',
    verdictBadge: 'PROVEN',
    tldrPoints: [
      'Creatine Monohydrate adalah salah satu suplemen dengan bukti klinis terkuat untuk kekuatan otot dan performa repetisi.',
      'Dosis standar 3–5 gram per hari sudah cukup; fase loading dosis tinggi tidak wajib.',
      'Aman bagi orang dewasa sehat berdasarkan ratusan studi jangka panjang; cukup jaga hidrasi air harian.',
      'Pilih jenis Monohydrate murni tanpa campuran mahal — versi HCL atau buffered tidak terbukti lebih unggul.',
    ],
    bodyMarkdown: `## Putusan Bukti: PROVEN (Worth It)
Dari ratusan suplemen kebugaran di pasaran, mayoritas tidak memiliki bukti kuat. Menurut rangkuman independen Examine.com terhadap ratusan uji klinis acak (RCT), **Creatine Monohydrate** secara konsisten meningkatkan simpanan fosfokreatin otot untuk tenaga eksplosif.

## Siapa yang Paling Terbantu?
- Pelaku latihan beban atau kalistenik yang ingin menambah kekuatan dan massa otot (*lean bulk* maupun *maintenance*).
- Pelaku pola makan nabati (*plant-based*) yang secara alami memiliki cadangan kreatin otot lebih rendah.

## Yang Perlu Di-Skip
- **Fase loading 20g/hari:** Sering memicu rasa kembung di lambung; konsumsi 3–5g/hari mencapai saturasi penuh dalam 3–4 pekan dengan nyaman.
- **Klaim "tanpa retensi air":** Air yang ditarik kreatin berada di dalam sel otot (intraseluler), bukan membuat gemuk.`,
    actionToday:
      'Sebelum membeli suplemen apa pun, pastikan asupan protein harian dari makanan utuh sudah stabil minimal 1,4–1,6 g/kg berat badan terlebih dahulu.',
    primarySourceUrl: 'https://examine.com/supplements/creatine/',
    primarySourceLabel: 'Examine.com — Creatine Evidence Summary',
    qualityScore: 95,
    readTimeMinutes: 3,
    status: 'PUBLISHED',
    publishedAt: '2026-12-17T08:00:00Z',
    tagSlugs: ['omnivore', 'plant_based', 'lean_bulk', 'maintenance', 'budget_friendly', 'supplements'],
    storeLinks: [],
  },

  // 5. SKINCARE — Playbook (Tier 1: AAD & Lab Muffin) -> Linked to OerbanStore Skincare!
  {
    id: 'urban-skin-minimalist-3step-oily',
    sourceKey: 'aad_org',
    sourceName: 'American Academy of Dermatology (AAD)',
    sourceTier: 1,
    slug: 'rutinitas-skincare-3-langkah-kulit-berminyak-tropis',
    title: 'Rutinitas Skincare 3 Langkah Kulit Berminyak di Iklim Tropis',
    pillar: 'skincare',
    contentFormat: 'playbook',
    verdictBadge: null,
    tldrPoints: [
      'Kulit berminyak di cuaca lembap Indonesia tidak butuh 10 langkah berlapis — cukup Cleanser, Treatment/Moisturizer ringan, dan Sunscreen SPF 30+.',
      'Gunakan pembersih wajah pH seimbang dengan Salicylic Acid (BHA) lembut untuk mengangkat sebum tanpa membuat kulit kering ketarik.',
      'Sunscreen berbasis air (water-based, non-comedogenic) wajib dipakai setiap pagi meski bekerja di dalam ruangan dekat jendela.',
      'Saat malam hari, fokuskan pemulihan skin barrier dengan Ceramide agar produksi minyak tidak makin reaktif.',
    ],
    bodyMarkdown: `## Mengapa Layering Terlalu Banyak Justru Memicu Jerawat?
Di suhu tropis 30–34°C dengan kelembapan tinggi, tumpukan toner, essence, dan krim tebal menghambat penguapan keringat serta menyumbat pori. Standar American Academy of Dermatology (AAD) menekankan konsistensi 3 langkah inti.

## Protokol Pagi & Malam (Simple & Worth It)
- **Pagi:** Gentle facial wash → Sunscreen SPF 35+ tekstur ringan bebas whitecast (takaran 2 ruas jari).
- **Malam:** Facial wash pembersih minyak & debu komuter → Serum/pelembap berbahan **Ceramide** untuk menenangkan skin barrier.
- **Opsional 2–3×/minggu:** Eksfoliasi lembut berbahan Salicylic Acid (BHA) jika pori mudah tersumbat.

## Tanda Rutinitas Anda Sudah Tepat
Kulit terasa nyaman 30 menit setelah cuci muka (tidak perih/ketarik), tidak muncul beruntusan baru dalam 2 pekan, dan Anda sanggup menjalaninya setiap hari kurang dari 3 menit.`,
    actionToday:
      'Sederhanakan rak skincare Anda malam ini: sisakan hanya 1 pembersih lembut, 1 pelembap/serum barrier, dan 1 sunscreen pagi selama 14 hari ke depan.',
    primarySourceUrl: 'https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-tips-dermatologists-use',
    primarySourceLabel: 'American Academy of Dermatology (AAD) — Skin Care Basics',
    qualityScore: 95,
    readTimeMinutes: 4,
    status: 'PUBLISHED',
    publishedAt: '2026-12-22T08:00:00Z',
    tagSlugs: ['oily_skin', 'combination_skin', 'acne_control', 'skin_barrier', 'tropical_climate', 'minimalist_3step', 'salicylic_acid', 'ceramide', 'spf30_plus'],
    storeLinks: [
      {
        productId: 'salises-oil-control-facewash',
        matchReason: 'Pembersih bebas sabun dengan Salicylic Acid 1.5% + Zinc PCA untuk kontrol minyak harian.',
        displayOrder: 1,
      },
      {
        productId: 'daily-sunscreen-spf35',
        matchReason: 'Sunscreen water-based SPF 35 PA++++ non-comedogenic tanpa whitecast untuk iklim tropis.',
        displayOrder: 2,
      },
      {
        productId: 'barrier-night-serum-30ml',
        matchReason: 'Serum malam Ceramide NP + Hyaluronic untuk menjaga elastisitas skin barrier.',
        displayOrder: 3,
      },
    ],
  },

  // 6. SKINCARE — Fact Check (Tier 1: Lab Muffin) -> Linked to Daily Sunscreen
  {
    id: 'urban-skin-factcheck-sunscreen-indoor',
    sourceKey: 'lab_muffin_rss',
    sourceName: 'Lab Muffin Beauty Science',
    sourceTier: 1,
    slug: 'worth-it-vs-skip-pakai-sunscreen-di-dalam-ruangan',
    title: 'Worth It vs Skip: Wajibkah Pakai Sunscreen Saat Kerja Indoor?',
    pillar: 'skincare',
    contentFormat: 'fact_check',
    verdictBadge: 'CONDITIONAL',
    tldrPoints: [
      'Sinar UVA menembus kaca jendela biasa dan menjadi pemicu utama penuaan dini serta flek gelap.',
      'Jika meja kerja Anda berada dalam jarak < 2 meter dari jendela dengan paparan langit langsung, sunscreen tetap sangat disarankan.',
      'Jika ruangan gelap tanpa cahaya matahari langsung, manfaat sunscreen jauh lebih kecil — fokuskan pemakaian saat komuter keluar rumah.',
      'Pilih formula ringan bebas lengket agar Anda tidak malas memakainya setiap pagi.',
    ],
    bodyMarkdown: `## Putusan Bukti: CONDITIONAL (Tergantung Paparan Jendela & Komuter)
Dr. Michelle Wong (Lab Muffin Beauty Science) menjelaskan secara kuantitatif bahwa kaca jendela memblokir sebagian besar UVB (penyebab sunburn), namun tetap meloloskan sebagian besar **UVA** yang menembus lapisan dermis kulit.

## Kapan Wajib Pakai?
- Saat berangkat/pulang kerja (terpapar matahari di jalan atau transportasi umum).
- Saat duduk dekat jendela kaca bening yang melihat langsung ke langit terbuka.
- Saat Anda sedang memakai bahan aktif seperti Retinol atau eksfolian AHA/BHA.

## Kapan Boleh Santai?
Di ruang dalam gedung tanpa jendela atau setelah matahari terbenam, Anda tidak perlu reapply setiap 2 jam.`,
    actionToday:
      'Cek posisi meja kerja Anda siang ini: jika terkena cahaya langit langsung atau Anda keluar beli makan siang, jadikan sunscreen SPF 35+ langkah wajib terakhir di pagi hari.',
    primarySourceUrl: 'https://labmuffin.com/should-you-wear-sunscreen-indoors-an-analysis-with-video/',
    primarySourceLabel: 'Lab Muffin Beauty Science — Sunscreen Indoors Analysis',
    qualityScore: 95,
    readTimeMinutes: 3,
    status: 'PUBLISHED',
    publishedAt: '2026-12-21T08:00:00Z',
    tagSlugs: ['oily_skin', 'dry_skin', 'sensitive_skin', 'anti_aging', 'brightening', 'tropical_climate', 'spf30_plus'],
    storeLinks: [
      {
        productId: 'daily-sunscreen-spf35',
        matchReason: 'Formula water-based ringan nyaman dipakai setiap hari di bawah aktivitas kantor maupun luar ruang.',
        displayOrder: 1,
      },
    ],
  },

  // 7. STYLE — Buying Criteria (Tier 2: Real Men Real Style) -> Linked to OerbanStore Menswear
  {
    id: 'urban-style-buying-criteria-kaos-boxy-pria',
    sourceKey: 'real_men_real_style',
    sourceName: 'Real Men Real Style',
    sourceTier: 2,
    slug: 'kriteria-memilih-kaos-dasar-dan-capsule-wardrobe-pria',
    title: 'Kriteria Memilih Kaos & Item Dasar Pria yang Awet untuk Capsule Wardrobe',
    pillar: 'style',
    contentFormat: 'buying_criteria',
    verdictBadge: null,
    tldrPoints: [
      'Kerah rib tebal (>= 2,5–3 cm) dan jahitan rantai bahu menentukan apakah kaos tetap rapi setelah 30+ kali cuci.',
      'Untuk iklim tropis, katun combed 24s heavyweight memberi siluet jatuh tegas tanpa menerawang sekaligus tetap bernapas.',
      'Prioritaskan warna netral (charcoal, obsidian, olive, bone white) agar 5 atasan dan 3 bawahan menghasilkan 15+ kombinasi rapi.',
      'Periksa ukuran flatlay lebar dada & panjang baju dalam cm, bukan sekadar label huruf S/M/L/XL.',
    ],
    bodyMarkdown: `## Mengapa Banyak Kaos Murah Terlihat Kusut dalam 1 Bulan?
Biaya per pemakaian (*cost-per-wear*) jauh lebih penting daripada harga label awal. Kaos berbahan terlalu tipis atau kerah rib longgar cepat melintir setelah dicuci, sehingga akhirnya tidak pernah dipakai lagi.

## 4 Kriteria Objektif Sebelum Membeli Item Dasar Pria
1. **Gramasi & Serat Kain:** Pilih 100% katun combed tebal (24s / 240–280 GSM) yang menyerap keringat tropis namun berstruktur tegas di bahu.
2. **Proporsi Panjang & Bahu:** Potongan boxy sedikit lebih pendek di pinggul membantu proporsi kaki terlihat lebih jenjang.
3. **Palet Warna Saling Kunci:** Charcoal, hitam obsidian, dan olive drab cocok dipadukan lintas acara kasual hingga smart-casual.
4. **Perawatan Uap Ringkas:** Merapikan serat katun dengan *garment steamer* jauh lebih awet dibanding setrika bersuhu terlalu panas.`,
    actionToday:
      'Buka lemari Anda 5 menit hari ini, ambil 1 kaos paling nyaman dipakai, lalu ukur lebar dada dan panjangnya (cm) sebagai patokan belanja selamanya.',
    primarySourceUrl: 'https://www.realmenrealstyle.com/t-shirt-fit-guide/',
    primarySourceLabel: 'Real Men Real Style — T-Shirt Fit & Wardrobe Essentials',
    qualityScore: 85,
    readTimeMinutes: 4,
    status: 'PUBLISHED',
    publishedAt: '2026-12-23T08:00:00Z',
    tagSlugs: ['menswear', 'neutral_undertone', 'capsule_wardrobe', 'body_proportion', 'tropical_breathable', 'daily_casual', 'worth_it_basics', 'fit_tailoring'],
    storeLinks: [
      {
        productId: 'boxy-tee-charcoal',
        matchReason: '100% Heavy Combed Cotton 24s dengan rib kerah 3cm anti-melar dan ukuran flatlay 1:1.',
        displayOrder: 1,
      },
      {
        productId: 'cargo-pants-olive',
        matchReason: 'Bawahan relaxed straight warna netral olive drab yang mudah dipadukan untuk capsule wardrobe.',
        displayOrder: 2,
      },
      {
        productId: 'vulcanized-low-sneakers-bone',
        matchReason: 'Sneakers kanvas warna bone white serbaguna dengan ukuran EU terstandar.',
        displayOrder: 3,
      },
    ],
  },

  // 8. STYLE — Playbook (Tier 2: Ellie-Jean Royden) -> Linked to OerbanStore Womenswear
  {
    id: 'urban-style-proporsi-smart-casual-wanita',
    sourceKey: 'body_and_style',
    sourceName: 'Ellie-Jean Royden (Body & Style)',
    sourceTier: 2,
    slug: 'aturan-proporsi-sepertiga-smart-casual-wanita-tropis',
    title: 'Aturan Proporsi 1/3–2/3 untuk Gaya Smart Casual Wanita yang Rapi & Sejuk',
    pillar: 'style',
    contentFormat: 'playbook',
    verdictBadge: null,
    tldrPoints: [
      'Membagi siluet tubuh menjadi rasio 1/3 atasan dan 2/3 bawahan (rule of thirds) otomatis menciptakan efek jenjang dan seimbang.',
      'Padukan celana high-waist lipit lebar dengan kemeja poplin bernapas atau jaket cropped agar rapi dari kantor hingga makan malam.',
      'Pilih bahan katun poplin atau poly-rayon anti-kusut untuk kenyamanan aktivitas seharian di iklim tropis.',
    ],
    bodyMarkdown: `## Mengapa Outfit Terlihat "Kurang Pas" Meski Barangnya Bagus?
Analisis proporsi dari Body & Style menunjukkan bahwa masalah utama sering bukan pada bentuk tubuh, melainkan titik potong busana tepat di garis 50/50 pinggul yang memendekkan siluet visual.

## Formula Praktis Smart Casual Wanita
- **Atasan Terstruktur:** Kemeja poplin 145 GSM dimasukkan sebagian (*French tuck*) atau jaket utilitas *cropped* tepat di garis pinggang.
- **Bawahan High-Waist:** Celana kulot lipit dua depan warna netral (espresso/charcoal) untuk memanjangkan garis kaki.
- **Sentuhan Akhir Minimalis:** Sneakers kulit putih bersih atau satu aksesori halus (kalung rantai tipis / tas terstruktur) tanpa berlebihan.`,
    actionToday:
      'Coba satu setelan kerja Anda besok dengan teknik French tuck (masukkan bagian depan kemeja ke celana high-waist) dan lihat perbedaan proporsinya di cermin.',
    primarySourceUrl: 'https://www.youtube.com/@elliejeanroyden',
    primarySourceLabel: 'Ellie-Jean Royden (Body & Style) — Proportion & Capsule Framework',
    qualityScore: 85,
    readTimeMinutes: 4,
    status: 'PUBLISHED',
    publishedAt: '2026-12-22T10:00:00Z',
    tagSlugs: ['womenswear', 'warm_undertone', 'neutral_undertone', 'capsule_wardrobe', 'body_proportion', 'tropical_breathable', 'work_smart_casual', 'fit_tailoring', 'layering_light'],
    storeLinks: [
      {
        productId: 'poplin-shirt-chalk',
        matchReason: 'Kemeja katun poplin 145 GSM sejuk dan rapi untuk tampilan kerja hybrid tropis.',
        displayOrder: 1,
      },
      {
        productId: 'pleated-trousers-espresso',
        matchReason: 'Celana high-waist double-pleat yang langsung membangun rasio proporsi 1/3–2/3.',
        displayOrder: 2,
      },
      {
        productId: 'minimal-court-sneakers-white',
        matchReason: 'Sneakers kulit minimalis putih bersih yang menyatu rapi dengan celana lebar.',
        displayOrder: 3,
      },
    ],
  },

  // 9. HABITS — Playbook (Tier 2: Huberman Lab + Tier 1 BMJ support)
  {
    id: 'urban-hab-cahaya-sirkadian-tidur',
    sourceKey: 'huberman_lab',
    sourceName: 'Huberman Lab',
    sourceTier: 2,
    slug: 'protokol-cahaya-pagi-10-menit-tidur-lebih-nyenyak',
    title: 'Protokol Cahaya Pagi 10 Menit untuk Energi Siang & Tidur Lebih Nyenyak',
    pillar: 'habits',
    contentFormat: 'playbook',
    verdictBadge: null,
    tldrPoints: [
      'Paparan cahaya matahari alami dalam 30–60 menit setelah bangun menyetel ulang jam sirkadian otak (tanpa biaya apa pun).',
      'Cukup 5–10 menit di luar ruangan saat cerah (atau 15 menit saat mendung) — jangan melihat matahari langsung dan jangan lewat kaca jendela.',
      'Tunda kafein 60–90 menit setelah bangun untuk menghindari crash energi berat di sore hari.',
      'Redupkan lampu terang dan layar 60 menit sebelum tidur untuk memicu pelepasan melatonin alami.',
    ],
    bodyMarkdown: `## Mengapa Sudah Tidur 7 Jam Tapi Masih Terasa Lelah?
Jam biologis tubuh (*circadian rhythm*) diatur terutama oleh reseptor cahaya di retina mata. Pekerja kantoran yang langsung menatap layar ponsel di kamar gelap lalu berpindah ke ruang ber-AC sering mengalami sinyal sirkadian yang kabur.

## Protokol 3 Langkah Tanpa Biaya (Di Bawah 10 Menit)
1. **Pagi (06.00–08.00):** Keluar ke teras atau jalan kaki singkat 10 menit segera setelah bangun untuk menangkap cahaya langit pagi.
2. **Jeda Kafein:** Minum air putih dulu; nikmati kopi pertama 60–90 menit setelah bangun dan hentikan kafein 8–10 jam sebelum jam tidur.
3. **Malam:** Pindah ke cahaya lampu hangat redup 1 jam sebelum tidur agar sinyal kantuk datang tepat waktu.`,
    actionToday:
      'Besok pagi, luangkan 10 menit berdiri di luar rumah/balkon sambil minum segelas air putih sebelum membuka media sosial atau meminum kopi.',
    primarySourceUrl: 'https://www.hubermanlab.com/newsletter/toolkit-for-sleep',
    primarySourceLabel: 'Huberman Lab — Evidence-Based Sleep & Circadian Toolkit',
    qualityScore: 86,
    readTimeMinutes: 3,
    status: 'PUBLISHED',
    publishedAt: '2026-12-24T08:00:00Z',
    tagSlugs: ['morning_person', 'office_worker', 'sleep_quality', 'energy_management', 'zero_cost', 'under_10min', 'daily_routine', 'circadian_light'],
    storeLinks: [],
  },

  // 10. HABITS — Playbook (Tier 2 Evergreen: James Clear Atomic Habits)
  {
    id: 'urban-hab-habit-stacking-pekerja-sibuk',
    sourceKey: 'james_clear_evergreen',
    sourceName: 'James Clear (Atomic Habits)',
    sourceTier: 2,
    slug: 'habit-stacking-2-menit-konsisten-tanpa-motivasi',
    title: 'Habit Stacking 2 Menit: Cara Konsisten Berubah Tanpa Menunggu Motivasi',
    pillar: 'habits',
    contentFormat: 'playbook',
    verdictBadge: null,
    tldrPoints: [
      'Motivasi naik-turun, tetapi pemicu rutinitas lama (sikat gigi, seduh kopi, pulang kerja) terjadi otomatis setiap hari.',
      'Rumus Habit Stacking: "Setelah [KEBIASAAN LAMA], saya akan langsung melakukan [KEBIASAAN BARU 2 MENIT]."',
      'Perkecil gesekan lingkungan: letakkan sunscreen di sebelah sikat gigi atau sepatu olahraga dekat pintu.',
      'Fokus menjaga rantai konsistensi dengan aturan "jangan bolong dua hari berturut-turut".',
    ],
    bodyMarkdown: `## Mengapa Target Besar Sering Kandas di Hari Ke-5?
Target abstrak seperti "mulai hidup sehat" atau "rajin skincare" menuntut terlalu banyak keputusan setiap hari. Pendekatan *Habit Stacking* menempelkan kebiasaan baru berdurasi < 2 menit tepat di belakang kebiasaan otomatis yang sudah mapan.

## 3 Contoh Praktis Habit Stacking Lintas Pilar
- **Skincare:** *"Setelah sikat gigi pagi, saya langsung mengoleskan sunscreen SPF 35+."*
- **Fitness:** *"Setelah melepas sepatu pulang kerja, saya langsung melakukan 10 push-up atau 15 squat."*
- **Fokus:** *"Setelah meletakkan ponsel di mode diam jam 22.00, saya membaca 3 halaman buku."*

## Aturan Penyelamat Konsistensi
Hari yang buruk pasti terjadi. Kuncinya bukan kesempurnaan 100%, melainkan segera kembali ke rutinitas di hari berikutnya (*never miss twice*).`,
    actionToday:
      'Tulis satu kalimat Habit Stacking di catatan ponsel Anda sekarang dan letakkan barang pemicunya di tempat yang langsung terlihat mata besok pagi.',
    primarySourceUrl: 'https://jamesclear.com/habit-stacking',
    primarySourceLabel: 'James Clear — Habit Stacking Guide (Evergreen Reference)',
    qualityScore: 82,
    readTimeMinutes: 3,
    status: 'PUBLISHED',
    publishedAt: '2026-12-23T12:00:00Z',
    tagSlugs: ['office_worker', 'deep_focus', 'consistency', 'zero_cost', 'under_10min', 'daily_routine', 'habit_stacking', 'dopamine_control'],
    storeLinks: [],
  },
];
