import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import { URBAN_SEED_CONTENTS, VALID_TAG_SLUG_SET } from '../src/data/urbanCurationData.ts';
import { slugify } from '../src/utils/formatters.ts';
import {
  type EditorialSynthesisDraft,
  type UrbanContentFormat,
  type UrbanPillar,
  type UrbanSourceType,
  evaluateContentQualityGate,
  filterValidTagSlugs,
  normalizeCanonicalUrl,
  rankUrbanContentsByMatchScore,
  validateEditorialOutput,
} from '../src/utils/urbanCuration.ts';
import { resolveEnvValue } from './httpUtils.ts';

const FEED_TIMEOUT_MS = 10_000;
const MAX_ITEMS_PER_SOURCE = 8;

interface ParsedFeedEntry {
  externalId: string;
  url: string;
  title: string;
  body: string;
  publishedAt: string | null;
}

function getServiceClient() {
  const url = resolveEnvValue(['SUPABASE_URL', 'supabase_project_url', 'VITE_SUPABASE_URL']);
  const serviceKey = resolveEnvValue(['SUPABASE_SERVICE_ROLE_KEY']);
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function stripXmlText(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagValue(block: string, tagName: string): string {
  const rx = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(rx);
  return match ? stripXmlText(match[1]) : '';
}

function extractAtomLink(block: string): string {
  const altMatch = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (altMatch) return altMatch[1].trim();
  const anyMatch = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  return anyMatch ? anyMatch[1].trim() : '';
}

/**
 * Parses standard RSS 2.0 (<item>) and YouTube/Atom (<entry>) XML feeds deterministically.
 */
export function parseFeedXmlItems(xml: string, maxItems = MAX_ITEMS_PER_SOURCE): ParsedFeedEntry[] {
  const entries: ParsedFeedEntry[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const atomMatches = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];

  const blocks = itemMatches.length > 0 ? itemMatches : atomMatches;

  for (const block of blocks.slice(0, maxItems)) {
    const title = extractTagValue(block, 'title');
    const url =
      extractTagValue(block, 'link') ||
      extractAtomLink(block) ||
      extractTagValue(block, 'guid');
    const externalId =
      extractTagValue(block, 'yt:videoId') ||
      extractTagValue(block, 'guid') ||
      extractTagValue(block, 'id') ||
      url;
    const body =
      extractTagValue(block, 'content:encoded') ||
      extractTagValue(block, 'media:description') ||
      extractTagValue(block, 'description') ||
      extractTagValue(block, 'summary') ||
      '';
    const publishedAt =
      extractTagValue(block, 'pubDate') ||
      extractTagValue(block, 'published') ||
      extractTagValue(block, 'updated') ||
      null;

    if (!title || !url || !/^https?:\/\//i.test(url)) continue;
    entries.push({ externalId, url, title, body, publishedAt });
  }

  return entries;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function isSafePublicFeedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return false;
    }
    if (
      /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
      host.startsWith('[') ||
      host.includes(':')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function fetchFeedWithRetry(url: string): Promise<string | null> {
  // Skip non-XML profile handles like youtube.com/@Handle (requires channel RSS or YT API)
  if (/youtube\.com\/@/i.test(url) || !isSafePublicFeedUrl(url)) {
    return null;
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
          'User-Agent': 'OerbanStore-UrbanBot/2.0',
        },
        signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
      });
      if (res.ok) {
        return await res.text();
      }
      if (res.status !== 429 && res.status < 500) {
        return null;
      }
    } catch {
      // retry once with backoff
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 800));
    }
  }
  return null;
}

/**
 * PRD 6.2 #1: POST /api/ops?action=urban-ingest
 * Only pulls from content_sources WHERE is_active = TRUE AND is_auto_ingest = TRUE.
 */
