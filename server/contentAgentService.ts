import { GoogleGenAI } from '@google/genai';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  buildSeedEditorialContents,
  getWibDateString,
} from '../src/data/editorialContent.ts';
import type {
  ContentAgentRun,
  ContentFeedResponse,
  ContentTopic,
  ContentType,
  EditorialContent,
} from '../src/types.ts';
import {
  readJsonBodyWithLimit,
  resolveEnvValue,
  sendJson,
  verifyAdminApiRequest,
} from './aiCsService.ts';

const AGENT_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-latest'] as const;

const EDITORIAL_THUMBNAILS: Record<ContentType, Record<ContentTopic, string>> = {
  news: {
    trends: '/editorial/editorial_trends_news.webp',
    lifestyle: '/editorial/editorial_material_craft.webp',
    habit: '/editorial/editorial_habit_research.webp',
  },
  video: {
    lifestyle: '/editorial/editorial_lifestyle_video.webp',
    trends: '/editorial/editorial_trends_news.webp',
    habit: '/editorial/editorial_morning_habit.webp',
  },
  research: {
    habit: '/editorial/editorial_habit_research.webp',
    lifestyle: '/editorial/editorial_scent_research.jpg',
    trends: '/editorial/editorial_material_craft.webp',
  },
  education: {
    lifestyle: '/editorial/editorial_education_wellness.webp',
    habit: '/editorial/editorial_morning_habit.webp',
    trends: '/editorial/editorial_selfcare_daily.webp',
  },
};

const VALID_CONTENT_TYPES: readonly ContentType[] = ['news', 'video', 'research', 'education'];
const VALID_TOPICS: readonly ContentTopic[] = ['lifestyle', 'trends', 'habit'];

interface DbEditorialRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  key_takeaways: string[] | null;
  content_type: ContentType;
  topic: ContentTopic;
  thumbnail_url: string;
  thumbnail_alt: string | null;
  video_url: string | null;
  video_duration: string | null;
  source_name: string;
  source_url: string | null;
  author_name: string;
  read_time_minutes: number;
  is_trending: boolean;
  is_breaking_news: boolean;
  view_count: number;
  published_at: string;
  edition_date: string;
  tags: string[] | null;
  generated_by_agent: boolean;
  agent_model: string | null;
  related_product_slugs: string[] | null;
}

interface DbAgentRunRow {
  id: string;
  edition_date: string;
  status: ContentAgentRun['status'];
  trigger_source: ContentAgentRun['triggerSource'];
  items_generated: number;
  model_used: string;
  summary: string;
  created_at: string;
}

// In-memory store for fast local runtime & resilience when Supabase service role / table is not yet migrated
const memoryItems = new Map<string, EditorialContent>();
const memoryRuns: ContentAgentRun[] = [];
let inFlightDailySync: Promise<ContentAgentRun> | null = null;
let lastAutoCheckedEdition: string | null = null;

function ensureMemorySeeded() {
  if (memoryItems.size > 0) return;
  for (const item of buildSeedEditorialContents()) {
    memoryItems.set(item.slug, item);
  }
}

export function slugifyEditorialTitle(raw: string, suffix?: string): string {
  const base = String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  const cleanBase = base || 'editorial-harian';
  return suffix ? `${cleanBase}-${suffix}` : cleanBase;
}

export function resolveEditorialThumbnail(
  contentType: ContentType,
  topic: ContentTopic,
  candidate?: string
): string {
  const clean = String(candidate || '').trim();
  if (clean.startsWith('/editorial/') && !clean.includes('..')) {
    return clean;
  }
  return EDITORIAL_THUMBNAILS[contentType][topic];
}

function mapDbRowToEditorial(row: DbEditorialRow): EditorialContent {
  const contentType = VALID_CONTENT_TYPES.includes(row.content_type) ? row.content_type : 'news';
  const topic = VALID_TOPICS.includes(row.topic) ? row.topic : 'lifestyle';
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    body: row.body,
    keyTakeaways: Array.isArray(row.key_takeaways) ? row.key_takeaways.filter(Boolean) : [],
    contentType,
    topic,
    thumbnailUrl: resolveEditorialThumbnail(contentType, topic, row.thumbnail_url),
    thumbnailAlt: row.thumbnail_alt || row.title,
    videoUrl: row.video_url || undefined,
    videoDuration: row.video_duration || undefined,
    sourceName: row.source_name || 'Oerban Editorial Agent',
    sourceUrl: row.source_url || undefined,
    authorName: row.author_name || 'Oerban AI Agent',
    readTimeMinutes: Math.max(1, Number(row.read_time_minutes) || 4),
    isTrending: Boolean(row.is_trending),
    isBreakingNews: Boolean(row.is_breaking_news),
    viewCount: Math.max(0, Number(row.view_count) || 0),
    publishedAt: row.published_at,
    editionDate: String(row.edition_date).slice(0, 10),
    tags: Array.isArray(row.tags) ? row.tags.filter(Boolean) : [],
    generatedByAgent: Boolean(row.generated_by_agent),
    agentModel: row.agent_model || undefined,
    relatedProductSlugs: Array.isArray(row.related_product_slugs)
      ? row.related_product_slugs.filter(Boolean)
      : undefined,
  };
}

