export type UrbanPillar = 'fitness' | 'nutrition' | 'skincare' | 'style' | 'habits';
export type UrbanSourceType = 'rss_article' | 'podcast_rss' | 'youtube_channel' | 'evergreen_ref';
export type UrbanTagGroup = 'hard_attribute' | 'goal' | 'context' | 'ingredient_or_method';
export type UrbanContentFormat = 'playbook' | 'video_companion' | 'fact_check' | 'buying_criteria';
export type UrbanVerdictBadge = 'PROVEN' | 'CONDITIONAL' | 'SKIP';
export type UrbanContentStatus = 'DRAFT' | 'REVIEW' | 'PUBLISHED' | 'ARCHIVED';
export type UrbanPipelineStatus =
  | 'PENDING'
  | 'READY_FOR_SYNTHESIS'
  | 'HUMAN_REVIEW'
  | 'SYNTHESIZED'
  | 'REJECTED';
export type UrbanRedFlagSeverity = 'NONE' | 'SOFT' | 'HARD';

export interface UrbanContentSource {
  id?: string;
  sourceKey: string;
  name: string;
  pillar: UrbanPillar;
  sourceType: UrbanSourceType;
  tier: 1 | 2;
  feedUrl: string;
  externalHandle: string | null;
  credentialNote: string;
  locale: 'id' | 'global';
  isAutoIngest: boolean;
  isActive: boolean;
  lastFetchedAt?: string | null;
}

export interface UrbanTagEntry {
  slug: string;
  pillar: UrbanPillar | 'general';
  tagGroup: UrbanTagGroup;
  labelId: string;
}

export interface UrbanVideoTimestamp {
  time: string;
  label: string;
}

export interface UrbanStoreLink {
  productId: string;
  matchReason: string;
  displayOrder: number;
}

export interface UrbanContentItem {
  id: string;
  sourceKey: string;
  sourceName: string;
  sourceTier: 1 | 2;
  slug: string;
  title: string;
  pillar: UrbanPillar;
  contentFormat: UrbanContentFormat;
  verdictBadge: UrbanVerdictBadge | null;
  tldrPoints: string[];
  bodyMarkdown: string;
  videoEmbedUrl?: string | null;
  videoTimestamps?: UrbanVideoTimestamp[] | null;
  actionToday: string;
  primarySourceUrl: string;
  primarySourceLabel: string;
  qualityScore: number;
  readTimeMinutes: number;
  status: UrbanContentStatus;
  publishedAt: string;
  tagSlugs: string[];
  storeLinks: UrbanStoreLink[];
}

export interface UserLifestyleProfile {
  userId?: string;
  skinType?: 'oily_skin' | 'dry_skin' | 'combination_skin' | 'sensitive_skin' | 'normal_skin' | '';
  skinConcerns: string[];
  workoutEnv?: 'home_workout' | 'gym_workout' | '';
  dietGoal?: 'calorie_deficit' | 'maintenance' | 'lean_bulk' | '';
  colorUndertone?: 'warm_undertone' | 'cool_undertone' | 'neutral_undertone' | '';
  dailyTimeBudgetMin?: number;
  updatedAt?: string;
}

export const URBAN_PILLAR_META: Record<
  UrbanPillar,
  { label: string; shortDesc: string; accentClass: string }
> = {
  fitness: {
    label: 'Fitness',
    shortDesc: 'Latihan berbasis riset, progressive overload, & pemulihan otot.',
    accentClass: 'bg-primary text-volt-accent',
  },
  nutrition: {
    label: 'Nutrition',
    shortDesc: 'Nutrisi rasional, defisit kalori sehat, & menu lokal halal praktis.',
    accentClass: 'bg-emerald-primary text-white',
  },
  skincare: {
    label: 'Skincare',
    shortDesc: 'Sains bahan aktif, rutinitas minimalis 3 langkah, & iklim tropis.',
    accentClass: 'bg-primary text-white',
  },
  style: {
    label: 'Style',
    shortDesc: 'Proporsi tubuh, analisis warna, & capsule wardrobe yang worth it.',
    accentClass: 'bg-primary text-volt-accent',
  },
  habits: {
    label: 'Habits',
    shortDesc: 'Protokol tidur, fokus mendalam, & habit stacking tanpa biaya.',
    accentClass: 'bg-on-surface text-white',
  },
};