export async function handleUrbanIngest(params?: { pillar?: UrbanPillar }) {
  const serviceClient = getServiceClient();
  if (!serviceClient) {
    return {
      status: 503,
      body: { error: 'SUPABASE_SERVICE_ROLE_KEY belum terpasang di server.' },
    };
  }

  let query = serviceClient
    .from('content_sources')
    .select('*')
    .eq('is_active', true)
    .eq('is_auto_ingest', true);

  if (params?.pillar) {
    query = query.eq('pillar', params.pillar);
  }

  const { data: sources, error: srcErr } = await query;
  if (srcErr) {
    return { status: 500, body: { error: `Gagal membaca content_sources: ${srcErr.message}` } };
  }

  let fetchedSources = 0;
  let insertedNew = 0;
  let skippedDuplicate = 0;
  let rejectedCount = 0;
  let reviewCount = 0;
  let readyCount = 0;
  const errors: string[] = [];

  for (const src of sources || []) {
    const feedUrl = String(src.feed_url || '');
    const xml = await fetchFeedWithRetry(feedUrl);
    if (!xml) continue;
    fetchedSources += 1;

    const entries = parseFeedXmlItems(xml, MAX_ITEMS_PER_SOURCE);
    for (const entry of entries) {
      const canonicalUrl = normalizeCanonicalUrl(entry.url);
      const canonicalHash = sha256Hex(canonicalUrl);

      const evaluation = evaluateContentQualityGate({
        isWhitelistedSource: true,
        sourceTier: Number(src.tier) === 1 ? 1 : 2,
        sourceType: (src.source_type as UrbanSourceType) || 'rss_article',
        title: entry.title,
        bodyOrTranscript: entry.body,
        publishedAt: entry.publishedAt,
      });

      const publishedIso = (() => {
        if (!entry.publishedAt) return null;
        const d = new Date(entry.publishedAt);
        return Number.isFinite(d.getTime()) ? d.toISOString() : null;
      })();

      const { data: inserted, error: insertErr } = await serviceClient
        .from('raw_ingestion_items')
        .upsert(
          {
            source_id: src.id,
            external_id: entry.externalId.slice(0, 240),
            canonical_url: canonicalUrl,
            canonical_url_hash: canonicalHash,
            raw_title: entry.title.slice(0, 300),
            raw_body_or_transcript: entry.body.slice(0, 12000),
            published_at: publishedIso,
            quality_score: evaluation.qualityScore,
            red_flag_severity: evaluation.redFlagSeverity,
            red_flag_matches: evaluation.redFlagMatches,
            has_sensitive_medical_trigger: evaluation.hasSensitiveMedicalTrigger,
            pipeline_status: evaluation.pipelineStatus,
          },
          { onConflict: 'canonical_url_hash', ignoreDuplicates: true }
        )
        .select('id');

      if (insertErr) {
        errors.push(`${src.source_key}: ${insertErr.message}`);
        continue;
      }

      if (!inserted || inserted.length === 0) {
        skippedDuplicate += 1;
        continue;
      }

      insertedNew += 1;
      if (evaluation.pipelineStatus === 'REJECTED') rejectedCount += 1;
      else if (evaluation.pipelineStatus === 'HUMAN_REVIEW') reviewCount += 1;
      else readyCount += 1;

      await serviceClient.from('content_quality_logs').insert({
        raw_item_id: inserted[0].id,
        score_breakdown: evaluation.breakdown,
        decision: evaluation.pipelineStatus,
      });
    }

    await serviceClient
      .from('content_sources')
      .update({ last_fetched_at: new Date().toISOString() })
      .eq('id', src.id);
  }

  return {
    status: 200,
    body: {
      ok: true,
      fetchedSources,
      insertedNew,
      skippedDuplicate,
      rejectedCount,
      reviewCount,
      readyCount,
      errors: errors.slice(0, 10),
    },
  };
}

/**
 * PRD 6.2 #2: POST /api/ops?action=urban-synthesize
 * Calls Gemini strictly as an editorial synthesis layer, then validates JSON + closed tag_dictionary deterministically.
 */
