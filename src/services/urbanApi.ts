import {
  URBAN_CONTENT_SOURCES,
  URBAN_SEED_CONTENTS,
  URBAN_TAG_DICTIONARY,
} from '../data/urbanCurationData';
import { getSupabaseAccessToken, supabase } from '../lib/supabase';
import {
  UrbanContentFormat,
  UrbanContentItem,
  UrbanContentSource,
  UrbanContentStatus,
  UrbanPillar,
  UrbanPipelineStatus,
  UrbanRedFlagSeverity,
  UrbanSourceType,
  UrbanTagEntry,
  UrbanTagGroup,
  UrbanVerdictBadge,
  UrbanVideoTimestamp,
  UserLifestyleProfile,
} from '../utils/urbanCuration';

const PROFILE_STORAGE_PREFIX = 'oerbanstore_lifestyle_profile_v1_';

export interface UrbanHubDataset {
  sources: UrbanContentSource[];
  tags: UrbanTagEntry[];
  contents: UrbanContentItem[];
  dataSource: 'supabase' | 'fallback';
}

export interface AdminRawIngestionRow {
  id: string;
  sourceId: string;
  sourceName: string;
  sourcePillar: UrbanPillar;
  sourceTier: 1 | 2;
  externalId: string;
  canonicalUrl: string;
  rawTitle: string;
  rawBodyOrTranscript: string;
  publishedAt: string | null;
  qualityScore: number;
  redFlagSeverity: UrbanRedFlagSeverity;
  redFlagMatches: string[];
  hasSensitiveMedicalTrigger: boolean;
  pipelineStatus: UrbanPipelineStatus;
  ingestedAt: string;
}

function mapSourceRow(row: Record<string, unknown>): UrbanContentSource {
  return {
    id: row.id ? String(row.id) : undefined,
    sourceKey: String(row.source_key || ''),
    name: String(row.name || ''),
    pillar: (row.pillar as UrbanPillar) || 'habits',
    sourceType: (row.source_type as UrbanSourceType) || 'rss_article',
    tier: Number(row.tier) === 1 ? 1 : 2,
    feedUrl: String(row.feed_url || ''),
    externalHandle: row.external_handle ? String(row.external_handle) : null,
    credentialNote: String(row.credential_note || ''),
    locale: row.locale === 'id' ? 'id' : 'global',
    isAutoIngest: Boolean(row.is_auto_ingest),
    isActive: row.is_active !== false,
    lastFetchedAt: row.last_fetched_at ? String(row.last_fetched_at) : null,
  };
}

function mapContentRow(
  row: Record<string, unknown>,
  sourceById: Map<string, UrbanContentSource>,
  tagsByContentId: Map<string, string[]>,
  linksByContentId: Map<string, Array<{ productId: string; matchReason: string; displayOrder: number }>>
): UrbanContentItem {
  const id = String(row.id || '');
  const src = sourceById.get(String(row.source_id || ''));
  const rawTldr = Array.isArray(row.tldr_points) ? row.tldr_points : [];
  const rawTs = Array.isArray(row.video_timestamps) ? row.video_timestamps : null;

  return {
    id,
    sourceKey: src?.sourceKey || 'verified_source',
    sourceName: src?.name || String(row.primary_source_label || 'Sumber Terverifikasi'),
    sourceTier: src?.tier || 1,
    slug: String(row.slug || ''),
    title: String(row.title || ''),
    pillar: (row.pillar as UrbanPillar) || 'habits',
    contentFormat: (row.content_format as UrbanContentFormat) || 'playbook',
    verdictBadge: (row.verdict_badge as UrbanVerdictBadge | null) ?? null,
    tldrPoints: rawTldr.map((p) => String(p)),
    bodyMarkdown: String(row.body_markdown || ''),
    videoEmbedUrl: row.video_embed_url ? String(row.video_embed_url) : null,
    videoTimestamps: rawTs
      ? rawTs.map((t) => ({
          time: String((t as UrbanVideoTimestamp).time || '00:00'),
          label: String((t as UrbanVideoTimestamp).label || ''),
        }))
      : null,
    actionToday: String(row.action_today || ''),
    primarySourceUrl: String(row.primary_source_url || ''),
    primarySourceLabel: String(row.primary_source_label || ''),
    qualityScore: Number(row.quality_score) || 80,
    readTimeMinutes: Number(row.read_time_minutes) || 3,
    status: (row.status as UrbanContentStatus) || 'PUBLISHED',
    publishedAt: String(row.published_at || row.created_at || new Date().toISOString()),
    tagSlugs: tagsByContentId.get(id) || [],
    storeLinks: (linksByContentId.get(id) || []).sort((a, b) => a.displayOrder - b.displayOrder),
  };
}