export const URBAN_FORMAT_META: Record<
  UrbanContentFormat,
  { label: string; shortLabel: string; description: string }
> = {
  playbook: {
    label: 'Playbook',
    shortLabel: 'Playbook',
    description: 'Panduan evergreen 3–5 menit dengan langkah eksekusi & aksi hari ini.',
  },
  video_companion: {
    label: 'Video Companion',
    shortLabel: 'Video',
    description: 'Embed video sumber terverifikasi + ringkasan 60 detik & timestamp penting.',
  },
  fact_check: {
    label: 'Fact Check',
    shortLabel: 'Fact Check',
    description: 'Format Worth It vs Skip dengan putusan tegas berbasis bukti.',
  },
  buying_criteria: {
    label: 'Buying Criteria',
    shortLabel: 'Kriteria Beli',
    description: 'Panduan objektif spesifikasi/bahan sebelum membeli produk pendukung.',
  },
};

// ============================================================================
// ALGORITHM 1: Content Quality Gate v2 (Deterministic — ZERO LLM)
// ============================================================================

export const HARD_RED_FLAG_PHRASES: readonly string[] = [
  'sembuh total',
  'sembuh instan',
  'tanpa olahraga',
  'tanpa diet',
  '100% ampuh',
  'dijamin berhasil',
  'detox racun',
  'stop pakai sunscreen',
  'miracle cure',
  'overnight miracle',
];

export const SOFT_CLICKBAIT_PHRASES: readonly string[] = [
  'cepat',
  'dalam 1 minggu',
  'in 1 week',
  'dalam 7 hari',
];

export const SENSITIVE_MEDICAL_PATTERNS: readonly RegExp[] = [
  /\b(hamil|kehamilan|menyusui|ibu hamil|pregnant|pregnancy|breastfeeding)\b/i,
  /\b(tretinoin|isotretinoin|accutane|obat diet resep|ozempic|semaglutide|prescription drug|dosis obat)\b/i,
  /\b(diabetes|hipertensi|hypertension|gangguan makan|eating disorder|anorexia|bulimia|penyakit kronis)\b/i,
];

const CITATION_PATTERN =
  /(doi\.org|10\.\d{4,9}\/[-._;()/:A-Z0-9]+|pubmed|ncbi\.nlm\.nih\.gov|journals\.bmj\.com|examine\.com|dermnetnz\.org|aad\.org|harvard\.edu|mayoclinic\.org|\b(meta-analysis|randomized controlled trial|systematic review|peer-reviewed|jurnal|studi klinis)\b)/i;

export interface QualityGateInput {
  isWhitelistedSource: boolean;
  sourceTier: 1 | 2;
  sourceType: UrbanSourceType;
  isDuplicate?: boolean;
  title: string;
  bodyOrTranscript: string;
  publishedAt?: string | Date | null;
  nowMs?: number;
}

export interface QualityGateResult {
  qualityScore: number;
  breakdown: {
    tierScore: number;
    freshnessScore: number;
    citationScore: number;
    structureScore: number;
    redFlagPenalty: number;
  };
  redFlagSeverity: UrbanRedFlagSeverity;
  redFlagMatches: string[];
  hasSensitiveMedicalTrigger: boolean;
  pipelineStatus: UrbanPipelineStatus;
  reasons: string[];
}

