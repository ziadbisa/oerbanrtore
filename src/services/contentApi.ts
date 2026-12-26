import { SEED_EDITORIAL_CONTENTS, getWibDateString } from '../data/editorialContent';
import { supabase } from '../lib/supabase';
import type {
  ContentAgentRun,
  ContentFeedResponse,
  ContentTopic,
  ContentType,
  EditorialContent,
} from '../types';

export interface ContentFeedWithRuns extends ContentFeedResponse {
  runs?: ContentAgentRun[];
}

let cachedFeed: ContentFeedWithRuns | null = null;
let cachedAt = 0;
let inFlightFeedPromise: Promise<ContentFeedWithRuns> | null = null;
const CACHE_TTL_MS = 60_000;

export function getSeedFallbackFeed(): ContentFeedWithRuns {
  return {
    items: SEED_EDITORIAL_CONTENTS,
    editionDate: getWibDateString(0),
    lastUpdatedAt: SEED_EDITORIAL_CONTENTS[0]?.publishedAt || new Date().toISOString(),
    source: 'seed',
    latestRun: null,
    agentAutoSyncedToday: true,
    runs: [],
  };
}

export async function fetchEditorialFeed(options?: {
  forceRefresh?: boolean;
  includeRuns?: boolean;
  contentType?: ContentType;
  topic?: ContentTopic;
}): Promise<ContentFeedWithRuns> {
  const isUnfiltered = !options?.contentType && !options?.topic;
  const canUseCache =
    isUnfiltered &&
    !options?.forceRefresh &&
    (!options?.includeRuns || Array.isArray(cachedFeed?.runs)) &&
    cachedFeed &&
    Date.now() - cachedAt < CACHE_TTL_MS;

  if (canUseCache && cachedFeed) {
    return cachedFeed;
  }

  const params = new URLSearchParams();
  if (options?.contentType) params.set('type', options.contentType);
  if (options?.topic) params.set('topic', options.topic);
  if (options?.includeRuns) params.set('includeRuns', '1');
  const query = params.toString();
  const url = query ? `/api/content-feed?${query}` : '/api/content-feed';

  const request = (async (): Promise<ContentFeedWithRuns> => {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = (await res.json()) as ContentFeedWithRuns;
        if (data && Array.isArray(data.items) && data.items.length > 0) {
          if (isUnfiltered) {
            cachedFeed = data;
            cachedAt = Date.now();
          }
          return data;
        }
      }
    } catch {
      // Fallback safely below
    }

    const fallback = getSeedFallbackFeed();
    const filteredItems = fallback.items.filter((item) => {
      if (options?.contentType && item.contentType !== options.contentType) return false;
      if (options?.topic && item.topic !== options.topic) return false;
      return true;
    });
    return {
      ...fallback,
      items: filteredItems,
    };
  })();

  if (isUnfiltered && !options?.includeRuns) {
    if (!inFlightFeedPromise || options?.forceRefresh) {
      inFlightFeedPromise = request.finally(() => {
        inFlightFeedPromise = null;
      });
    }
    return inFlightFeedPromise;
  }

  return request;
}

export function invalidateEditorialFeedCache() {
  cachedFeed = null;
  cachedAt = 0;
}

export async function trackEditorialView(slug: string): Promise<number | null> {
  try {
    const res = await fetch('/api/content-view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { viewCount?: number };
    return typeof data.viewCount === 'number' ? data.viewCount : null;
  } catch {
    return null;
  }
}

export async function triggerDailyContentAgentAdmin(params?: {
  force?: boolean;
  focusTopic?: ContentTopic;
}): Promise<{
  ok: boolean;
  run?: ContentAgentRun;
  items?: EditorialContent[];
  persistedToSupabase?: boolean;
  error?: string;
}> {
  if (!supabase) {
    return { ok: false, error: 'Konfigurasi Supabase belum aktif.' };
  }
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    return { ok: false, error: 'Sesi login Admin tidak ditemukan.' };
  }

  const res = await fetch('/api/content-agent-run', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      force: params?.force ?? true,
      focusTopic: params?.focusTopic,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    run?: ContentAgentRun;
    items?: EditorialContent[];
    persistedToSupabase?: boolean;
    error?: string;
  };

  if (!res.ok || !payload.ok) {
    return {
      ok: false,
      error: payload.error || 'Gagal menjalankan Daily Content Agent.',
    };
  }

  invalidateEditorialFeedCache();
  return {
    ok: true,
    run: payload.run,
    items: payload.items,
    persistedToSupabase: payload.persistedToSupabase,
  };
}

export function formatRelativeEditorialTime(isoDate: string): string {
  const timeMs = new Date(isoDate).getTime();
  if (Number.isNaN(timeMs)) return 'Baru saja';
  const diffMin = Math.max(0, Math.floor((Date.now() - timeMs) / 60_000));
  if (diffMin < 2) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Kemarin';
  if (diffDays < 7) return `${diffDays} hari lalu`;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timeMs));
}

export function formatEditionDateLabel(editionDate: string): string {
  const parsed = new Date(`${editionDate}T00:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return editionDate;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(parsed);
}
