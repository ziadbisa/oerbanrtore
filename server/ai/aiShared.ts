import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import type { IncomingMessage } from 'node:http';
import {
  AI_CHAT_MAX_MESSAGES,
  type QuotaWindowRecord,
  evaluateQuotaWindow,
} from '../../src/utils/aiChatUtils.ts';
import type { GarmentSize, Product } from '../../src/types.ts';
import { resolveEnvValue, validateSameOriginBrowserRequest } from '../httpUtils.ts';

dotenv.config();

export const FREE_TIER_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-latest'] as const;
export const LOOK_IMAGE_MODELS = [
  'gemini-3.1-flash-lite-image',
  'gemini-3.1-flash-image',
  'gemini-2.5-flash-image',
] as const;

const MAX_QUOTA_STORE_ENTRIES = 5000;
export const IP_CHAT_MULTIPLIER = 3;
const ADMIN_AI_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_AI_MAX_REQUESTS = 20;
export const MAX_ORCHESTRA_JSON_BYTES = 1800 * 1024;
export const AI_ORCHESTRA_MAX_DAILY = 5;
export const AI_LOOK_MAX_DAILY = 30;
const MAX_ORCHESTRA_IMAGE_BYTES = 850 * 1024;

export const serverQuotaStore = new Map<string, QuotaWindowRecord>();
const adminRateStore = new Map<string, { windowStart: number; count: number }>();

export function pruneQuotaStore(now: number) {
  if (serverQuotaStore.size < MAX_QUOTA_STORE_ENTRIES) return;
  for (const [key, rec] of serverQuotaStore.entries()) {
    const evaluated = evaluateQuotaWindow(rec, now);
    if (evaluated.count === 0) {
      serverQuotaStore.delete(key);
    }
  }
  while (serverQuotaStore.size >= MAX_QUOTA_STORE_ENTRIES) {
    const oldestKey = serverQuotaStore.keys().next().value;
    if (!oldestKey) break;
    serverQuotaStore.delete(oldestKey);
  }
}

export interface AiChatHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

export interface CatalogPromptItem {
  id: string;
  slug: string;
  name: string;
  category: string;
  filterTags?: string[];
  price: number;
  colorway: string;
  colorOptions?: string[];
  fabricSpec: string;
  fitSilhouette: string;
  soldOut?: boolean;
  stockBySize?: Record<GarmentSize, number>;
  measurements: Product['measurements'];
}

export interface AiChatRequestPayload {
  message: string;
  history?: AiChatHistoryItem[];
  catalog?: CatalogPromptItem[];
  clientKey?: string;
}

export interface AiChatSuccessResult {
  reply: string;
  model: string;
  quota: {
    used: number;
    max: number;
    remaining: number;
    windowStart: number;
    resetAt: number;
  };
}

export function calculateStoreSizeFromTbBb(heightCm: number, weightKg: number) {
  const score = heightCm * 0.45 + weightKg * 0.95;
  if (score < 126) return { size: 'S', silhouette: 'Boxy Tailored', score: Number(score.toFixed(1)) };
  if (score < 138) return { size: 'M', silhouette: 'Boxy Standard', score: Number(score.toFixed(1)) };
  if (score < 152) return { size: 'L', silhouette: 'Boxy Oversized', score: Number(score.toFixed(1)) };
  return { size: 'XL', silhouette: 'Loose Street Fit', score: Number(score.toFixed(1)) };
}

export function getQuotaStatus(clientKey: string) {
  const now = Date.now();
  const current = evaluateQuotaWindow(serverQuotaStore.get(clientKey), now);
  return {
    used: current.count,
    max: AI_CHAT_MAX_MESSAGES,
    remaining: current.remaining,
    windowStart: current.windowStart,
    resetAt: current.resetAt,
  };
}

export function resolveGeminiApiKey(envVarNames: string[]): string | undefined {
  return resolveEnvValue(envVarNames);
}

function checkAdminAiRateLimit(actorKey: string): boolean {
  const now = Date.now();
  const existing = adminRateStore.get(actorKey);
  if (!existing || now - existing.windowStart >= ADMIN_AI_WINDOW_MS) {
    if (adminRateStore.size >= 1000) {
      const oldest = adminRateStore.keys().next().value;
      if (oldest) adminRateStore.delete(oldest);
    }
    adminRateStore.set(actorKey, { windowStart: now, count: 1 });
    return true;
  }
  if (existing.count >= ADMIN_AI_MAX_REQUESTS) {
    return false;
  }
  existing.count += 1;
  return true;
}