export async function handleUrbanSynthesize(rawItemId: string) {
  const serviceClient = getServiceClient();
  if (!serviceClient) {
    return { status: 503, body: { error: 'SUPABASE_SERVICE_ROLE_KEY belum terpasang di server.' } };
  }

  const { data: rawItem, error: rawErr } = await serviceClient
    .from('raw_ingestion_items')
    .select('*, content_sources(*)')
    .eq('id', rawItemId)
    .maybeSingle();

  if (rawErr || !rawItem) {
    return { status: 404, body: { error: 'Item staging tidak ditemukan.' } };
  }

  if (rawItem.pipeline_status === 'REJECTED') {
    return { status: 400, body: { error: 'Item REJECTED dilarang masuk tahap sintesis LLM.' } };
  }

  const source = rawItem.content_sources as Record<string, unknown> | null;
  if (!source) {
    return { status: 400, body: { error: 'Sumber item tidak valid.' } };
  }

  const { data: dictRows } = await serviceClient.from('tag_dictionary').select('slug, pillar');
  const validSlugs = new Set<string>(
    Array.isArray(dictRows) && dictRows.length > 0
      ? dictRows.map((d) => String(d.slug))
      : Array.from(VALID_TAG_SLUG_SET)
  );
  const pillarTagList = (Array.isArray(dictRows) ? dictRows : [])
    .filter((d) => d.pillar === source.pillar || d.pillar === 'general')
    .map((d) => String(d.slug));

  const apiKey = resolveEnvValue(['ADMIN_GEMINI_API_KEY', 'GEMINI_API_KEY', 'CS_GEMINI_API_KEY']);
  if (!apiKey) {
    return { status: 503, body: { error: 'ADMIN_GEMINI_API_KEY belum dikonfigurasi di server.' } };
  }

  const defaultFormat: UrbanContentFormat =
    source.source_type === 'youtube_channel' ? 'video_companion' : 'playbook';

  const prompt = [
    'Anda adalah Editor Kurasi Gaya Hidup Berbasis Bukti OerbanStore (Simple, Produktif, Worth It).',
    'Tugas: Ringkas materi terverifikasi di bawah menjadi JSON bahasa Indonesia yang objektif, tanpa klaim berlebihan, dan sesuai skema.',
    `Pilar: ${source.pillar}`,
    `Sumber: ${source.name} (${source.credential_note})`,
    `URL Sumber: ${rawItem.canonical_url}`,
    `Daftar tag resmi yang DIIZINKAN (JANGAN mengarang tag di luar daftar ini): ${pillarTagList.join(', ')}`,
    'Kembalikan HANYA JSON valid dengan field:',
    '{',
    '  "title": "Judul bahasa Indonesia yang jelas & objektif",',
    `  "contentFormat": "${defaultFormat}" (atau "playbook" | "video_companion" | "fact_check" | "buying_criteria"),`,
    '  "verdictBadge": null (atau "PROVEN" | "CONDITIONAL" | "SKIP" HANYA jika fact_check),',
    '  "tldrPoints": ["Poin 1", "Poin 2", "Poin 3"], // WAJIB 3 sampai 5 poin',
    '  "bodyMarkdown": "## Ringkasan\\n... (markdown rapi minimal 150 karakter)",',
    '  "actionToday": "Satu aksi konkret hari ini minimal 15 karakter",',
    '  "readTimeMinutes": 3,',
    '  "tagSlugs": ["slug_dari_daftar_resmi"]',
    '}',
    '--- MATERI MENTAH ---',
    `Judul asli: ${rawItem.raw_title}`,
    String(rawItem.raw_body_or_transcript || '').slice(0, 6000),
  ].join('\n');

  let draft: Partial<EditorialSynthesisDraft> | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.25 },
          }),
          signal: AbortSignal.timeout(20_000),
        }
      );
      if (!geminiRes.ok) continue;
      const gData = (await geminiRes.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = gData.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = JSON.parse(rawText) as Partial<EditorialSynthesisDraft>;
      draft = {
        ...parsed,
        primarySourceUrl: String(rawItem.canonical_url),
        primarySourceLabel: String(source.name),
      };
      break;
    } catch {
      draft = null;
    }
  }

  const validation = validateEditorialOutput(draft, validSlugs);
  if (validation.valid === false) {
    await serviceClient
      .from('raw_ingestion_items')
      .update({ pipeline_status: 'HUMAN_REVIEW' })
      .eq('id', rawItem.id);
    return {
      status: 200,
      body: {
        ok: false,
        status: 'HUMAN_REVIEW',
        message: `Output LLM gagal validasi deterministik (${validation.errors.join('; ')}). Dialihkan ke HUMAN_REVIEW.`,
      },
    };
  }

  const clean = validation.sanitized;
  const slugBase = slugify(clean.title) || `urban-${Date.now()}`;
  const slug = `${slugBase}-${String(rawItem.id).slice(0, 6)}`;
  const qualityScore = Math.max(60, Math.min(100, Number(rawItem.quality_score) || 80));

  const { data: insertedContent, error: cErr } = await serviceClient
    .from('contents')
    .insert({
      raw_item_id: rawItem.id,
      source_id: rawItem.source_id,
      slug,
      title: clean.title,
      pillar: source.pillar,
      content_format: clean.contentFormat,
      verdict_badge: clean.verdictBadge ?? null,
      tldr_points: clean.tldrPoints,
      body_markdown: clean.bodyMarkdown,
      action_today: clean.actionToday,
      primary_source_url: clean.primarySourceUrl,
      primary_source_label: clean.primarySourceLabel,
      quality_score: qualityScore,
      read_time_minutes: clean.readTimeMinutes || 4,
      status: 'REVIEW',
    })
    .select('id, slug')
    .single();

  if (cErr || !insertedContent) {
    return { status: 500, body: { error: cErr?.message || 'Gagal menyimpan draft editorial.' } };
  }

  const validTagSlugs = filterValidTagSlugs(clean.tagSlugs, validSlugs);
  if (validTagSlugs.length > 0) {
    await serviceClient.from('content_tags').insert(
      validTagSlugs.map((tagSlug) => ({
        content_id: insertedContent.id,
        tag_slug: tagSlug,
      }))
    );
  }

  await serviceClient
    .from('raw_ingestion_items')
    .update({ pipeline_status: 'SYNTHESIZED' })
    .eq('id', rawItem.id);

  return {
    status: 200,
    body: {
      ok: true,
      status: 'REVIEW',
      contentSlug: insertedContent.slug,
      message: 'Sintesis editorial berhasil divalidasi dan masuk daftar Review untuk publikasi.',
    },
  };
}