function mapDbRunRow(row: DbAgentRunRow): ContentAgentRun {
  return {
    id: row.id,
    editionDate: String(row.edition_date).slice(0, 10),
    status: row.status,
    triggerSource: row.trigger_source,
    itemsGenerated: row.items_generated,
    modelUsed: row.model_used,
    summary: row.summary,
    createdAt: row.created_at,
  };
}

function createSupabaseClientForContent(preferServiceRole: boolean): SupabaseClient | null {
  const url = resolveEnvValue(['supabase_project_url', 'VITE_SUPABASE_URL']);
  const serviceKey = resolveEnvValue(['SUPABASE_SERVICE_ROLE_KEY']);
  const anonKey = resolveEnvValue([
    'supabase_publishable_key',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'VITE_SUPABASE_ANON_KEY',
  ]);
  const key = preferServiceRole ? serviceKey || anonKey : anonKey || serviceKey;
  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) =>
        fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(4500) }),
    },
  });
}

function hasServiceRoleKey(): boolean {
  return Boolean(resolveEnvValue(['SUPABASE_SERVICE_ROLE_KEY']));
}

function getAgentGeminiKey(): string | undefined {
  return resolveEnvValue(['ADMIN_GEMINI_API_KEY', 'GEMINI_API_KEY', 'CS_GEMINI_API_KEY']);
}

function safeParseJsonArray(rawText: string): unknown[] | null {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  const tryParse = (str: string): unknown[] | null => {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown[] }).items)) {
        return (parsed as { items: unknown[] }).items;
      }
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(candidate);
  if (direct) return direct;

  const firstBracket = candidate.indexOf('[');
  const lastBracket = candidate.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    return tryParse(candidate.slice(firstBracket, lastBracket + 1));
  }
  return null;
}

export function normalizeGeneratedAgentItems(
  rawItems: unknown[],
  editionDate: string,
  modelUsed: string
): EditorialContent[] {
  const nowMs = Date.now();
  const result: EditorialContent[] = [];
  const usedSlugs = new Set<string>();

  for (let i = 0; i < rawItems.length && result.length < 4; i++) {
    const raw = rawItems[i];
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;

    const title = String(obj.title || '').trim();
    const excerpt = String(obj.excerpt || '').trim();
    const body = String(obj.body || '').trim();
    if (!title || !excerpt || body.length < 80) continue;

    const rawType = String(obj.contentType || obj.content_type || '').toLowerCase() as ContentType;
    const contentType: ContentType = VALID_CONTENT_TYPES.includes(rawType)
      ? rawType
      : VALID_CONTENT_TYPES[result.length % VALID_CONTENT_TYPES.length];

    const rawTopic = String(obj.topic || '').toLowerCase() as ContentTopic;
    const topic: ContentTopic = VALID_TOPICS.includes(rawTopic)
      ? rawTopic
      : VALID_TOPICS[result.length % VALID_TOPICS.length];

    let slug = slugifyEditorialTitle(title, editionDate);
    if (usedSlugs.has(slug)) {
      slug = `${slug}-${result.length + 1}`;
    }
    usedSlugs.add(slug);

    const rawTakeaways = Array.isArray(obj.keyTakeaways)
      ? obj.keyTakeaways
      : Array.isArray(obj.key_takeaways)
        ? obj.key_takeaways
        : [];
    const keyTakeaways = rawTakeaways
      .map((item) => String(item || '').trim())
      .filter(Boolean)
      .slice(0, 4);

    const rawTags = Array.isArray(obj.tags) ? obj.tags : [];
    const tags = rawTags
      .map((t) => String(t || '').trim())
      .filter(Boolean)
      .slice(0, 5);

    const rawRelated = Array.isArray(obj.relatedProductSlugs) ? obj.relatedProductSlugs : [];
    const relatedProductSlugs = rawRelated
      .map((s) => String(s || '').trim())
      .filter((s) => /^[a-z0-9-]+$/.test(s))
      .slice(0, 3);

    const readTime = Math.min(12, Math.max(2, Number(obj.readTimeMinutes) || Math.ceil(body.length / 650)));

    result.push({
      id: `agent-${editionDate}-${contentType}-${i + 1}`,
      slug,
      title: title.slice(0, 140),
      excerpt: excerpt.slice(0, 260),
      body,
      keyTakeaways:
        keyTakeaways.length > 0
          ? keyTakeaways
          : [excerpt.slice(0, 140)],
      contentType,
      topic,
      thumbnailUrl: resolveEditorialThumbnail(contentType, topic),
      thumbnailAlt: `${title} — OerbanStore Editorial`,
      videoDuration:
        contentType === 'video'
          ? String(obj.videoDuration || '05:45').slice(0, 12)
          : undefined,
      sourceName: String(obj.sourceName || 'Oerban AI Daily Agent').slice(0, 80),
      authorName: String(obj.authorName || 'Oerban Editorial Agent').slice(0, 60),
      readTimeMinutes: readTime,
      isTrending: Boolean(obj.isTrending ?? (contentType === 'news' || result.length < 2)),
      isBreakingNews: contentType === 'news' ? Boolean(obj.isBreakingNews ?? true) : false,
      viewCount: 420 + (4 - result.length) * 185,
      publishedAt: new Date(nowMs - result.length * 18 * 60_000).toISOString(),
      editionDate,
      tags: tags.length > 0 ? tags : [topic.toUpperCase(), contentType.toUpperCase(), 'Daily Agent'],
      generatedByAgent: true,
      agentModel: modelUsed,
      relatedProductSlugs: relatedProductSlugs.length > 0 ? relatedProductSlugs : undefined,
    });
  }

  return result;
}