export function cleanSingleLine(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/[\r\n\t\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function getSupabasePublicCreds() {
  const url = resolveEnvValue(['supabase_project_url', 'VITE_SUPABASE_URL']);
  const anonKey = resolveEnvValue([
    'supabase_publishable_key',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'VITE_SUPABASE_ANON_KEY',
  ]);
  return url && anonKey ? { url, anonKey } : null;
}

export function getSupabaseServiceClient() {
  const url = resolveEnvValue(['supabase_project_url', 'VITE_SUPABASE_URL']);
  const serviceKey = resolveEnvValue(['SUPABASE_SERVICE_ROLE_KEY']);
  if (!url || !serviceKey || serviceKey.includes('YOUR_SUPABASE_SERVICE_ROLE_KEY')) {
    return null;
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let cachedCatalog: { expiresAt: number; items: CatalogPromptItem[] } | null = null;

function sanitizeFallbackCatalog(rawCatalog?: CatalogPromptItem[]): CatalogPromptItem[] {
  if (!Array.isArray(rawCatalog)) return [];
  return rawCatalog.slice(0, 30).map((item) => ({
    id: cleanSingleLine(item?.id, 64),
    slug: cleanSingleLine(item?.slug, 80).replace(/[^a-zA-Z0-9_-]/g, ''),
    name: cleanSingleLine(item?.name, 100),
    category: cleanSingleLine(item?.category, 24),
    price: Number.isFinite(Number(item?.price)) ? Math.max(0, Math.round(Number(item.price))) : 0,
    colorway: cleanSingleLine(item?.colorway, 40),
    colorOptions: Array.isArray(item?.colorOptions)
      ? item.colorOptions.slice(0, 8).map((c) => cleanSingleLine(c, 40)).filter(Boolean)
      : undefined,
    fabricSpec: cleanSingleLine(item?.fabricSpec, 80),
    fitSilhouette: cleanSingleLine(item?.fitSilhouette, 60),
    soldOut: Boolean(item?.soldOut),
    stockBySize: item?.stockBySize
      ? {
          S: Math.max(0, Math.round(Number(item.stockBySize.S || 0))),
          M: Math.max(0, Math.round(Number(item.stockBySize.M || 0))),
          L: Math.max(0, Math.round(Number(item.stockBySize.L || 0))),
          XL: Math.max(0, Math.round(Number(item.stockBySize.XL || 0))),
        }
      : undefined,
    measurements: item?.measurements || ({} as Product['measurements']),
  }));
}

export async function resolveAuthoritativeCatalog(
  fallbackCatalog?: CatalogPromptItem[]
): Promise<CatalogPromptItem[]> {
  const now = Date.now();
  if (cachedCatalog && cachedCatalog.expiresAt > now) {
    return cachedCatalog.items;
  }

  const creds = getSupabasePublicCreds();
  if (!creds) {
    return sanitizeFallbackCatalog(fallbackCatalog);
  }

  try {
    const client = createClient(creds.url, creds.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client
      .from('products')
      .select(
        'id, slug, name, category, filter_tags, price, colorway, color_options, fabric_spec, fit_silhouette, product_variants(size, stock, chest, length, shoulder, sleeve)'
      )
      .eq('is_active', true)
      .order('sold_count', { ascending: false })
      .limit(100);

    if (error || !data) {
      return cachedCatalog ? cachedCatalog.items : [];
    }

    const items: CatalogPromptItem[] = data.map((row) => {
      const variants = (row.product_variants || []) as Array<{
        size: GarmentSize;
        stock: number;
        chest: number;
        length: number;
        shoulder: number;
        sleeve: number;
      }>;
      const stockBySize: Record<GarmentSize, number> = { S: 0, M: 0, L: 0, XL: 0 };
      const measurements = {} as Product['measurements'];
      for (const sz of ['S', 'M', 'L', 'XL'] as GarmentSize[]) {
        const v = variants.find((item) => item.size === sz);
        if (v) {
          stockBySize[sz] = v.stock;
          measurements[sz] = {
            size: sz,
            chest: v.chest,
            length: v.length,
            shoulder: v.shoulder,
            sleeve: v.sleeve,
          };
        }
      }
      const totalStock = stockBySize.S + stockBySize.M + stockBySize.L + stockBySize.XL;
      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        category: row.category,
        filterTags: Array.isArray(row.filter_tags) ? row.filter_tags : ['Semua'],
        price: row.price,
        colorway: row.colorway,
        colorOptions: Array.isArray(row.color_options) ? row.color_options : [row.colorway],
        fabricSpec: row.fabric_spec,
        fitSilhouette: row.fit_silhouette,
        soldOut: variants.length > 0 ? totalStock === 0 : false,
        stockBySize,
        measurements,
      };
    });

    cachedCatalog = { expiresAt: now + 60_000, items };
    return items;
  } catch {
    return cachedCatalog ? cachedCatalog.items : [];
  }
}

export async function resolveAuthenticatedUserIdFromReq(req?: IncomingMessage): Promise<string | null> {
  if (!req) return null;
  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  const accessToken = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!accessToken) return null;

  const creds = getSupabasePublicCreds();
  if (!creds) return null;

  try {
    const client = createClient(creds.url, creds.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data, error } = await client.auth.getUser(accessToken);
    if (error || !data?.user?.id) return null;
    return data.user.id;
  } catch {
    return null;
  }
}

export async function tryPersistentRateCheck(
  rateKey: string,
  max: number,
  windowSeconds: number
): Promise<{
  allowed: boolean;
  count: number;
  remaining: number;
  windowStartMs: number;
  resetAtMs: number;
} | null> {
  const serviceClient = getSupabaseServiceClient();
  if (!serviceClient) return null;
  try {
    const { data, error } = await serviceClient.rpc('check_ai_rate_limit', {
      p_key: rateKey,
      p_max: max,
      p_window_seconds: windowSeconds,
    });
    if (error || !data) return null;
    return data as {
      allowed: boolean;
      count: number;
      remaining: number;
      windowStartMs: number;
      resetAtMs: number;
    };
  } catch {
    return null;
  }
}

export async function tryPersistentRateLimit(
  rateKey: string,
  max: number,
  windowSeconds: number
): Promise<{
  allowed: boolean;
  count: number;
  remaining: number;
  windowStartMs: number;
  resetAtMs: number;
} | null> {
  const serviceClient = getSupabaseServiceClient();
  if (!serviceClient) return null;
  try {
    const { data, error } = await serviceClient.rpc('consume_ai_rate_limit', {
      p_key: rateKey,
      p_max: max,
      p_window_seconds: windowSeconds,
    });
    if (error || !data) return null;
    return data as {
      allowed: boolean;
      count: number;
      remaining: number;
      windowStartMs: number;
      resetAtMs: number;
    };
  } catch {
    return null;
  }
}

export async function verifyAdminApiRequest(
  req: IncomingMessage
): Promise<{ ok: true; actorId: string } | { ok: false; status: 401 | 403 | 429 | 503; error: string }> {
  const originCheck = validateSameOriginBrowserRequest(req);
  if (originCheck.ok === false) {
    return originCheck;
  }

  const creds = getSupabasePublicCreds();
  if (!creds) {
    return {
      ok: false,
      status: 503,
      error: 'Konfigurasi autentikasi Supabase server belum lengkap.',
    };
  }

  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  const match = authHeader?.match(/^Bearer\s+(.+)$/i);
  const accessToken = match?.[1]?.trim();

  if (!accessToken) {
    return {
      ok: false,
      status: 401,
      error: 'Sesi login Admin tidak ditemukan. Silakan muat ulang atau login kembali.',
    };
  }

  try {
    const client = createClient(creds.url, creds.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });

    const { data: userRes, error: userErr } = await client.auth.getUser(accessToken);
    if (userErr || !userRes?.user) {
      return {
        ok: false,
        status: 401,
        error: 'Sesi Admin tidak valid atau telah kedaluwarsa. Silakan login kembali.',
      };
    }

    const { data: profile } = await client
      .from('profiles')
      .select('id, role, is_owner')
      .eq('id', userRes.user.id)
      .maybeSingle();

    const isAdminRole = profile?.role === 'admin' || Boolean(profile?.is_owner);
    if (!isAdminRole) {
      return {
        ok: false,
        status: 403,
        error: 'Akses ditolak: hanya akun ber-role Admin yang dapat menggunakan fitur AI Admin.',
      };
    }

    const actorKey = `admin::${userRes.user.id}`;
    const persistent = await tryPersistentRateLimit(
      actorKey,
      ADMIN_AI_MAX_REQUESTS,
      Math.floor(ADMIN_AI_WINDOW_MS / 1000)
    );
    const allowed = persistent ? persistent.allowed : checkAdminAiRateLimit(actorKey);
    if (!allowed) {
      return {
        ok: false,
        status: 429,
        error: 'Batas penggunaan AI Admin sementara tercapai (maks. 20x / 15 menit). Coba sesaat lagi.',
      };
    }

    return { ok: true, actorId: userRes.user.id };
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'Gagal memverifikasi sesi Admin ke Supabase.',
    };
  }
}

export function parseValidatedImageDataUrl(
  dataUrl?: string
): { ok: true; mimeType: string; base64Data: string } | { ok: false; error: string } | null {
  if (!dataUrl || !String(dataUrl).trim()) return null;
  const trimmed = String(dataUrl).trim();
  const match = trimmed.match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) {
    return {
      ok: false,
      error: 'Format foto harus berupa gambar WebP, JPG, atau PNG yang valid.',
    };
  }
  const mimeType = match[1];
  const base64Data = match[2].replace(/\s+/g, '');
  const approxBytes = Math.floor((base64Data.length * 3) / 4);
  if (approxBytes > MAX_ORCHESTRA_IMAGE_BYTES) {
    return {
      ok: false,
      error: 'Ukuran foto terkompresi melebihi batas aman (850 KB). Pilih foto lain.',
    };
  }
  return { ok: true, mimeType, base64Data };
}