export async function fetchUrbanHubData(): Promise<UrbanHubDataset> {
  if (!supabase) {
    return {
      sources: URBAN_CONTENT_SOURCES,
      tags: URBAN_TAG_DICTIONARY,
      contents: URBAN_SEED_CONTENTS,
      dataSource: 'fallback',
    };
  }

  try {
    const [srcRes, tagRes, contentRes, contentTagsRes, linksRes] = await Promise.all([
      supabase
        .from('content_sources')
        .select('*')
        .eq('is_active', true)
        .order('tier', { ascending: true })
        .order('name', { ascending: true }),
      supabase.from('tag_dictionary').select('*').order('pillar').order('tag_group'),
      supabase
        .from('contents')
        .select('*')
        .eq('status', 'PUBLISHED')
        .order('published_at', { ascending: false })
        .limit(100),
      supabase.from('content_tags').select('content_id, tag_slug'),
      supabase
        .from('store_product_content_links')
        .select('content_id, store_product_id, match_reason, display_order')
        .eq('is_active', true),
    ]);

    if (
      srcRes.error ||
      tagRes.error ||
      contentRes.error ||
      !Array.isArray(contentRes.data) ||
      contentRes.data.length === 0
    ) {
      return {
        sources: URBAN_CONTENT_SOURCES,
        tags: URBAN_TAG_DICTIONARY,
        contents: URBAN_SEED_CONTENTS,
        dataSource: 'fallback',
      };
    }

    const sources = (srcRes.data || []).map((r) => mapSourceRow(r as Record<string, unknown>));
    const sourceById = new Map<string, UrbanContentSource>();
    sources.forEach((s) => {
      if (s.id) sourceById.set(s.id, s);
    });

    const tags: UrbanTagEntry[] = (tagRes.data || []).map((r) => ({
      slug: String(r.slug),
      pillar: r.pillar as UrbanPillar | 'general',
      tagGroup: r.tag_group as UrbanTagGroup,
      labelId: String(r.label_id),
    }));

    const tagsByContentId = new Map<string, string[]>();
    (contentTagsRes.data || []).forEach((ct) => {
      const cid = String(ct.content_id);
      const list = tagsByContentId.get(cid) || [];
      list.push(String(ct.tag_slug));
      tagsByContentId.set(cid, list);
    });

    const linksByContentId = new Map<
      string,
      Array<{ productId: string; matchReason: string; displayOrder: number }>
    >();
    (linksRes.data || []).forEach((lnk) => {
      const cid = String(lnk.content_id);
      const list = linksByContentId.get(cid) || [];
      list.push({
        productId: String(lnk.store_product_id),
        matchReason: String(lnk.match_reason || ''),
        displayOrder: Number(lnk.display_order) || 1,
      });
      linksByContentId.set(cid, list);
    });

    const contents = contentRes.data.map((r) =>
      mapContentRow(r as Record<string, unknown>, sourceById, tagsByContentId, linksByContentId)
    );

    return {
      sources: sources.length > 0 ? sources : URBAN_CONTENT_SOURCES,
      tags: tags.length > 0 ? tags : URBAN_TAG_DICTIONARY,
      contents,
      dataSource: 'supabase',
    };
  } catch {
    return {
      sources: URBAN_CONTENT_SOURCES,
      tags: URBAN_TAG_DICTIONARY,
      contents: URBAN_SEED_CONTENTS,
      dataSource: 'fallback',
    };
  }
}