function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function evaluateContentQualityGate(input: QualityGateInput): QualityGateResult {
  const reasons: string[] = [];

  if (!input.isWhitelistedSource) {
    return {
      qualityScore: 0,
      breakdown: {
        tierScore: 0,
        freshnessScore: 0,
        citationScore: 0,
        structureScore: 0,
        redFlagPenalty: 50,
      },
      redFlagSeverity: 'HARD',
      redFlagMatches: ['unlisted_source'],
      hasSensitiveMedicalTrigger: false,
      pipelineStatus: 'REJECTED',
      reasons: ['Sumber tidak terdaftar di whitelist aktif content_sources.'],
    };
  }

  if (input.isDuplicate) {
    return {
      qualityScore: 0,
      breakdown: {
        tierScore: 0,
        freshnessScore: 0,
        citationScore: 0,
        structureScore: 0,
        redFlagPenalty: 0,
      },
      redFlagSeverity: 'NONE',
      redFlagMatches: [],
      hasSensitiveMedicalTrigger: false,
      pipelineStatus: 'REJECTED',
      reasons: ['Konten duplikat berdasarkan canonical_url_hash.'],
    };
  }

  const combinedText = `${input.title || ''}\n${input.bodyOrTranscript || ''}`;
  const lowerCombined = combinedText.toLowerCase();

  const tierScore = input.sourceTier === 1 ? 50 : 35;

  const nowMs = input.nowMs ?? Date.now();
  let freshnessScore = input.sourceTier === 1 ? 10 : 5;
  if (input.publishedAt) {
    const pubMs =
      input.publishedAt instanceof Date
        ? input.publishedAt.getTime()
        : new Date(input.publishedAt).getTime();
    if (Number.isFinite(pubMs)) {
      const ageDays = Math.max(0, (nowMs - pubMs) / (1000 * 60 * 60 * 24));
      if (ageDays <= 30) freshnessScore = 20;
      else if (ageDays <= 180) freshnessScore = 15;
      else if (ageDays <= 365) freshnessScore = 10;
      else freshnessScore = input.sourceTier === 1 ? 10 : 5;
    }
  }

  const citationScore = CITATION_PATTERN.test(combinedText) ? 15 : 0;

  const wordCount = countWords(input.bodyOrTranscript || '');
  const isVideo = input.sourceType === 'youtube_channel';
  const minWords = isVideo ? 150 : 300;
  const structureScore = wordCount >= minWords ? 15 : 0;
  const isShortVideoWithoutTranscript = isVideo && wordCount < 150;

  // Hard red flags
  const hardMatches = HARD_RED_FLAG_PHRASES.filter((phrase) => lowerCombined.includes(phrase));
  // Soft clickbait (only forgiven into HUMAN_REVIEW on whitelisted Tier 2)
  const softMatches = SOFT_CLICKBAIT_PHRASES.filter((phrase) => lowerCombined.includes(phrase));

  let redFlagSeverity: UrbanRedFlagSeverity = 'NONE';
  let redFlagPenalty = 0;
  let redFlagMatches: string[] = [];

  if (hardMatches.length > 0) {
    redFlagSeverity = 'HARD';
    redFlagPenalty = 50;
    redFlagMatches = hardMatches;
    reasons.push(`Hard Red-Flag terdeteksi: ${hardMatches.join(', ')}`);
  } else if (softMatches.length > 0) {
    redFlagSeverity = 'SOFT';
    redFlagPenalty = 10;
    redFlagMatches = softMatches;
    reasons.push(`Soft Clickbait pada whitelist Tier ${input.sourceTier}: ${softMatches.join(', ')}`);
  }

  const sensitiveMatches = SENSITIVE_MEDICAL_PATTERNS.some((rx) => rx.test(combinedText));
  const hasSensitiveMedicalTrigger = sensitiveMatches || isShortVideoWithoutTranscript;
  if (sensitiveMatches) {
    reasons.push('Memuat pemicu medis sensitif — wajib HUMAN_REVIEW.');
  }
  if (isShortVideoWithoutTranscript) {
    reasons.push('Video tanpa transkrip memadai (< 150 kata) — wajib HUMAN_REVIEW.');
  }

  const rawScore = tierScore + freshnessScore + citationScore + structureScore - redFlagPenalty;
  const qualityScore = Math.max(0, Math.min(100, rawScore));

  let pipelineStatus: UrbanPipelineStatus;
  if (redFlagSeverity === 'HARD' || qualityScore < 60) {
    pipelineStatus = 'REJECTED';
    if (qualityScore < 60) {
      reasons.push(`Quality score ${qualityScore} berada di bawah ambang minimum 60.`);
    }
  } else if (
    qualityScore < 80 ||
    redFlagSeverity === 'SOFT' ||
    hasSensitiveMedicalTrigger
  ) {
    pipelineStatus = 'HUMAN_REVIEW';
  } else {
    pipelineStatus = 'READY_FOR_SYNTHESIS';
  }

  return {
    qualityScore,
    breakdown: {
      tierScore,
      freshnessScore,
      citationScore,
      structureScore,
      redFlagPenalty,
    },
    redFlagSeverity,
    redFlagMatches,
    hasSensitiveMedicalTrigger,
    pipelineStatus,
    reasons,
  };
}