function buildDeterministicDailyFallback(
  editionDate: string,
  focusTopic?: ContentTopic
): EditorialContent[] {
  const dayHash = Array.from(editionDate).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const nowMs = Date.now();
  const focus = focusTopic || VALID_TOPICS[dayHash % VALID_TOPICS.length];

  const newsThemes = [
    {
      title: `Briefing Tren Harian (${editionDate}): Kebangkitan Desain Fungsional & Gaya Hidup Slow-Living di Kota Besar`,
      excerpt:
        'Pekerja urban makin memilih kualitas material, ruang hidup bebas distraksi, dan rutinitas sadar dibanding konsumsi impulsif.',
      body: `Edisi harian ${editionDate} mencatat pergeseran nyata pada pola gaya hidup masyarakat urban modern. Setelah beberapa tahun didominasi ritme serba cepat, tren 2026 bergerak menuju keseimbangan antara estetika minimalis dan fungsi jangka panjang.

Di sektor gaya berpakaian dan keseharian, konsep "buy less, wear better" semakin kuat: konsumen mencari pakaian berpotongan presisi, bahan katun tebal 24s hingga ripstop tahan cuaca, serta produk perawatan diri ringkas yang tidak menyita waktu.

Tren serupa tampak pada kebiasaan digital. Komunitas kreatif di berbagai kota mulai menetapkan zona bebas notifikasi selama jam fokus pagi dan menggantinya dengan olahraga ringan atau jalan kaki 20 menit sebelum bekerja.`,
      takeaways: [
        'Gaya hidup slow-living fungsional menekan kelelahan keputusan harian.',
        'Investasi pada material tahan lama lebih disukai daripada belanja tren jangka pendek.',
        'Batasan notifikasi pagi meningkatkan kualitas fokus sepanjang hari.',
      ],
      topic: focus === 'habit' ? 'trends' : focus,
      related: ['heavyweight-boxy-tee-charcoal', 'cropped-utility-jacket-stone-grey'],
    },
    {
      title: `Pulse Tren (${editionDate}): Estetika Monokrom Hangat & Peran Tekstur Kain dalam Gaya Harian`,
      excerpt:
        'Kombinasi warna charcoal, stone grey, dan sand mendominasi gaya urban modern karena fleksibel dipadukan untuk kerja maupun santai.',
      body: `Pengamatan tren visual edisi ${editionDate} menunjukkan dominasi palet monokrom hangat — perpaduan obsidian, charcoal, stone grey, dan warna pasir lembut — yang memudahkan siapa pun tampil rapi tanpa usaha berlebih.

Rahasia agar tampilan palet netral tidak terasa datar adalah kontras tekstur. Menggabungkan kaos katun berstruktur dengan luaran twill atau celana pleated memberi dimensi visual instan sekaligus kenyamanan optimal di iklim tropis.

Pendekatan ini juga sejalan dengan prinsip keberlanjutan personal karena setiap potongan tetap relevan lintas musim dan mudah dipadukan ulang.`,
      takeaways: [
        'Palet netral hangat mempermudah padu padan harian lintas suasana.',
        'Kontras tekstur kain menjadi pengganti motif ramai untuk tampil modern.',
        'Lemari terkurasi mengurangi penumpukan barang yang jarang dipakai.',
      ],
      topic: 'trends' as ContentTopic,
      related: ['boxy-ripstop-workshirt-obsidian', 'relaxed-cargo-pants-olive-drab'],
    },
  ];

  const researchThemes = [
    {
      title: `Ringkasan Penelitian (${editionDate}): Efek "Two-Minute Rule" terhadap Konsistensi Pembentukan Habit Baru`,
      excerpt:
        'Studi psikologi perilaku menunjukkan menurunkan ambang mulai kebiasaan menjadi 2 menit meningkatkan tingkat konsistensi hingga 2,7 kali lipat.',
      body: `Penelitian psikologi perilaku modern menegaskan bahwa hambatan terbesar membangun kebiasaan positif bukan kurangnya motivasi, melainkan besarnya friksi awal (activation energy) saat memulai.

Dengan menerapkan "Two-Minute Rule", target besar seperti membaca 30 halaman atau olahraga 45 menit diperkecil menjadi langkah pembuka berdurasi dua menit: membuka buku dan membaca 1 halaman, atau langsung memakai sepatu olahraga dan pemanasan ringan.

Setelah melewati dua menit pertama, otak mengalami pergeseran dari fase resistensi ke fase momentum, sehingga sebagian besar peserta studi secara alami melanjutkan aktivitas lebih lama tanpa merasa terpaksa.`,
      takeaways: [
        'Friksi awal lebih menentukan keberhasilan kebiasaan dibanding motivasi sesaat.',
        'Memulai dari versi 2 menit memicu efek momentum psikologis secara alami.',
        'Lingkungan yang tertata (menyiapkan perlengkapan lebih dulu) memperbesar peluang konsistensi.',
      ],
      topic: 'habit' as ContentTopic,
    },
    {
      title: `Studi Gaya Hidup (${editionDate}): Dampak Cahaya Alami Pagi 15 Menit pada Ritme Sirkadian & Energi Kerja`,
      excerpt:
        'Paparan cahaya matahari pagi segera setelah bangun membantu menyetel jam biologis tubuh, memperbaiki fokus siang hari, dan kualitas tidur malam.',
      body: `Berbagai publikasi neurosains sirkadian menyoroti satu kebiasaan gratis berdampak besar: mendapatkan paparan cahaya alami luar ruang selama 10–15 menit dalam satu jam pertama setelah bangun tidur.

Sinyal cahaya pagi memberi instruksi jelas pada nukleus suprakiasmatik otak untuk menekan sisa melatonin dan memicu kurva kortisol sehat yang meningkatkan kewaspadaan secara alami. Menariknya, efek ini juga menyetel "timer" pelepasan melatonin 14–16 jam kemudian sehingga tidur malam menjadi lebih pulas.

Menggabungkan paparan cahaya pagi dengan jalan kaki singkat dan hidrasi air mineral menjadi fondasi rutinitas lifestyle yang mudah dipertahankan.`,
      takeaways: [
        'Cahaya alami 10–15 menit di pagi hari menyetel ulang jam biologis (ritme sirkadian).',
        'Kebiasaan ini memperbaiki energi siang hari sekaligus memudahkan tidur di malam hari.',
        'Sangat efektif jika digabungkan dengan jalan santai tanpa menatap layar ponsel.',
      ],
      topic: 'habit' as ContentTopic,
    },
  ];

  const pickedNews = newsThemes[dayHash % newsThemes.length];
  const pickedResearch = researchThemes[dayHash % researchThemes.length];

  return [
    {
      id: `agent-${editionDate}-news-1`,
      slug: slugifyEditorialTitle(pickedNews.title, editionDate),
      title: pickedNews.title,
      excerpt: pickedNews.excerpt,
      body: pickedNews.body,
      keyTakeaways: pickedNews.takeaways,
      contentType: 'news',
      topic: pickedNews.topic,
      thumbnailUrl: resolveEditorialThumbnail('news', pickedNews.topic),
      thumbnailAlt: pickedNews.title,
      sourceName: 'Oerban AI Daily Agent · News Desk',
      authorName: 'Oerban Editorial Agent',
      readTimeMinutes: 3,
      isTrending: true,
      isBreakingNews: true,
      viewCount: 1120,
      publishedAt: new Date(nowMs - 25 * 60_000).toISOString(),
      editionDate,
      tags: ['Daily Briefing', 'Trends', 'Lifestyle', editionDate],
      generatedByAgent: true,
      agentModel: 'oerban-daily-curator-v1',
      relatedProductSlugs: pickedNews.related,
    },
    {
      id: `agent-${editionDate}-research-2`,
      slug: slugifyEditorialTitle(pickedResearch.title, editionDate),
      title: pickedResearch.title,
      excerpt: pickedResearch.excerpt,
      body: pickedResearch.body,
      keyTakeaways: pickedResearch.takeaways,
      contentType: 'research',
      topic: pickedResearch.topic,
      thumbnailUrl: resolveEditorialThumbnail('research', pickedResearch.topic),
      thumbnailAlt: pickedResearch.title,
      sourceName: 'Oerban Research Digest · AI Agent',
      authorName: 'Oerban Research Agent',
      readTimeMinutes: 4,
      isTrending: true,
      isBreakingNews: false,
      viewCount: 890,
      publishedAt: new Date(nowMs - 55 * 60_000).toISOString(),
      editionDate,
      tags: ['Penelitian', 'Habit', 'Sains Harian'],
      generatedByAgent: true,
      agentModel: 'oerban-daily-curator-v1',
    },
    {
      id: `agent-${editionDate}-video-3`,
      slug: slugifyEditorialTitle(`video-kurasi-lifestyle-dan-rutinitas-harian-${editionDate}`),
      title: `Video Kurasi (${editionDate}): 5 Menit Menata Ruang, Pakaian & Fokus untuk Hari Lebih Tenang`,
      excerpt:
        'Ringkasan visual praktis cara memadukan estetika ruang minimalis, pemilihan outfit tanpa ribet, dan ritual reset sore hari.',
      body: `Episode visual singkat edisi ${editionDate} memandu Anda merapikan tiga titik friksi terbesar dalam rutinitas urban: meja kerja, pilihan pakaian pagi, dan transisi selesai kerja.

Mulai dari aturan "1-in-1-out" pada meja kerja agar hanya menyimpan benda esensial, hingga memilih 2 kombinasi outfit siap pakai sejak malam hari. Di akhir hari, lakukan reset 5 menit dengan membersihkan wajah, menyemprot aroma menenangkan, dan merapikan kembali barang pada tempatnya.

Kebiasaan visual yang teratur terbukti langsung menurunkan beban kognitif dan membuat pikiran lebih jernih menghadapi agenda esok hari.`,
      keyTakeaways: [
        'Ruang visual yang bersih membantu otak masuk ke mode fokus lebih cepat.',
        'Menyiapkan outfit dan perlengkapan sejak malam memangkas stres pagi hari.',
        'Ritual reset 5 menit di sore hari menutup siklus kerja dengan rapi.',
      ],
      contentType: 'video',
      topic: 'lifestyle',
      thumbnailUrl: resolveEditorialThumbnail('video', 'lifestyle'),
      thumbnailAlt: 'Video kurasi penataan gaya hidup minimalis harian',
      videoDuration: '05:18',
      sourceName: 'Oerban Visual Studio · AI Agent',
      authorName: 'Oerban Visual Agent',
      readTimeMinutes: 3,
      isTrending: false,
      isBreakingNews: false,
      viewCount: 740,
      publishedAt: new Date(nowMs - 85 * 60_000).toISOString(),
      editionDate,
      tags: ['Video', 'Lifestyle', 'Minimalis', 'Rutinitas'],
      generatedByAgent: true,
      agentModel: 'oerban-daily-curator-v1',
      relatedProductSlugs: ['oversized-poplin-crisp-shirt-chalk-white', 'daily-defense-mineral-sunscreen-spf-35'],
    },
    {
      id: `agent-${editionDate}-education-4`,
      slug: slugifyEditorialTitle(`edukasi-harian-merawat-pakaian-dan-kulit-${editionDate}`),
      title: `Edukasi Praktis (${editionDate}): Cara Merawat Kain Katun Heavyweight & Perawatan Diri Harian agar Awet`,
      excerpt:
        'Panduan informatif mencuci katun tebal anti-susut sekaligus membangun rutinitas perawatan diri 3 menit yang ramah untuk jadwal sibuk.',
      body: `Merawat barang berkualitas dan merawat diri sendiri berbagi prinsip yang sama: konsistensi lembut jauh lebih efektif daripada perlakuan agresif.

Untuk pakaian berbahan heavy combed cotton 24s dan ripstop:
- Cuci terbalik (inside-out) menggunakan air dingin dan detergen lembut untuk menjaga warna charcoal/obsidian tetap pekat.
- Hindari pengering bersuhu tinggi; jemur di tempat teduh dengan gantungan bahu lebar agar kerah rib tetap kokoh.

Sementara untuk perawatan diri harian, cukup jaga tiga pilar: pembersih lembut pagi-malam, hidrasi ringan, dan tabir surya SPF 35+ saat beraktivitas luar ruang.`,
      keyTakeaways: [
        'Mencuci terbalik dengan air dingin menjaga warna dan kerah kain heavyweight tetap prima.',
        'Hindari mesin pengering suhu tinggi untuk mencegah penyusutan serat katun.',
        'Perawatan diri 3 langkah konsisten lebih berdampak daripada rutinitas kompleks sesekali.',
      ],
      contentType: 'education',
      topic: 'lifestyle',
      thumbnailUrl: resolveEditorialThumbnail('education', 'lifestyle'),
      thumbnailAlt: 'Panduan edukasi perawatan pakaian dan rutinitas self-care harian',
      sourceName: 'Oerban Education Lab · AI Agent',
      authorName: 'Oerban Education Agent',
      readTimeMinutes: 4,
      isTrending: false,
      isBreakingNews: false,
      viewCount: 650,
      publishedAt: new Date(nowMs - 110 * 60_000).toISOString(),
      editionDate,
      tags: ['Edukasi', 'Care Guide', 'Lifestyle', 'Habit'],
      generatedByAgent: true,
      agentModel: 'oerban-daily-curator-v1',
      relatedProductSlugs: ['heavyweight-boxy-tee-charcoal', 'concentrated-barrier-repair-serum-30ml'],
    },
  ];
}