export function loadLocalLifestyleProfile(userId?: string): UserLifestyleProfile | null {
  try {
    const raw = window.localStorage.getItem(`${PROFILE_STORAGE_PREFIX}${userId || 'guest'}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserLifestyleProfile>;
    return {
      userId,
      skinType: parsed.skinType || '',
      skinConcerns: Array.isArray(parsed.skinConcerns) ? parsed.skinConcerns : [],
      workoutEnv: parsed.workoutEnv || '',
      dietGoal: parsed.dietGoal || '',
      colorUndertone: parsed.colorUndertone || '',
      dailyTimeBudgetMin:
        typeof parsed.dailyTimeBudgetMin === 'number' ? parsed.dailyTimeBudgetMin : 20,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export async function fetchUserLifestyleProfile(
  userId?: string
): Promise<UserLifestyleProfile | null> {
  const local = loadLocalLifestyleProfile(userId);
  if (!userId || !supabase) return local;

  try {
    const { data, error } = await supabase
      .from('user_lifestyle_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return local;

    const remote: UserLifestyleProfile = {
      userId,
      skinType: (data.skin_type as UserLifestyleProfile['skinType']) || '',
      skinConcerns: Array.isArray(data.skin_concerns) ? data.skin_concerns.map(String) : [],
      workoutEnv: (data.workout_env as UserLifestyleProfile['workoutEnv']) || '',
      dietGoal: (data.diet_goal as UserLifestyleProfile['dietGoal']) || '',
      colorUndertone: (data.color_undertone as UserLifestyleProfile['colorUndertone']) || '',
      dailyTimeBudgetMin:
        typeof data.daily_time_budget_min === 'number' ? data.daily_time_budget_min : 20,
      updatedAt: data.updated_at ? String(data.updated_at) : undefined,
    };
    window.localStorage.setItem(`${PROFILE_STORAGE_PREFIX}${userId}`, JSON.stringify(remote));
    return remote;
  } catch {
    return local;
  }
}

export async function saveUserLifestyleProfile(
  userId: string | undefined,
  profile: UserLifestyleProfile
): Promise<UserLifestyleProfile> {
  const next: UserLifestyleProfile = {
    ...profile,
    userId,
    updatedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(`${PROFILE_STORAGE_PREFIX}${userId || 'guest'}`, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }

  if (userId && supabase) {
    const { error } = await supabase.from('user_lifestyle_profiles').upsert({
      user_id: userId,
      skin_type: next.skinType || null,
      skin_concerns: next.skinConcerns || [],
      workout_env: next.workoutEnv || null,
      diet_goal: next.dietGoal || null,
      color_undertone: next.colorUndertone || null,
      daily_time_budget_min: next.dailyTimeBudgetMin ?? 20,
      updated_at: next.updatedAt,
    });
    if (error && !/42P01|does not exist|schema cache/i.test(error.message || '')) {
      throw new Error(error.message);
    }
  }

  return next;
}

// ============================================================================
// ADMIN CURATION CONSOLE APIs
// ============================================================================

export async function fetchAdminCurationData(): Promise<{
  sources: UrbanContentSource[];
  rawQueue: AdminRawIngestionRow[];
  contents: UrbanContentItem[];
  dbReady: boolean;
}> {
  if (!supabase) {
    return {
      sources: URBAN_CONTENT_SOURCES,
      rawQueue: [],
      contents: URBAN_SEED_CONTENTS,
      dbReady: false,
    };
  }

  const [srcRes, rawRes, contentRes, ctRes, linksRes] = await Promise.all([
    supabase
      .from('content_sources')
      .select('*')
      .order('pillar')
      .order('tier', { ascending: true })
      .order('name'),
    supabase
      .from('raw_ingestion_items')
      .select('*')
      .order('ingested_at', { ascending: false })
      .limit(80),
    supabase.from('contents').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('content_tags').select('content_id, tag_slug'),
    supabase
      .from('store_product_content_links')
      .select('content_id, store_product_id, match_reason, display_order, is_active'),
  ]);

  if (srcRes.error) {
    return {
      sources: URBAN_CONTENT_SOURCES,
      rawQueue: [],
      contents: URBAN_SEED_CONTENTS,
      dbReady: false,
    };
  }

  const sources = (srcRes.data || []).map((r) => mapSourceRow(r as Record<string, unknown>));
  const sourceById = new Map<string, UrbanContentSource>();
  sources.forEach((s) => {
    if (s.id) sourceById.set(s.id, s);
  });

  const rawQueue: AdminRawIngestionRow[] = (rawRes.data || []).map((r) => {
    const src = sourceById.get(String(r.source_id || ''));
    return {
      id: String(r.id),
      sourceId: String(r.source_id),
      sourceName: src?.name || 'Unknown Source',
      sourcePillar: src?.pillar || 'habits',
      sourceTier: src?.tier || 2,
      externalId: String(r.external_id || ''),
      canonicalUrl: String(r.canonical_url || ''),
      rawTitle: String(r.raw_title || ''),
      rawBodyOrTranscript: String(r.raw_body_or_transcript || ''),
      publishedAt: r.published_at ? String(r.published_at) : null,
      qualityScore: Number(r.quality_score) || 0,
      redFlagSeverity: (r.red_flag_severity as UrbanRedFlagSeverity) || 'NONE',
      redFlagMatches: Array.isArray(r.red_flag_matches) ? r.red_flag_matches.map(String) : [],
      hasSensitiveMedicalTrigger: Boolean(r.has_sensitive_medical_trigger),
      pipelineStatus: (r.pipeline_status as UrbanPipelineStatus) || 'PENDING',
      ingestedAt: String(r.ingested_at || ''),
    };
  });

  const tagsByContentId = new Map<string, string[]>();
  (ctRes.data || []).forEach((ct) => {
    const cid = String(ct.content_id);
    const list = tagsByContentId.get(cid) || [];
    list.push(String(ct.tag_slug));
    tagsByContentId.set(cid, list);
  });

  const linksByContentId = new Map<
    string,
    Array<{ productId: string; matchReason: string; displayOrder: number }>
  >();
  (linksRes.data || []).forEach((lnk) => {
    if (lnk.is_active === false) return;
    const cid = String(lnk.content_id);
    const list = linksByContentId.get(cid) || [];
    list.push({
      productId: String(lnk.store_product_id),
      matchReason: String(lnk.match_reason || ''),
      displayOrder: Number(lnk.display_order) || 1,
    });
    linksByContentId.set(cid, list);
  });

  const contents = (contentRes.data || []).map((r) =>
    mapContentRow(r as Record<string, unknown>, sourceById, tagsByContentId, linksByContentId)
  );

  return { sources, rawQueue, contents, dbReady: true };
}

export async function updateRawItemStatusAdmin(
  rawItemId: string,
  pipelineStatus: UrbanPipelineStatus
): Promise<void> {
  if (!supabase) throw new Error('Supabase belum aktif.');
  const { error } = await supabase
    .from('raw_ingestion_items')
    .update({ pipeline_status: pipelineStatus })
    .eq('id', rawItemId);
  if (error) throw new Error(error.message);
}

export async function toggleContentSourceAdmin(
  sourceId: string,
  patch: { isActive?: boolean; isAutoIngest?: boolean }
): Promise<void> {
  if (!supabase) throw new Error('Supabase belum aktif.');
  const payload: Record<string, boolean> = {};
  if (typeof patch.isActive === 'boolean') payload.is_active = patch.isActive;
  if (typeof patch.isAutoIngest === 'boolean') payload.is_auto_ingest = patch.isAutoIngest;
  const { error } = await supabase.from('content_sources').update(payload).eq('id', sourceId);
  if (error) throw new Error(error.message);
}

export async function updateContentStatusAdmin(
  contentId: string,
  status: UrbanContentStatus
): Promise<void> {
  if (!supabase) throw new Error('Supabase belum aktif.');
  const payload: Record<string, unknown> = { status };
  if (status === 'PUBLISHED') payload.published_at = new Date().toISOString();
  const { error } = await supabase.from('contents').update(payload).eq('id', contentId);
  if (error) throw new Error(error.message);
}

export async function upsertStoreContentLinkAdmin(params: {
  contentId: string;
  productId: string;
  matchReason: string;
}): Promise<void> {
  if (!supabase) throw new Error('Supabase belum aktif.');
  const { error } = await supabase.from('store_product_content_links').upsert(
    {
      content_id: params.contentId,
      store_product_id: params.productId,
      match_reason: params.matchReason.trim() || 'Produk pendukung terkurasi OerbanStore.',
      is_active: true,
    },
    { onConflict: 'content_id,store_product_id' }
  );
  if (error) throw new Error(error.message);
}

export async function removeStoreContentLinkAdmin(
  contentId: string,
  productId: string
): Promise<void> {
  if (!supabase) throw new Error('Supabase belum aktif.');
  const { error } = await supabase
    .from('store_product_content_links')
    .delete()
    .eq('content_id', contentId)
    .eq('store_product_id', productId);
  if (error) throw new Error(error.message);
}

export async function triggerUrbanIngestApi(pillar?: UrbanPillar): Promise<{
  fetchedSources: number;
  insertedNew: number;
  skippedDuplicate: number;
  rejectedCount: number;
  reviewCount: number;
  readyCount: number;
  errors?: string[];
}> {
  const token = await getSupabaseAccessToken();
  if (!token) throw new Error('Sesi admin tidak ditemukan.');
  const res = await fetch('/api/ops?action=urban-ingest', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ pillar }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(data.error || 'Gagal menjalankan pipeline ingest.'));
  }
  return {
    fetchedSources: Number(data.fetchedSources) || 0,
    insertedNew: Number(data.insertedNew) || 0,
    skippedDuplicate: Number(data.skippedDuplicate) || 0,
    rejectedCount: Number(data.rejectedCount) || 0,
    reviewCount: Number(data.reviewCount) || 0,
    readyCount: Number(data.readyCount) || 0,
    errors: Array.isArray(data.errors) ? data.errors.map(String) : undefined,
  };
}

export async function triggerUrbanSynthesizeApi(rawItemId: string): Promise<{
  ok: boolean;
  status?: string;
  contentSlug?: string;
  message?: string;
}> {
  const token = await getSupabaseAccessToken();
  if (!token) throw new Error('Sesi admin tidak ditemukan.');
  const res = await fetch('/api/ops?action=urban-synthesize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ rawItemId }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(data.error || 'Gagal menjalankan sintesis editorial AI.'));
  }
  return {
    ok: Boolean(data.ok),
    status: data.status ? String(data.status) : undefined,
    contentSlug: data.contentSlug ? String(data.contentSlug) : undefined,
    message: data.message ? String(data.message) : undefined,
  };
}