// ============================================================================
// ALGORITHM 2: Deterministic Content Matching & Hard-Filter Exclusion
// match_score = 0.45*hard + 0.30*goal + 0.15*context + 0.10*(quality/100)
// ============================================================================

const MUTUALLY_EXCLUSIVE_HARD_GROUPS: readonly (readonly string[])[] = [
  ['oily_skin', 'dry_skin', 'combination_skin', 'sensitive_skin', 'normal_skin'],
  ['beginner', 'intermediate', 'advanced'],
  ['omnivore', 'plant_based'],
  ['menswear', 'womenswear'],
  ['warm_undertone', 'cool_undertone', 'neutral_undertone'],
  ['morning_person', 'night_owl'],
];

export interface RecommendationCriteria {
  pillar?: UrbanPillar | 'all';
  hardAttributes?: string[];
  goals?: string[];
  contexts?: string[];
  ingredientOrMethods?: string[];
  format?: UrbanContentFormat | 'all';
}

export interface RankedUrbanContent {
  content: UrbanContentItem;
  matchScore: number; // 0..1
  matchPercent: number; // 0..100
  matchedTags: string[];
}

function computeOverlapRatio(requested: string[], itemTagSet: Set<string>): number {
  if (requested.length === 0) return 0;
  let hits = 0;
  for (const tag of requested) {
    if (itemTagSet.has(tag)) hits += 1;
  }
  return hits / requested.length;
}

export function hasHardAttributeConflict(
  requestedHardAttrs: string[],
  itemTagSet: Set<string>
): boolean {
  if (requestedHardAttrs.length === 0) return false;
  for (const group of MUTUALLY_EXCLUSIVE_HARD_GROUPS) {
    const requestedInGroup = requestedHardAttrs.filter((t) => group.includes(t));
    if (requestedInGroup.length === 0) continue;
    const itemInGroup = group.filter((t) => itemTagSet.has(t));
    if (itemInGroup.length === 0) continue; // Content is neutral/universal for this attribute
    const overlapsRequested = itemInGroup.some((t) => requestedInGroup.includes(t));
    if (!overlapsRequested) {
      return true; // Content is exclusively tailored to a conflicting attribute (e.g. dry_skin vs oily_skin)
    }
  }
  return false;
}