async function generateDailyEditionViaGemini(
  editionDate: string,
  focusTopic?: ContentTopic
): Promise<{ items: EditorialContent[]; modelUsed: string } | null> {
  const apiKey = getAgentGeminiKey();
  if (!apiKey) return null;

  const ai = new GoogleGenAI({ apiKey });
  const topicInstruction = focusTopic
    ? `Berikan penekanan ekstra pada topik "${focusTopic}", namun tetap seimbang mencakup lifestyle, trends, dan habit.`
    : 'Distribusikan seimbang di ketiga topik utama: lifestyle, trends, dan habit.';

  const prompt = `Kamu adalah OerbanStore Daily Editorial & Research AI Agent.
Tugasmu adalah menyusun EDISI HARIAN untuk tanggal ${editionDate} (WIB) dalam Bahasa Indonesia yang informatif, modern, bernas, berbasis fakta/sains populer, dan bebas gender-bias (universal untuk semua pembaca urban).

Buat TEPAT 4 item konten editorial dalam format JSON array murni (tanpa teks tambahan di luar JSON):
1. Item 1: contentType = "news" (berita / tren terkini yang relevan hari ini, isBreakingNews = true, isTrending = true)
2. Item 2: contentType = "research" (ringkasan penelitian / studi ilmiah yang praktis tentang kebiasaan, psikologi produktivitas, tidur, atau kesehatan kulit, isTrending = true)
3. Item 3: contentType = "video" (naskah ringkas & breakdown konten video edukatif berdurasi 4-9 menit, sertakan videoDuration misal "06:15")
4. Item 4: contentType = "education" (panduan langkah-demi-langkah edukatif yang langsung bisa dipraktikkan hari ini)

${topicInstruction}

Skema setiap objek JSON:
{
  "title": "Judul editorial menarik dan informatif (maks 110 karakter)",
  "excerpt": "Ringkasan padat 1-2 kalimat (maks 220 karakter)",
  "body": "Isi artikel 3-4 paragraf lengkap dalam Bahasa Indonesia yang rapi, dipisahkan baris kosong antar paragraf (minimal 600 karakter)",
  "keyTakeaways": ["Poin inti 1", "Poin inti 2", "Poin inti 3"],
  "contentType": "news" | "video" | "research" | "education",
  "topic": "lifestyle" | "trends" | "habit",
  "videoDuration": "06:15 (khusus video, null untuk lainnya)",
  "sourceName": "Nama desk/sumber kredibel (mis. Oerban Trend Pulse, Journal of Behavioral Science, dll)",
  "authorName": "Oerban Editorial Agent / Oerban Research Agent / Oerban Visual Agent / Oerban Education Agent",
  "readTimeMinutes": 3 sampai 6,
  "isTrending": true/false,
  "isBreakingNews": true/false,
  "tags": ["Tag1", "Tag2", "Tag3"],
  "relatedProductSlugs": ["opsional pilih maksimal 2 dari: heavyweight-boxy-tee-charcoal, cropped-utility-jacket-stone-grey, relaxed-cargo-pants-olive-drab, boxy-ripstop-workshirt-obsidian, daily-defense-mineral-sunscreen-spf-35, concentrated-barrier-repair-serum-30ml, oversized-poplin-crisp-shirt-chalk-white"]
}

Kembalikan HANYA JSON array valid berisi 4 objek tersebut.`;

  for (const model of AGENT_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.7,
          responseMimeType: 'application/json',
        },
      });
      const text = response.text || '';
      const parsed = safeParseJsonArray(text);
      if (parsed && parsed.length > 0) {
        const normalized = normalizeGeneratedAgentItems(parsed, editionDate, model);
        if (normalized.length >= 2) {
          return { items: normalized, modelUsed: model };
        }
      }
    } catch {
      // Try next fallback model
    }
  }

  return null;
}