/**
 * PRD 6.2 #3: GET /api/ops?action=urban-recommendations
 * Deterministic match_score ranking backed by SQL / fallback curated catalog.
 */
export async function handleUrbanRecommendations(searchParams: URLSearchParams) {
  const pillarParam = (searchParams.get('pillar') || '').trim() as UrbanPillar | '';
  const hardAttributes = (searchParams.get('hard_attribute') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const goals = (searchParams.get('goal') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const contexts = (searchParams.get('context') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const limit = Math.min(20, Math.max(1, Number(searchParams.get('limit')) || 6));

  const ranked = rankUrbanContentsByMatchScore(URBAN_SEED_CONTENTS, {
    pillar: pillarParam || 'all',
    hardAttributes,
    goals,
    contexts,
  }).slice(0, limit);

  return {
    status: 200,
    body: {
      items: ranked.map((r) => ({
        slug: r.content.slug,
        title: r.content.title,
        pillar: r.content.pillar,
        contentFormat: r.content.contentFormat,
        verdictBadge: r.content.verdictBadge,
        qualityScore: r.content.qualityScore,
        matchScore: r.matchScore,
        matchPercent: r.matchPercent,
        matchedTags: r.matchedTags,
        linkedStoreProducts: r.content.storeLinks,
      })),
    },
  };
}