export function rankUrbanContentsByMatchScore(
  contents: UrbanContentItem[],
  criteria: RecommendationCriteria
): RankedUrbanContent[] {
  const hardAttrs = (criteria.hardAttributes || []).filter(Boolean);
  const goals = (criteria.goals || []).filter(Boolean);
  const contexts = (criteria.contexts || []).filter(Boolean);
  const methods = (criteria.ingredientOrMethods || []).filter(Boolean);

  const hasAnyTagCriteria =
    hardAttrs.length > 0 || goals.length > 0 || contexts.length > 0 || methods.length > 0;

  const ranked: RankedUrbanContent[] = [];

  for (const item of contents) {
    if (item.status !== 'PUBLISHED') continue;
    if (criteria.pillar && criteria.pillar !== 'all' && item.pillar !== criteria.pillar) continue;
    if (criteria.format && criteria.format !== 'all' && item.contentFormat !== criteria.format) {
      continue;
    }

    const itemTagSet = new Set(item.tagSlugs);

    // Step 1: Hard-attribute conflict elimination
    if (hasHardAttributeConflict(hardAttrs, itemTagSet)) {
      continue;
    }

    // If user explicitly filtered by method/ingredient tags, require at least one method match
    if (methods.length > 0 && !methods.some((m) => itemTagSet.has(m))) {
      continue;
    }

    const hardRatio = computeOverlapRatio(hardAttrs, itemTagSet);
    const goalRatio = computeOverlapRatio(goals, itemTagSet);
    const contextRatio = computeOverlapRatio(contexts, itemTagSet);
    const qualityNorm = Math.max(0, Math.min(1, item.qualityScore / 100));

    let matchScore: number;
    if (!hasAnyTagCriteria) {
      matchScore = qualityNorm;
    } else {
      // Exact PRD Algorithm 2 weights
      matchScore =
        0.45 * hardRatio + 0.3 * goalRatio + 0.15 * contextRatio + 0.1 * qualityNorm;
    }

    const allRequested = [...hardAttrs, ...goals, ...contexts, ...methods];
    const matchedTags = allRequested.filter((t) => itemTagSet.has(t));

    ranked.push({
      content: item,
      matchScore: Number(matchScore.toFixed(4)),
      matchPercent: Math.round(matchScore * 100),
      matchedTags,
    });
  }

  ranked.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if (b.content.qualityScore !== a.content.qualityScore) {
      return b.content.qualityScore - a.content.qualityScore;
    }
    return b.content.publishedAt.localeCompare(a.content.publishedAt);
  });

  return ranked;
}

export function extractCriteriaFromLifestyleProfile(
  profile: UserLifestyleProfile | null | undefined
): Pick<RecommendationCriteria, 'hardAttributes' | 'goals' | 'contexts'> {
  if (!profile) {
    return { hardAttributes: [], goals: [], contexts: [] };
  }
  const hardAttributes: string[] = [];
  const goals: string[] = [];
  const contexts: string[] = [];

  if (profile.skinType) hardAttributes.push(profile.skinType);
  if (profile.colorUndertone) hardAttributes.push(profile.colorUndertone);
  if (profile.workoutEnv) contexts.push(profile.workoutEnv);
  if (profile.dietGoal) goals.push(profile.dietGoal);
  if (Array.isArray(profile.skinConcerns)) {
    profile.skinConcerns.forEach((c) => {
      if (c) goals.push(c);
    });
  }
  if (typeof profile.dailyTimeBudgetMin === 'number') {
    if (profile.dailyTimeBudgetMin <= 10) contexts.push('under_10min');
    else if (profile.dailyTimeBudgetMin <= 20) contexts.push('under_20min');
  }

  return { hardAttributes, goals, contexts };
}

// ============================================================================
// CLOSED TAG DICTIONARY & EDITORIAL SCHEMA VALIDATION
// ============================================================================

export function filterValidTagSlugs(
  candidateSlugs: unknown,
  validDictionarySlugs: ReadonlySet<string>
): string[] {
  if (!Array.isArray(candidateSlugs)) return [];
  const unique = new Set<string>();
  for (const raw of candidateSlugs) {
    if (typeof raw !== 'string') continue;
    const slug = raw.trim().toLowerCase();
    if (validDictionarySlugs.has(slug)) {
      unique.add(slug);
    }
  }
  return Array.from(unique);
}

export interface EditorialSynthesisDraft {
  title: string;
  contentFormat: UrbanContentFormat;
  verdictBadge?: UrbanVerdictBadge | null;
  tldrPoints: string[];
  bodyMarkdown: string;
  actionToday: string;
  readTimeMinutes?: number;
  tagSlugs: string[];
  primarySourceUrl: string;
  primarySourceLabel: string;
}

const VALID_FORMATS = new Set<UrbanContentFormat>([
  'playbook',
  'video_companion',
  'fact_check',
  'buying_criteria',
]);
const VALID_VERDICTS = new Set<UrbanVerdictBadge>(['PROVEN', 'CONDITIONAL', 'SKIP']);