async function persistEditionToSupabase(
  items: EditorialContent[],
  run: Omit<ContentAgentRun, 'id' | 'createdAt'>
): Promise<boolean> {
  if (!hasServiceRoleKey()) return false;
  const supabase = createSupabaseClientForContent(true);
  if (!supabase) return false;

  try {
    const dbRows = items.map((item) => ({
      id: item.id,
      slug: item.slug,
      title: item.title,
      excerpt: item.excerpt,
      body: item.body,
      key_takeaways: item.keyTakeaways,
      content_type: item.contentType,
      topic: item.topic,
      thumbnail_url: item.thumbnailUrl,
      thumbnail_alt: item.thumbnailAlt,
      video_url: item.videoUrl ?? null,
      video_duration: item.videoDuration ?? null,
      source_name: item.sourceName,
      source_url: item.sourceUrl ?? null,
      author_name: item.authorName,
      read_time_minutes: item.readTimeMinutes,
      is_trending: item.isTrending,
      is_breaking_news: item.isBreakingNews,
      view_count: item.viewCount,
      published_at: item.publishedAt,
      edition_date: item.editionDate,
      tags: item.tags,
      generated_by_agent: item.generatedByAgent,
      agent_model: item.agentModel ?? null,
      related_product_slugs: item.relatedProductSlugs ?? [],
      is_published: true,
    }));

    const { error: upsertErr } = await supabase
      .from('editorial_contents')
      .upsert(dbRows, { onConflict: 'slug' });

    if (upsertErr) return false;

    await supabase.from('content_agent_runs').insert({
      edition_date: run.editionDate,
      status: run.status,
      trigger_source: run.triggerSource,
      items_generated: run.itemsGenerated,
      model_used: run.modelUsed,
      summary: run.summary,
    });

    return true;
  } catch {
    return false;
  }
}

async function fetchEditorialFromSupabase(limit = 40): Promise<{
  items: EditorialContent[];
  latestRun: ContentAgentRun | null;
} | null> {
  const supabase = createSupabaseClientForContent(false);
  if (!supabase) return null;

  try {
    const [contentsRes, runRes] = await Promise.all([
      supabase
        .from('editorial_contents')
        .select('*')
        .eq('is_published', true)
        .order('published_at', { ascending: false })
        .limit(limit),
      supabase
        .from('content_agent_runs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (contentsRes.error) return null;

    const items = ((contentsRes.data || []) as DbEditorialRow[]).map(mapDbRowToEditorial);
    const latestRun =
      !runRes.error && runRes.data ? mapDbRunRow(runRes.data as DbAgentRunRow) : null;

    return { items, latestRun };
  } catch {
    return null;
  }
}

export async function runDailyContentAgent(options?: {
  editionDate?: string;
  force?: boolean;
  focusTopic?: ContentTopic;
  triggerSource?: ContentAgentRun['triggerSource'];
}): Promise<{ run: ContentAgentRun; items: EditorialContent[]; persistedToSupabase: boolean }> {
  ensureMemorySeeded();
  const editionDate = options?.editionDate || getWibDateString(0);
  const triggerSource = options?.triggerSource || 'auto_daily';
  const force = Boolean(options?.force);

  // Check if edition already exists when not forced
  if (!force) {
    const remote = await fetchEditorialFromSupabase(20);
    const existingRemoteToday = remote?.items.filter((i) => i.editionDate === editionDate) || [];
    if (existingRemoteToday.length >= 2) {
      for (const item of remote!.items) {
        memoryItems.set(item.slug, item);
      }
      const skippedRun: ContentAgentRun = {
        id: crypto.randomUUID(),
        editionDate,
        status: 'skipped',
        triggerSource,
        itemsGenerated: 0,
        modelUsed: existingRemoteToday[0].agentModel || 'existing',
        summary: `Edisi ${editionDate} sudah tersedia (${existingRemoteToday.length} konten).`,
        createdAt: new Date().toISOString(),
      };
      return { run: skippedRun, items: existingRemoteToday, persistedToSupabase: true };
    }

    const existingMemoryAgentToday = Array.from(memoryItems.values()).filter(
      (i) => i.editionDate === editionDate && i.id.startsWith('agent-')
    );
    if (existingMemoryAgentToday.length >= 2) {
      const skippedRun: ContentAgentRun = {
        id: crypto.randomUUID(),
        editionDate,
        status: 'skipped',
        triggerSource,
        itemsGenerated: 0,
        modelUsed: existingMemoryAgentToday[0].agentModel || 'existing',
        summary: `Edisi ${editionDate} sudah sinkron di cache aktif.`,
        createdAt: new Date().toISOString(),
      };
      return { run: skippedRun, items: existingMemoryAgentToday, persistedToSupabase: false };
    }
  }

  // Generate via Gemini Agent first, then fallback deterministically
  const geminiResult = await generateDailyEditionViaGemini(editionDate, options?.focusTopic);
  const items = geminiResult
    ? geminiResult.items
    : buildDeterministicDailyFallback(editionDate, options?.focusTopic);
  const status: ContentAgentRun['status'] = geminiResult ? 'success' : 'fallback';
  const modelUsed = geminiResult ? geminiResult.modelUsed : 'oerban-daily-curator-v1';
  const summary = geminiResult
    ? `Agent Gemini (${modelUsed}) menerbitkan ${items.length} konten edisi ${editionDate}.`
    : `Kurator otomatis menerbitkan ${items.length} konten edisi ${editionDate} (mode fallback lokal).`;

  for (const item of items) {
    memoryItems.set(item.slug, item);
  }

  const runRecord: ContentAgentRun = {
    id: crypto.randomUUID(),
    editionDate,
    status,
    triggerSource,
    itemsGenerated: items.length,
    modelUsed,
    summary,
    createdAt: new Date().toISOString(),
  };

  memoryRuns.unshift(runRecord);
  if (memoryRuns.length > 25) memoryRuns.pop();

  const persistedToSupabase = await persistEditionToSupabase(items, {
    editionDate,
    status,
    triggerSource,
    itemsGenerated: items.length,
    modelUsed,
    summary,
  });

  lastAutoCheckedEdition = editionDate;

  return { run: runRecord, items, persistedToSupabase };
}

export async function getContentFeed(options?: {
  contentType?: ContentType;
  topic?: ContentTopic;
  limit?: number;
  autoSyncDaily?: boolean;
}): Promise<ContentFeedResponse> {
  ensureMemorySeeded();
  const todayEdition = getWibDateString(0);
  const shouldAutoSync = options?.autoSyncDaily !== false;

  let remote = await fetchEditorialFromSupabase(50);
  const hasTodayInRemote = Boolean(
    remote && remote.items.some((item) => item.editionDate === todayEdition)
  );
  const hasTodayAgentInMemory = Array.from(memoryItems.values()).some(
    (item) => item.editionDate === todayEdition && item.id.startsWith('agent-')
  );

  // Lazy auto-daily sync: ensures fresh daily edition exists even without external cron ping
  if (shouldAutoSync && !hasTodayInRemote && !hasTodayAgentInMemory && lastAutoCheckedEdition !== todayEdition) {
    if (!inFlightDailySync) {
      inFlightDailySync = runDailyContentAgent({
        editionDate: todayEdition,
        triggerSource: 'auto_daily',
      })
        .then((res) => res.run)
        .finally(() => {
          inFlightDailySync = null;
        });
    }
    try {
      await inFlightDailySync;
      remote = await fetchEditorialFromSupabase(50);
    } catch {
      // Fall back gracefully to memory/seed
    }
  }

  let allItems: EditorialContent[];
  let source: ContentFeedResponse['source'];
  let latestRun: ContentAgentRun | null = memoryRuns[0] || null;

  if (remote && remote.items.length > 0) {
    // Merge remote with any seed items that don't collide on slug if remote only has today's batch
    const slugMap = new Map<string, EditorialContent>();
    for (const item of remote.items) {
      slugMap.set(item.slug, item);
    }
    if (slugMap.size < 6) {
      for (const seed of buildSeedEditorialContents()) {
        if (!slugMap.has(seed.slug)) slugMap.set(seed.slug, seed);
      }
    }
    allItems = Array.from(slugMap.values());
    source = 'supabase';
    if (remote.latestRun) latestRun = remote.latestRun;
  } else {
    allItems = Array.from(memoryItems.values());
    source = allItems.some((item) => item.id.startsWith('agent-')) ? 'agent_memory' : 'seed';
  }

  allItems.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

  let filtered = allItems;
  if (options?.contentType) {
    filtered = filtered.filter((item) => item.contentType === options.contentType);
  }
  if (options?.topic) {
    filtered = filtered.filter((item) => item.topic === options.topic);
  }
  if (options?.limit && options.limit > 0) {
    filtered = filtered.slice(0, options.limit);
  }

  const latestTimestamp = filtered[0]?.publishedAt || allItems[0]?.publishedAt || new Date().toISOString();

  return {
    items: filtered,
    editionDate: todayEdition,
    lastUpdatedAt: latestTimestamp,
    source,
    latestRun,
    agentAutoSyncedToday: allItems.some((item) => item.editionDate === todayEdition),
  };
}

export async function getRecentAgentRuns(limit = 10): Promise<ContentAgentRun[]> {
  const supabase = createSupabaseClientForContent(false);
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('content_agent_runs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (!error && data && data.length > 0) {
        return (data as DbAgentRunRow[]).map(mapDbRunRow);
      }
    } catch {
      // fallback to memory
    }
  }
  return memoryRuns.slice(0, limit);
}

export async function incrementContentViewBySlug(slug: string): Promise<number> {
  ensureMemorySeeded();
  const cleanSlug = slug.trim();
  if (!cleanSlug || cleanSlug.length > 140) return 0;

  const localItem = memoryItems.get(cleanSlug);
  if (localItem) {
    localItem.viewCount += 1;
  }

  const supabase = createSupabaseClientForContent(false);
  if (supabase) {
    try {
      const { data, error } = await supabase.rpc('increment_editorial_view', { p_slug: cleanSlug });
      if (!error && typeof data === 'number') {
        return data;
      }
    } catch {
      // ignore
    }
  }

  return localItem?.viewCount || 0;
}

export function verifyCronSecretHeader(req: IncomingMessage): boolean {
  const configuredSecret = resolveEnvValue(['CRON_SECRET']);
  if (!configuredSecret) {
    // Allow Vercel cron user-agent in environments where CRON_SECRET isn't configured yet,
    // or local development testing.
    const ua = String(req.headers['user-agent'] || '');
    return ua.includes('vercel-cron') || process.env.NODE_ENV !== 'production';
  }
  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  return authHeader === `Bearer ${configuredSecret}`;
}

export async function handleContentFeedHttpRequest(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const reqUrl = new URL(req.url || '/api/content-feed', 'http://localhost');
  const rawType = reqUrl.searchParams.get('type') as ContentType | null;
  const rawTopic = reqUrl.searchParams.get('topic') as ContentTopic | null;
  const rawLimit = Number(reqUrl.searchParams.get('limit') || '0');
  const includeRuns = reqUrl.searchParams.get('includeRuns') === '1';

  const contentType = rawType && VALID_CONTENT_TYPES.includes(rawType) ? rawType : undefined;
  const topic = rawTopic && VALID_TOPICS.includes(rawTopic) ? rawTopic : undefined;

  const feed = await getContentFeed({
    contentType,
    topic,
    limit: rawLimit > 0 ? Math.min(rawLimit, 60) : undefined,
  });

  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');

  if (includeRuns) {
    const runs = await getRecentAgentRuns(10);
    sendJson(res, 200, { ...feed, runs });
    return;
  }

  sendJson(res, 200, feed);
}

export async function handleCronDailyContentHttpRequest(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const isCronAuthorized = verifyCronSecretHeader(req);
  if (!isCronAuthorized) {
    const adminCheck = await verifyAdminApiRequest(req);
    if (adminCheck.ok === false) {
      sendJson(res, 401, { error: 'Unauthorized cron trigger.' });
      return;
    }
  }

  const reqUrl = new URL(req.url || '/api/cron-daily-content', 'http://localhost');
  const force = reqUrl.searchParams.get('force') === '1';
  const result = await runDailyContentAgent({
    force,
    triggerSource: isCronAuthorized ? 'vercel_cron' : 'manual_admin',
  });

  sendJson(res, 200, {
    ok: true,
    ...result,
  });
}

export async function handleManualAgentRunHttpRequest(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const adminCheck = await verifyAdminApiRequest(req);
  if (adminCheck.ok === false) {
    sendJson(res, adminCheck.status, { error: adminCheck.error });
    return;
  }

  const bodyResult = await readJsonBodyWithLimit<{
    force?: boolean;
    focusTopic?: ContentTopic;
  }>(req);

  const payload = bodyResult.ok ? bodyResult.data : {};
  const focusTopic =
    payload.focusTopic && VALID_TOPICS.includes(payload.focusTopic)
      ? payload.focusTopic
      : undefined;

  const result = await runDailyContentAgent({
    force: payload.force !== false,
    focusTopic,
    triggerSource: 'manual_admin',
  });

  sendJson(res, 200, {
    ok: true,
    ...result,
  });
}

export async function handleNodeContentAgentRequest(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<boolean> {
  const url = req.url || '';

  if (url.startsWith('/api/content-feed')) {
    await handleContentFeedHttpRequest(req, res);
    return true;
  }

  if (url.startsWith('/api/cron-daily-content')) {
    await handleCronDailyContentHttpRequest(req, res);
    return true;
  }

  if (url.startsWith('/api/content-agent-run')) {
    await handleManualAgentRunHttpRequest(req, res);
    return true;
  }

  if (url.startsWith('/api/content-view')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const bodyResult = await readJsonBodyWithLimit<{ slug?: string }>(req);
    const slug = bodyResult.ok && typeof bodyResult.data.slug === 'string' ? bodyResult.data.slug : '';
    const viewCount = await incrementContentViewBySlug(slug);
    sendJson(res, 200, { ok: true, viewCount });
    return true;
  }

  return false;
}