export function validateEditorialOutput(
  draft: Partial<EditorialSynthesisDraft> | null | undefined,
  validDictionarySlugs: ReadonlySet<string>
):
  | { valid: true; sanitized: EditorialSynthesisDraft }
  | { valid: false; errors: string[] } {
  const errors: string[] = [];
  if (!draft || typeof draft !== 'object') {
    return { valid: false, errors: ['Payload editorial kosong atau bukan objek JSON.'] };
  }

  const title = typeof draft.title === 'string' ? draft.title.trim() : '';
  if (title.length < 8) errors.push('Judul minimal 8 karakter.');

  const format = draft.contentFormat as UrbanContentFormat;
  if (!VALID_FORMATS.has(format)) {
    errors.push('content_format tidak valid (harus playbook/video_companion/fact_check/buying_criteria).');
  }

  let verdictBadge: UrbanVerdictBadge | null = null;
  if (draft.verdictBadge != null) {
    if (VALID_VERDICTS.has(draft.verdictBadge)) {
      verdictBadge = draft.verdictBadge;
    } else {
      errors.push('verdict_badge harus PROVEN, CONDITIONAL, atau SKIP.');
    }
  }
  if (format === 'fact_check' && !verdictBadge) {
    errors.push('Format fact_check wajib memiliki verdict_badge (PROVEN/CONDITIONAL/SKIP).');
  }

  const tldrPoints = Array.isArray(draft.tldrPoints)
    ? draft.tldrPoints
        .map((p) => (typeof p === 'string' ? p.trim() : ''))
        .filter((p) => p.length > 0)
    : [];
  if (tldrPoints.length < 3 || tldrPoints.length > 5) {
    errors.push('tldr_points wajib berisi 3 hingga 5 poin.');
  }

  const bodyMarkdown = typeof draft.bodyMarkdown === 'string' ? draft.bodyMarkdown.trim() : '';
  if (bodyMarkdown.length < 80) {
    errors.push('body_markdown terlalu singkat (minimal 80 karakter).');
  }

  const actionToday = typeof draft.actionToday === 'string' ? draft.actionToday.trim() : '';
  if (actionToday.length < 10) {
    errors.push('action_today wajib diisi minimal 10 karakter.');
  }

  const primarySourceUrl =
    typeof draft.primarySourceUrl === 'string' ? draft.primarySourceUrl.trim() : '';
  if (!/^https?:\/\//i.test(primarySourceUrl)) {
    errors.push('primary_source_url wajib berupa URL http/https yang valid.');
  }

  const primarySourceLabel =
    typeof draft.primarySourceLabel === 'string' ? draft.primarySourceLabel.trim() : '';
  if (!primarySourceLabel) {
    errors.push('primary_source_label wajib diisi.');
  }

  const sanitizedTags = filterValidTagSlugs(draft.tagSlugs, validDictionarySlugs);
  const readTimeMinutes = Math.min(
    30,
    Math.max(1, Math.round(Number(draft.readTimeMinutes) || 4))
  );

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    sanitized: {
      title,
      contentFormat: format,
      verdictBadge,
      tldrPoints,
      bodyMarkdown,
      actionToday,
      readTimeMinutes,
      tagSlugs: sanitizedTags,
      primarySourceUrl,
      primarySourceLabel,
    },
  };
}

export function normalizeCanonicalUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    u.hash = '';
    const dropParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'];
    dropParams.forEach((p) => u.searchParams.delete(p));
    return u.toString().replace(/\/+$/, '');
  } catch {
    return rawUrl.trim();
  }
}

export function toSafeYouTubeEmbedUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase();
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      videoId = u.pathname.replace(/^\/+/, '').split('/')[0] || null;
    } else if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      if (u.pathname.startsWith('/embed/')) {
        videoId = u.pathname.replace('/embed/', '').split('/')[0] || null;
      } else {
        videoId = u.searchParams.get('v');
      }
    }
    if (!videoId || !/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) return null;
    return `https://www.youtube-nocookie.com/embed/${videoId}`;
  } catch {
    return null;
  }
}
