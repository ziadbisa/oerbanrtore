import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import {
  AI_CHAT_MAX_MESSAGES,
  type QuotaWindowRecord,
  consumeQuotaWindow,
  evaluateQuotaWindow,
  extractHeightWeightFromMessage,
  formatCleanChatReply,
  formatResetCountdown,
  limitToMaxParagraphs,
} from '../src/utils/aiChatUtils.ts';
import type {
  GarmentSize,
  LookStylistCatalogItem,
  LookStylistRequestPayload,
  LookStylistResult,
  LookVisualReferenceItem,
  Product,
  StyleOrchestraRequestPayload,
  StyleOrchestraResult,
  StyleOrchestraSectionItem,
} from '../src/types.ts';

dotenv.config();

const FREE_TIER_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-latest'] as const;
const LOOK_IMAGE_MODELS = [
  'gemini-3.1-flash-lite-image',
  'gemini-3.1-flash-image',
  'gemini-2.5-flash-image',
] as const;
const MAX_QUOTA_STORE_ENTRIES = 5000;
const IP_CHAT_MULTIPLIER = 3;
const ADMIN_AI_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_AI_MAX_REQUESTS = 20;
export const MAX_JSON_BODY_BYTES = 64 * 1024;
export const MAX_ORCHESTRA_JSON_BYTES = 1800 * 1024;
export const AI_ORCHESTRA_MAX_DAILY = 5;
export const AI_LOOK_MAX_DAILY = 30;
const MAX_ORCHESTRA_IMAGE_BYTES = 850 * 1024;

const serverQuotaStore = new Map<string, QuotaWindowRecord>();
const adminRateStore = new Map<string, { windowStart: number; count: number }>();

function pruneQuotaStore(now: number) {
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

function calculateStoreSizeFromTbBb(heightCm: number, weightKg: number) {
  const score = heightCm * 0.45 + weightKg * 0.95;
  if (score < 126) return { size: 'S', silhouette: 'Boxy Tailored', score: Number(score.toFixed(1)) };
  if (score < 138) return { size: 'M', silhouette: 'Boxy Standard', score: Number(score.toFixed(1)) };
  if (score < 152) return { size: 'L', silhouette: 'Boxy Oversized', score: Number(score.toFixed(1)) };
  return { size: 'XL', silhouette: 'Loose Street Fit', score: Number(score.toFixed(1)) };
}

function formatCatalogSummary(catalog: CatalogPromptItem[]): string {
  if (!catalog || catalog.length === 0) {
    return 'Data katalog saat ini kosong.';
  }

  return catalog
    .slice(0, 30)
    .map((item, idx) => {
      const stockText = item.stockBySize
        ? `S=${item.stockBySize.S}, M=${item.stockBySize.M}, L=${item.stockBySize.L}, XL=${item.stockBySize.XL}`
        : item.soldOut
          ? 'HABIS'
          : 'Tersedia (cek varian di halaman produk)';
      const colors =
        item.colorOptions && item.colorOptions.length > 0
          ? item.colorOptions.join(', ')
          : item.colorway;
      const chart = (['S', 'M', 'L', 'XL'] as GarmentSize[])
        .map((sz) => {
          const m = item.measurements?.[sz];
          return m ? `${sz}(LD ${m.chest}cm, P ${m.length}cm)` : sz;
        })
        .join(' | ');

      return [
        `${idx + 1}. ${item.name} [Kategori: ${item.category}] | Link: /produk/${item.slug}`,
        `   Harga: Rp ${item.price.toLocaleString('id-ID')} | Bahan: ${item.fabricSpec} | Fit: ${item.fitSilhouette}`,
        `   Warna: ${colors} | Stok: ${stockText} | Status: ${item.soldOut ? 'HABIS' : 'READY'}`,
        `   Size Chart: ${chart}`,
      ].join('\n');
    })
    .join('\n\n');
}

function buildSystemInstruction(
  catalog: CatalogPromptItem[],
  tbBbComputed: ReturnType<typeof calculateStoreSizeFromTbBb> | null
): string {
  const catalogBlock = formatCatalogSummary(catalog);
  const tbBbNote = tbBbComputed
    ? `\nCATATAN HITUNGAN TB/BB CUSTOMER SAAT INI:\nBerdasarkan rumus resmi UrbanStore/OerbanStore, skor indeks customer adalah ${tbBbComputed.score} -> Rekomendasi utama Size ${tbBbComputed.size} (${tbBbComputed.silhouette}). Pastikan Anda menyebut rekomendasi Size ${tbBbComputed.size} dan jelaskan ukuran panjang/dada pada katalog.`
    : '';

  return `Anda adalah AI Customer Service & Lifestyle Stylist resmi OerbanStore (sebelumnya UrbanStore), toko multi-category lifestyle untuk pria & wanita usia 18-30 tahun di Indonesia yang menyediakan Baju, Celana, Sepatu, Aksesori, Skincare, Parfum, dan Tools.

PERAN & GAYA BAHASA:
- Jawab ramah, hangat, langsung ke inti, dan tidak bertele-tele dalam bahasa Indonesia yang rapi.
- Bantu rekomendasi produk lintas kategori (Baju, Celana, Sepatu, Aksesori, Skincare, Parfum, Tools), styling outfit, cek ketersediaan produk/stok, hitung rekomendasi ukuran pakaian dari BB/TB, serta info belanja di OerbanStore (checkout, pembayaran Midtrans Snap atau transfer manual QRIS/VA/e-wallet dengan batas bayar 1 jam, upload bukti transfer, invoice PDF, gratis ongkir reguler minimal Rp 500.000, garansi tukar size 7 hari untuk pakaian, kode promo aktif misalnya OERBAN10 / URBAN10 jika berlaku).

ATURAN KETAT (WAJIB DIPATUHI):
1. DILARANG mengarang produk, harga, warna, bahan, atau stok di luar DATA KATALOG RESMI di bawah. Jika produk tidak ada atau stok size bernilai 0 / HABIS, katakan dengan jujur dan sarankan produk atau ukuran lain yang masih READY di katalog. Setiap kali merekomendasikan atau menyebut produk katalog, sebutkan nama produk persis seperti di katalog beserta link /produk/slug-nya agar bisa langsung diklik customer.
2. DILARANG menjawab topik apa pun di luar konteks OerbanStore (dilarang membahas pemrograman, politik, berita umum, matematika umum, resep masakan, curhat non-belanja, atau tugas sekolah). Jika ditanya di luar topik toko, tolak dengan sopan dan tawarkan bantuan terkait produk, styling, size, atau pesanan OerbanStore.
3. RUMUS RESMI SIZE PAKAIAN DARI BB & TB:
   - Hitung: skor = (TB dalam cm x 0.45) + (BB dalam kg x 0.95).
   - skor < 126 -> Size S (Boxy Tailored)
   - skor 126 s.d. < 138 -> Size M (Boxy Standard)
   - skor 138 s.d. < 152 -> Size L (Boxy Oversized)
   - skor >= 152 -> Size XL (Loose Street Fit)
   - Jika customer menginginkan fit lebih longgar atau pas, beri catatan 1 baris dengan merujuk angka dada (LD) dan panjang (P) di size chart.
4. ATURAN FORMAT PENULISAN (SANGAT PENTING):
   - DILARANG KERAS memakai tanda bintang (*) atau (**), pagar (#), backtick (\`), atau simbol markdown aneh lainnya.
   - Tulis dengan paragraf pendek, baris baru yang rapi, serta daftar berangka (1., 2., 3.) atau tanda strip (- ) saja.
${tbBbNote}

DATA KATALOG RESMI OERBANSTORE SAAT INI:
${catalogBlock}`;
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

export function resolveEnvValue(envVarNames: string[]): string | undefined {
  const isValidVal = (val?: string) =>
    Boolean(val && val.trim() && val.trim() !== 'MY_GEMINI_API_KEY');

  for (const varName of envVarNames) {
    if (isValidVal(process.env[varName])) {
      return process.env[varName]!.trim();
    }
  }

  for (const filename of ['.env.local', '.env']) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = dotenv.parse(fs.readFileSync(filePath, 'utf8'));
      for (const varName of envVarNames) {
        const candidate = parsed[varName]?.trim();
        if (isValidVal(candidate)) {
          process.env[varName] = candidate;
          return candidate;
        }
      }
    } catch {
      // Ignore unreadable env file
    }
  }

  return undefined;
}

function resolveGeminiApiKey(envVarNames: string[]): string | undefined {
  return resolveEnvValue(envVarNames);
}

function isLoopbackAddress(addr?: string): boolean {
  if (!addr) return true;
  const normalized = addr.trim().toLowerCase();
  return (
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '::ffff:127.0.0.1' ||
    normalized === '0.0.0.0' ||
    normalized === '::'
  );
}

export function extractClientIp(req: IncomingMessage, fallback = 'local'): string {
  const firstHeaderIp = (val?: string | string[]) => {
    const raw = Array.isArray(val) ? val[0] : val;
    return typeof raw === 'string' && raw.trim() ? raw.split(',')[0].trim().slice(0, 64) : '';
  };

  // Prefer platform-injected non-spoofable Vercel header
  const vercelIp = firstHeaderIp(req.headers['x-vercel-forwarded-for']);
  if (vercelIp) return vercelIp;

  // On direct non-proxied Node hosts, trust socket remoteAddress over spoofable X-Real-IP / XFF
  const socketIp = req.socket?.remoteAddress?.trim();
  const isVercelRuntime = process.env.VERCEL === '1';
  if (socketIp && !isVercelRuntime && !isLoopbackAddress(socketIp)) {
    return socketIp.slice(0, 64);
  }

  const realIp = firstHeaderIp(req.headers['x-real-ip']);
  if (realIp) return realIp;

  if (socketIp) {
    return socketIp.slice(0, 64);
  }

  const xff = req.headers['x-forwarded-for'];
  const rawXff = Array.isArray(xff) ? xff[0] : xff;
  if (typeof rawXff === 'string' && rawXff.trim()) {
    const parts = rawXff
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts[parts.length - 1].slice(0, 64);
    }
  }
  return fallback.slice(0, 64);
}

export function validateSameOriginBrowserRequest(
  req?: IncomingMessage
): { ok: true } | { ok: false; status: 403; error: string } {
  if (!req) return { ok: true };

  const rawFetchSite = req.headers['sec-fetch-site'];
  const fetchSite = (Array.isArray(rawFetchSite) ? rawFetchSite[0] : rawFetchSite || '')
    .trim()
    .toLowerCase();
  if (fetchSite === 'cross-site') {
    return {
      ok: false,
      status: 403,
      error: 'Permintaan lintas domain (cross-site) tidak diizinkan.',
    };
  }

  const rawOrigin = req.headers.origin;
  const originHeader = (Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin || '').trim();
  if (!originHeader) {
    return { ok: true };
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return { ok: false, status: 403, error: 'Header Origin tidak valid.' };
  }

  const rawForwardedHost = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(rawForwardedHost)
    ? rawForwardedHost[0]
    : rawForwardedHost || (Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host);
  const requestHost = (rawHost || '').split(',')[0].trim().toLowerCase();

  const originHost = parsedOrigin.host.toLowerCase();
  const originHostname = parsedOrigin.hostname.toLowerCase();
  const configuredSiteUrl = resolveEnvValue(['VITE_SITE_URL']);
  let configuredOrigin = '';
  if (configuredSiteUrl) {
    try {
      configuredOrigin = new URL(configuredSiteUrl).origin.toLowerCase();
    } catch {
      configuredOrigin = '';
    }
  }

  const isSameHost = Boolean(requestHost && originHost === requestHost);
  const isLocal = originHostname === 'localhost' || originHostname === '127.0.0.1';
  const isCustomDomain =
    parsedOrigin.protocol === 'https:' && /^(www\.)?oerbanstore\.my\.id$/.test(originHostname);
  const isConfiguredSite = Boolean(configuredOrigin && parsedOrigin.origin.toLowerCase() === configuredOrigin);
  const isCanonicalVercel =
    parsedOrigin.protocol === 'https:' && originHostname === 'oerbanrtore.vercel.app';

  if (isSameHost || isLocal || isCustomDomain || isConfiguredSite || isCanonicalVercel) {
    return { ok: true };
  }

  return {
    ok: false,
    status: 403,
    error: 'Origin permintaan tidak diizinkan untuk mengakses endpoint ini.',
  };
}

export async function readJsonBodyWithLimit<T extends object>(
  req: IncomingMessage & { body?: unknown },
  maxBytes: number = MAX_JSON_BODY_BYTES
): Promise<{ ok: true; data: T } | { ok: false; status: 400 | 413; error: string }> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        return { ok: false, status: 413, error: 'Ukuran payload melebihi batas maksimal (64 KB).' };
      }
      try {
        const parsed = req.body ? JSON.parse(req.body) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return { ok: false, status: 400, error: 'Payload JSON harus berupa objek.' };
        }
        return { ok: true, data: parsed as T };
      } catch {
        return { ok: false, status: 400, error: 'Payload JSON tidak valid.' };
      }
    }
    if (typeof req.body === 'object' && !Array.isArray(req.body)) {
      const serialized = JSON.stringify(req.body);
      if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
        return { ok: false, status: 413, error: 'Ukuran payload melebihi batas maksimal (64 KB).' };
      }
      return { ok: true, data: req.body as T };
    }
    return { ok: false, status: 400, error: 'Payload JSON tidak valid.' };
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const finish = (
      result: { ok: true; data: T } | { ok: false; status: 400 | 413; error: string }
    ) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    req.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        req.pause();
        finish({
          ok: false,
          status: 413,
          error: 'Ukuran payload melebihi batas maksimal (64 KB).',
        });
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        finish({ ok: true, data: {} as T });
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          finish({ ok: false, status: 400, error: 'Payload JSON harus berupa objek.' });
          return;
        }
        finish({ ok: true, data: parsed as T });
      } catch {
        finish({ ok: false, status: 400, error: 'Payload JSON tidak valid.' });
      }
    });

    req.on('error', () => {
      finish({ ok: false, status: 400, error: 'Gagal membaca request payload.' });
    });
  });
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

function cleanSingleLine(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/[\r\n\t\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function getSupabasePublicCreds() {
  const url = resolveEnvValue(['supabase_project_url', 'VITE_SUPABASE_URL']);
  const anonKey = resolveEnvValue([
    'supabase_publishable_key',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'VITE_SUPABASE_ANON_KEY',
  ]);
  return url && anonKey ? { url, anonKey } : null;
}

function getSupabaseServiceClient() {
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

async function resolveAuthoritativeCatalog(fallbackCatalog?: CatalogPromptItem[]): Promise<CatalogPromptItem[]> {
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
      .select('id, slug, name, category, filter_tags, price, colorway, color_options, fabric_spec, fit_silhouette, product_variants(size, stock, chest, length, shoulder, sleeve)')
      .eq('is_active', true)
      .order('sold_count', { ascending: false })
      .limit(100);

    if (error || !data) {
      // Never fall back to untrusted client catalog prices when Supabase is configured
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

async function resolveAuthenticatedUserIdFromReq(req?: IncomingMessage): Promise<string | null> {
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

async function tryPersistentRateCheck(
  rateKey: string,
  max: number,
  windowSeconds: number
): Promise<{ allowed: boolean; count: number; remaining: number; windowStartMs: number; resetAtMs: number } | null> {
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

async function tryPersistentRateLimit(
  rateKey: string,
  max: number,
  windowSeconds: number
): Promise<{ allowed: boolean; count: number; remaining: number; windowStartMs: number; resetAtMs: number } | null> {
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

export async function handleAiChatPayload(
  payload: AiChatRequestPayload,
  fallbackIpKey: string = 'guest:local',
  req?: IncomingMessage,
  options?: { testActorUserId?: string }
): Promise<{ status: number; body: AiChatSuccessResult | { error: string; quota?: ReturnType<typeof getQuotaStatus> } }> {
  const originCheck = validateSameOriginBrowserRequest(req);
  if (originCheck.ok === false) {
    return { status: originCheck.status, body: { error: originCheck.error } };
  }

  const verifiedUserId =
    options?.testActorUserId || (await resolveAuthenticatedUserIdFromReq(req));
  if (!verifiedUserId) {
    return {
      status: 401,
      body: {
        error:
          'Fitur AI Customer Service hanya tersedia untuk member yang sudah login. Silakan masuk terlebih dahulu.',
      },
    };
  }

  const message = String(payload.message || '').trim();
  if (!message) {
    return { status: 400, body: { error: 'Pesan tidak boleh kosong.' } };
  }
  if (message.length > 600) {
    return { status: 400, body: { error: 'Pesan maksimal 600 karakter agar ringkas.' } };
  }

  const safeClientKey = `user:${verifiedUserId}::${fallbackIpKey}`;
  const ipCeilingKey = `ip-cap::${fallbackIpKey}`;

  const now = Date.now();
  pruneQuotaStore(now);
  const currentQuota = evaluateQuotaWindow(serverQuotaStore.get(safeClientKey), now);
  const ipQuota = evaluateQuotaWindow(
    serverQuotaStore.get(ipCeilingKey),
    now,
    AI_CHAT_MAX_MESSAGES * IP_CHAT_MULTIPLIER
  );

  if (currentQuota.exhausted || ipQuota.exhausted) {
    const resetTarget = currentQuota.exhausted ? currentQuota.resetAt : ipQuota.resetAt;
    const windowTarget = currentQuota.exhausted ? currentQuota.windowStart : ipQuota.windowStart;
    const countdown = formatResetCountdown(resetTarget, now);
    return {
      status: 429,
      body: {
        error: `Batas ${AI_CHAT_MAX_MESSAGES} chat per 24 jam sudah tercapai. Silakan lanjutkan chat melalui WhatsApp CS atau tunggu reset ${countdown}.`,
        quota: {
          used: AI_CHAT_MAX_MESSAGES,
          max: AI_CHAT_MAX_MESSAGES,
          remaining: 0,
          windowStart: windowTarget,
          resetAt: resetTarget,
        },
      },
    };
  }

  const [persistentClientCheck, persistentIpCheck] = await Promise.all([
    tryPersistentRateCheck(`chat::${safeClientKey}`, AI_CHAT_MAX_MESSAGES, 24 * 60 * 60),
    tryPersistentRateCheck(
      `chat::${ipCeilingKey}`,
      AI_CHAT_MAX_MESSAGES * IP_CHAT_MULTIPLIER,
      24 * 60 * 60
    ),
  ]);

  if (
    (persistentClientCheck && !persistentClientCheck.allowed) ||
    (persistentIpCheck && !persistentIpCheck.allowed)
  ) {
    const resetTarget =
      persistentClientCheck && !persistentClientCheck.allowed
        ? persistentClientCheck.resetAtMs
        : persistentIpCheck!.resetAtMs;
    const windowTarget =
      persistentClientCheck && !persistentClientCheck.allowed
        ? persistentClientCheck.windowStartMs
        : persistentIpCheck!.windowStartMs;
    const countdown = formatResetCountdown(resetTarget, now);
    return {
      status: 429,
      body: {
        error: `Batas ${AI_CHAT_MAX_MESSAGES} chat per 24 jam sudah tercapai. Silakan lanjutkan chat melalui WhatsApp CS atau tunggu reset ${countdown}.`,
        quota: {
          used: AI_CHAT_MAX_MESSAGES,
          max: AI_CHAT_MAX_MESSAGES,
          remaining: 0,
          windowStart: windowTarget,
          resetAt: resetTarget,
        },
      },
    };
  }

  const apiKey = resolveGeminiApiKey(['CS_GEMINI_API_KEY', 'GEMINI_API_KEY']);
  if (!apiKey) {
    return {
      status: 503,
      body: {
        error:
          'CS_GEMINI_API_KEY belum terpasang di environment server (.env). Tambahkan CS_GEMINI_API_KEY untuk mengaktifkan CS AI.',
      },
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const tbBb = extractHeightWeightFromMessage(message);
  const tbBbComputed = tbBb ? calculateStoreSizeFromTbBb(tbBb.heightCm, tbBb.weightKg) : null;
  const authoritativeCatalog = await resolveAuthoritativeCatalog(payload.catalog);
  const systemInstruction = buildSystemInstruction(authoritativeCatalog, tbBbComputed);

  const history = Array.isArray(payload.history) ? payload.history.slice(-8) : [];
  const contents = [
    ...history.map((item) => ({
      role: item.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: String(item.text || '').slice(0, 600) }],
    })),
    {
      role: 'user' as const,
      parts: [{ text: message }],
    },
  ];

  let replyText = '';
  let usedModel = '';
  let lastError: unknown = null;

  for (const model of FREE_TIER_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction,
          temperature: 0.35,
          maxOutputTokens: 500,
        },
      });
      const candidateText = response.text?.trim();
      if (candidateText) {
        replyText = formatCleanChatReply(candidateText);
        usedModel = model;
        break;
      }
    } catch (err) {
      lastError = err;
    }
  }

  if (!replyText) {
    const errMsg =
      lastError instanceof Error ? lastError.message : 'Layanan Gemini sedang sibuk. Coba sesaat lagi.';
    return {
      status: 502,
      body: {
        error: errMsg.includes('API key')
          ? 'CS_GEMINI_API_KEY tidak valid atau belum aktif di Google AI Studio.'
          : 'Asisten AI sedang sibuk. Silakan coba kirim ulang sebentar lagi.',
      },
    };
  }

  // Only consume quota AFTER Gemini returns a valid reply so upstream failures don't burn user quota
  const [persistentClientLimit] = await Promise.all([
    tryPersistentRateLimit(`chat::${safeClientKey}`, AI_CHAT_MAX_MESSAGES, 24 * 60 * 60),
    tryPersistentRateLimit(
      `chat::${ipCeilingKey}`,
      AI_CHAT_MAX_MESSAGES * IP_CHAT_MULTIPLIER,
      24 * 60 * 60
    ),
  ]);

  const nextQuota = persistentClientLimit
    ? {
        count: persistentClientLimit.count,
        remaining: persistentClientLimit.remaining,
        windowStart: persistentClientLimit.windowStartMs,
        resetAt: persistentClientLimit.resetAtMs,
      }
    : (() => {
        const consumed = consumeQuotaWindow(currentQuota, now);
        serverQuotaStore.set(safeClientKey, {
          windowStart: consumed.windowStart,
          count: consumed.count,
        });
        const nextIpQuota = consumeQuotaWindow(ipQuota, now, AI_CHAT_MAX_MESSAGES * IP_CHAT_MULTIPLIER);
        serverQuotaStore.set(ipCeilingKey, {
          windowStart: nextIpQuota.windowStart,
          count: nextIpQuota.count,
        });
        return {
          count: consumed.count,
          remaining: consumed.remaining,
          windowStart: consumed.windowStart,
          resetAt: consumed.resetAt,
        };
      })();

  return {
    status: 200,
    body: {
      reply: replyText,
      model: usedModel,
      quota: {
        used: nextQuota.count,
        max: AI_CHAT_MAX_MESSAGES,
        remaining: nextQuota.remaining,
        windowStart: nextQuota.windowStart,
        resetAt: nextQuota.resetAt,
      },
    },
  };
}

export function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export interface ProductDescriptionPayload {
  name?: string;
  category?: string;
  filterTags?: string[];
  price?: number;
  fabricSpec?: string;
  fitSilhouette?: string;
  colorway?: string;
  colorOptions?: string[];
  measurements?: Product['measurements'];
}

export async function handleGenerateProductDescription(
  payload: ProductDescriptionPayload
): Promise<{ status: number; body: { description: string; model: string } | { error: string } }> {
  const name = cleanSingleLine(payload.name, 120);
  const fabricSpec = cleanSingleLine(payload.fabricSpec, 120);
  const fitSilhouette = cleanSingleLine(payload.fitSilhouette, 80);

  if (!name) {
    return { status: 400, body: { error: 'Isi Nama Produk terlebih dahulu sebelum generate deskripsi.' } };
  }
  if (!fabricSpec && !fitSilhouette) {
    return {
      status: 400,
      body: { error: 'Isi minimal Material / Fabric Spec atau Siluet / Fit agar deskripsi akurat.' },
    };
  }

  const apiKey = resolveGeminiApiKey(['ADMIN_GEMINI_API_KEY', 'GEMINI_API_KEY']);
  if (!apiKey) {
    return {
      status: 503,
      body: {
        error: 'ADMIN_GEMINI_API_KEY belum terpasang di environment server (.env).',
      },
    };
  }

  const colorList =
    Array.isArray(payload.colorOptions) && payload.colorOptions.length > 0
      ? payload.colorOptions
          .slice(0, 10)
          .map((c) => cleanSingleLine(c, 40))
          .filter(Boolean)
          .join(', ')
      : cleanSingleLine(payload.colorway, 40) || '-';

  const sizeInfo = payload.measurements
    ? (['S', 'M', 'L', 'XL'] as GarmentSize[])
        .map((sz) => {
          const m = payload.measurements?.[sz];
          if (!m) return '';
          const chest = Number.isFinite(Number(m.chest)) ? Math.round(Number(m.chest)) : 0;
          const len = Number.isFinite(Number(m.length)) ? Math.round(Number(m.length)) : 0;
          return `${sz}: LD ${chest}cm, P ${len}cm`;
        })
        .filter(Boolean)
        .join(' | ')
    : '-';

  const systemInstruction = `Anda adalah Senior Fashion Copywriter untuk UrbanStore (OerbanStore), brand streetwear Indonesia untuk Gen Z usia 18-30 tahun.

TUGAS:
Tulis deskripsi produk yang menarik, persuasif, dan profesional berdasarkan DATA INPUT ADMIN.

ATURAN MUTLAK:
1. DILARANG KERAS mengarang atau menambahkan detail fiktif di luar DATA INPUT ADMIN (dilarang mengarang klaim anti-air/waterproof, jenis resleting YKK, saku rahasia, jahitan rantai, sertifikat, promo, atau keunggulan apa pun yang tidak tertulis di input).
2. Panjang deskripsi MAKSIMAL 3 PARAGRAF singkat (pisahkan antar paragraf dengan 1 baris kosong). Jangan terlalu panjang.
   - Paragraf 1: Hook & daya tarik utama produk berdasarkan nama, kategori, dan siluet/fit-nya.
   - Paragraf 2: Keunggulan nyata dari Material / Fabric Spec, pilihan warna, serta kenyamanan ukuran/potongan.
   - Paragraf 3: Ajakan styling harian yang relevan dan singkat untuk mendorong pembelian.
3. DILARANG menggunakan tanda bintang (* atau **), pagar (#), backtick (\`), atau simbol markdown aneh. Tulis teks polos yang rapi.`;

  const safeFilterTags = Array.isArray(payload.filterTags)
    ? payload.filterTags
        .slice(0, 10)
        .map((t) => cleanSingleLine(t, 30))
        .filter(Boolean)
        .join(', ')
    : '';
  const safePrice =
    Number.isFinite(Number(payload.price)) && Number(payload.price) > 0
      ? `Rp ${Math.round(Number(payload.price)).toLocaleString('id-ID')}`
      : '-';

  const promptData = [
    `Nama Produk: ${name}`,
    `Kategori: ${cleanSingleLine(payload.category, 24) || 'UNISEX'}`,
    `Tag Katalog: ${safeFilterTags || '-'}`,
    `Harga: ${safePrice}`,
    `Material / Fabric Spec: ${fabricSpec || '-'}`,
    `Siluet / Fit: ${fitSilhouette || '-'}`,
    `Warna Default: ${cleanSingleLine(payload.colorway, 40) || '-'}`,
    `Varian Warna: ${colorList}`,
    `Ringkasan Size Chart: ${sizeInfo}`,
  ].join('\n');

  const ai = new GoogleGenAI({ apiKey });
  let generatedText = '';
  let usedModel = '';

  for (const model of FREE_TIER_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ text: `Buat deskripsi produk maksimal 3 paragraf dari data berikut:\n${promptData}` }] }],
        config: {
          systemInstruction,
          temperature: 0.4,
          maxOutputTokens: 420,
        },
      });
      const candidate = response.text?.trim();
      if (candidate) {
        generatedText = limitToMaxParagraphs(candidate, 3);
        usedModel = model;
        break;
      }
    } catch {
      // Try next free-tier model
    }
  }

  if (!generatedText) {
    return {
      status: 502,
      body: { error: 'Gagal menghasilkan deskripsi produk dari AI. Coba lagi sebentar.' },
    };
  }

  return {
    status: 200,
    body: {
      description: generatedText,
      model: usedModel,
    },
  };
}

export interface SalesInsightPayload {
  periodLabel?: string;
  focusTopic?: string;
  paidRevenue?: number;
  totalOrders?: number;
  paidOrdersCount?: number;
  expiredOrCancelledCount?: number;
  paymentConversionRate?: number;
  aov?: number;
  pendingPotentialRevenue?: number;
  topProducts?: Array<{ name: string; qtySold: number; revenue: number; remainingStock: number | null }>;
  sizeBreakdown?: Array<{ size: string; qty: number; percent: number }>;
  criticalBestSellers?: Array<{ name: string; lowSizes: string[] }>;
  slowMovingProducts?: Array<{ name: string; totalStock: number }>;
  topCities?: Array<{ city: string; ordersCount: number }>;
  paymentBreakdown?: Array<{ label: string; count: number; percent: number }>;
  totalPromoDiscount?: number;
}

function sanitizeSalesInsightPayload(payload: SalesInsightPayload) {
  const cleanStr = (v: unknown, max = 120) => String(v ?? '').trim().slice(0, max);
  const cleanNum = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

  return {
    periodLabel: cleanStr(payload.periodLabel, 60),
    focusTopic: cleanStr(payload.focusTopic, 80),
    paidRevenue: cleanNum(payload.paidRevenue),
    totalOrders: cleanNum(payload.totalOrders),
    paidOrdersCount: cleanNum(payload.paidOrdersCount),
    expiredOrCancelledCount: cleanNum(payload.expiredOrCancelledCount),
    paymentConversionRate: cleanNum(payload.paymentConversionRate),
    aov: cleanNum(payload.aov),
    pendingPotentialRevenue: cleanNum(payload.pendingPotentialRevenue),
    totalPromoDiscount: cleanNum(payload.totalPromoDiscount),
    topProducts: Array.isArray(payload.topProducts)
      ? payload.topProducts.slice(0, 10).map((p) => ({
          name: cleanStr(p?.name),
          qtySold: cleanNum(p?.qtySold),
          revenue: cleanNum(p?.revenue),
          remainingStock: p?.remainingStock == null ? null : cleanNum(p.remainingStock),
        }))
      : [],
    sizeBreakdown: Array.isArray(payload.sizeBreakdown)
      ? payload.sizeBreakdown.slice(0, 8).map((s) => ({
          size: cleanStr(s?.size, 12),
          qty: cleanNum(s?.qty),
          percent: cleanNum(s?.percent),
        }))
      : [],
    criticalBestSellers: Array.isArray(payload.criticalBestSellers)
      ? payload.criticalBestSellers.slice(0, 10).map((c) => ({
          name: cleanStr(c?.name),
          lowSizes: Array.isArray(c?.lowSizes)
            ? c.lowSizes.slice(0, 6).map((sz) => cleanStr(sz, 12))
            : [],
        }))
      : [],
    slowMovingProducts: Array.isArray(payload.slowMovingProducts)
      ? payload.slowMovingProducts.slice(0, 10).map((s) => ({
          name: cleanStr(s?.name),
          totalStock: cleanNum(s?.totalStock),
        }))
      : [],
    topCities: Array.isArray(payload.topCities)
      ? payload.topCities.slice(0, 10).map((c) => ({
          city: cleanStr(c?.city, 80),
          ordersCount: cleanNum(c?.ordersCount),
        }))
      : [],
    paymentBreakdown: Array.isArray(payload.paymentBreakdown)
      ? payload.paymentBreakdown.slice(0, 8).map((p) => ({
          label: cleanStr(p?.label, 40),
          count: cleanNum(p?.count),
          percent: cleanNum(p?.percent),
        }))
      : [],
  };
}

export async function handleGenerateSalesInsight(
  payload: SalesInsightPayload
): Promise<{ status: number; body: { insight: string; model: string } | { error: string } }> {
  const apiKey = resolveGeminiApiKey(['ADMIN_GEMINI_API_KEY', 'GEMINI_API_KEY']);
  if (!apiKey) {
    return {
      status: 503,
      body: { error: 'ADMIN_GEMINI_API_KEY belum terpasang di environment server (.env).' },
    };
  }

  const safePayload = sanitizeSalesInsightPayload(payload);

  const systemInstruction = `Anda adalah Business & Retail Analyst untuk UrbanStore (OerbanStore), toko fashion streetwear Gen Z di Indonesia.

TUGAS:
Berikan ringkasan eksekutif kondisi toko saat ini dan 3 rekomendasi aksi konkret berdasarkan DATA LAPORAN PENJUALAN NYATA.

ATURAN MUTLAK:
1. Gunakan HANYA angka dan produk dari data input. DILARANG mengarang angka atau produk yang tidak ada.
2. Maksimal 3 paragraf pendek (atau 1 ringkasan singkat + 3 poin rekomendasi bernomor).
3. DILARANG memakai tanda bintang (* atau **), pagar (#), backtick (\`), atau simbol markdown aneh. Tulis polos & rapi dalam bahasa Indonesia profesional.`;

  const summaryText = JSON.stringify(safePayload, null, 2);
  const ai = new GoogleGenAI({ apiKey });
  let insight = '';
  let usedModel = '';

  const focusLabel = safePayload.focusTopic || 'kondisi bisnis menyeluruh';
  for (const model of FREE_TIER_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Analisis data laporan penjualan berikut (${focusLabel}) dan berikan insight strategis dalam maks 3 paragraf/poin:\n${summaryText}`,
              },
            ],
          },
        ],
        config: {
          systemInstruction,
          temperature: 0.35,
          maxOutputTokens: 900,
        },
      });
      const candidate = response.text?.trim();
      if (candidate) {
        insight = limitToMaxParagraphs(candidate, 6);
        usedModel = model;
        break;
      }
    } catch {
      // Try fallback model
    }
  }

  if (!insight) {
    return {
      status: 502,
      body: { error: 'Gagal menyusun insight bisnis AI. Coba lagi sebentar.' },
    };
  }

  return { status: 200, body: { insight, model: usedModel } };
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

function normalizeOrchestraSection(
  raw: unknown,
  fallbackTitle: string,
  fallbackRec: string
): StyleOrchestraSectionItem {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    title: cleanSingleLine(formatCleanChatReply(String(obj.title || fallbackTitle)), 70) || fallbackTitle,
    recommendation:
      cleanSingleLine(formatCleanChatReply(String(obj.recommendation || fallbackRec)), 260) || fallbackRec,
    tip: cleanSingleLine(formatCleanChatReply(String(obj.tip || '')), 180),
  };
}

export async function handleAiStyleOrchestra(
  payload: StyleOrchestraRequestPayload,
  fallbackIpKey: string = 'guest:local',
  req?: IncomingMessage
): Promise<{ status: number; body: StyleOrchestraResult | { error: string } }> {
  const originCheck = validateSameOriginBrowserRequest(req);
  if (originCheck.ok === false) {
    return { status: originCheck.status, body: { error: originCheck.error } };
  }

  const verifiedUserId = await resolveAuthenticatedUserIdFromReq(req);
  if (!verifiedUserId) {
    return {
      status: 401,
      body: {
        error: 'Fitur spesial Orkestra AI hanya tersedia untuk member yang sudah login. Silakan masuk terlebih dahulu.',
      },
    };
  }

  const parsedImage = parseValidatedImageDataUrl(payload.imageDataUrl);
  if (parsedImage && parsedImage.ok === false) {
    return { status: 400, body: { error: parsedImage.error } };
  }

  const heightCm = Number(payload.heightCm);
  const weightKg = Number(payload.weightKg);
  const validHeight = Number.isFinite(heightCm) && heightCm >= 130 && heightCm <= 220 ? Math.round(heightCm) : null;
  const validWeight = Number.isFinite(weightKg) && weightKg >= 30 && weightKg <= 180 ? Math.round(weightKg) : null;
  const tbBbComputed =
    validHeight && validWeight ? calculateStoreSizeFromTbBb(validHeight, validWeight) : null;

  const genderPref =
    payload.genderPreference === 'pria' || payload.genderPreference === 'wanita'
      ? payload.genderPreference
      : 'unisex';
  const dailyActivity = cleanSingleLine(payload.dailyActivity, 140);
  const skinOrHairNote = cleanSingleLine(payload.skinOrHairNote, 140);
  const styleGoal = cleanSingleLine(payload.styleGoal, 120);

  if (!parsedImage && !dailyActivity && !skinOrHairNote && !styleGoal && !tbBbComputed) {
    return {
      status: 400,
      body: {
        error: 'Unggah 1 foto atau isi minimal aktivitas harian / TB & BB agar AI dapat menyusun orkestra gaya Anda.',
      },
    };
  }

  const actorKey = `orchestra:user:${verifiedUserId}`;
  const ipKey = `orchestra:ip-cap::${fallbackIpKey}`;

  const now = Date.now();
  pruneQuotaStore(now);
  const memClient = evaluateQuotaWindow(serverQuotaStore.get(actorKey), now, AI_ORCHESTRA_MAX_DAILY);
  const memIp = evaluateQuotaWindow(
    serverQuotaStore.get(ipKey),
    now,
    AI_ORCHESTRA_MAX_DAILY * IP_CHAT_MULTIPLIER
  );

  if (memClient.exhausted || memIp.exhausted) {
    const resetAt = memClient.exhausted ? memClient.resetAt : memIp.resetAt;
    return {
      status: 429,
      body: {
        error: `Batas ${AI_ORCHESTRA_MAX_DAILY} sesi Orkestra Gaya AI per 24 jam telah tercapai. Silakan coba kembali dalam ${formatResetCountdown(resetAt, now)}.`,
      },
    };
  }

  const [dbClientCheck, dbIpCheck] = await Promise.all([
    tryPersistentRateCheck(actorKey, AI_ORCHESTRA_MAX_DAILY, 24 * 60 * 60),
    tryPersistentRateCheck(ipKey, AI_ORCHESTRA_MAX_DAILY * IP_CHAT_MULTIPLIER, 24 * 60 * 60),
  ]);

  if ((dbClientCheck && !dbClientCheck.allowed) || (dbIpCheck && !dbIpCheck.allowed)) {
    const resetAt = dbClientCheck && !dbClientCheck.allowed ? dbClientCheck.resetAtMs : dbIpCheck!.resetAtMs;
    return {
      status: 429,
      body: {
        error: `Batas ${AI_ORCHESTRA_MAX_DAILY} sesi Orkestra Gaya AI per 24 jam telah tercapai. Silakan coba kembali dalam ${formatResetCountdown(resetAt, now)}.`,
      },
    };
  }

  const apiKey = resolveGeminiApiKey(['CS_GEMINI_API_KEY', 'GEMINI_API_KEY']);
  if (!apiKey) {
    return {
      status: 503,
      body: {
        error: 'CS_GEMINI_API_KEY belum terpasang di server (.env) untuk menjalankan Orkestra Gaya AI.',
      },
    };
  }

  const catalog = await resolveAuthoritativeCatalog();
  const validSlugs = new Set(catalog.map((c) => c.slug));
  const catalogConcise = catalog
    .filter((c) => !c.soldOut)
    .slice(0, 20)
    .map(
      (c) =>
        `- slug: "${c.slug}" | nama: "${c.name}" | segmen: ${c.category} | warna: ${c.colorway} | spek: ${c.fabricSpec} (${c.fitSilhouette})`
    )
    .join('\n');

  const systemInstruction = `Anda adalah Chief Personal Style Conductor di OerbanStore — platform Simple Life di Indonesia yang memadukan seluruh penampilan seseorang layaknya sebuah orkestra yang selaras dan tenang lintas kategori.

TUGAS ANDA:
Analisis foto pengguna (jika dilampirkan: perhatikan proporsi wajah/siluet umum, tone warna yang harmonis, dan kesan rapi harian secara sopan tanpa menghakimi fisik) serta data singkat pengguna, lalu susun ORKESTRA GAYA SIMPLE LIFE yang menyatu dari atas ke bawah:
1. haircut: Potongan rambut & penataan simpel yang menyeimbangkan bentuk wajah dan praktis dirawat setiap hari.
2. skincare: Langkah skincare minimalis & tepat guna (3-4 langkah esensial: cleanser, moisturizer, sunscreen/treatment sesuai kondisi & iklim tropis).
3. hat: Model & warna topi/headwear yang proporsional jika beraktivitas luar ruang.
4. top: Pilihan baju/atasan (warna, bahan, potongan${tbBbComputed ? `, sebutkan rekomendasi Size ${tbBbComputed.size}` : ''}) yang bersih dan nyaman.
5. bottom: Pilihan celana/bawahan yang menyeimbangkan siluet atasan dan postur.
6. shoes: Model & warna sepatu yang selaras dengan celana, nyaman dipakai harian, dan menjaga proporsi kaki.
7. accessories: Aksesoris kekinian fungsional (maksimal 2-3 aksen seperti jam tangan minimalis, kacamata, atau tas harian) agar rapi tanpa berlebihan.
8. perfume: Karakter aroma parfum (top/heart/base notes ringan dan tahan lama) yang menyatu dengan aktivitas dan iklim tropis.

ATURAN OUTPUT JSON WAJIB:
- Kembalikan HANYA 1 objek JSON valid tanpa teks pembuka/penutup dan tanpa markdown bintang (*).
- Struktur JSON persis:
{
  "harmonyTheme": "Judul singkat tema harmoni gaya personal (maks 12 kata)",
  "visualObservation": "1-2 kalimat ringkas tentang palet warna & proporsi siluet yang paling mengangkat kesan bersih, tenang, dan berkarakter bagi pengguna",
  "sections": {
    "haircut": { "title": "Nama gaya potongan rambut", "recommendation": "Penjelasan ringkas 1-2 kalimat", "tip": "Tips perawatan simpel 1 kalimat" },
    "skincare": { "title": "Fokus rutinitas skincare simpel", "recommendation": "Urutan esensial pagi/malam yang ringkas", "tip": "Kandungan/kebiasaan kunci yang disarankan" },
    "hat": { "title": "Siluet & warna topi", "recommendation": "Alasan proporsi dengan wajah & outfit", "tip": "Kapan & cara memakainya agar tetap rapi" },
    "top": { "title": "Pilihan baju / atasan utama", "recommendation": "Rekomendasi bahan, warna, dan potongan presisi", "tip": "Tips jatuhnya bahu/panjang baju" },
    "bottom": { "title": "Pilihan celana / bawahan", "recommendation": "Siluet & warna bawahan penyeimbang atasan", "tip": "Tips jatuhnya potongan di sepatu" },
    "shoes": { "title": "Pilihan sepatu", "recommendation": "Siluet, material, dan warna sepatu yang menyatu dengan bawahan", "tip": "Tips kenyamanan & perawatan ringan" },
    "accessories": { "title": "Aksesoris kekinian penyempurna", "recommendation": "Kombinasi 2 aksesoris modern minimalis", "tip": "Aturan satu aksen utama agar tetap simple life" },
    "perfume": { "title": "Karakter aroma parfum", "recommendation": "Profil wangi yang bersih, segar, dan berkarakter sesuai aktivitas harian", "tip": "Titik semprot agar tahan lama tanpa menyengat" }
  },
  "curationNote": "1 kalimat mengapa kombinasi ini mengurangi decision fatigue dan selaras dipakai berulang kali",
  "matchedProductSlugs": ["pilih 1 sampai 3 slug dari DAFTAR PRODUK KURASI OERBANSTORE yang paling selaras"]
}

DAFTAR PRODUK KURASI OERBANSTORE (Hanya pilih slug dari daftar ini untuk matchedProductSlugs):
${catalogConcise || '(Katalog kosong)'}`;

  const userProfileLines = [
    `Preferensi gaya: ${genderPref.toUpperCase()}`,
    validHeight && validWeight
      ? `Postur: Tinggi ${validHeight} cm, Berat ${validWeight} kg (Rekomendasi kalkulator 1:1 OerbanStore: Size ${tbBbComputed!.size} - ${tbBbComputed!.silhouette})`
      : 'Postur: Tidak diisi (berikan panduan proporsi universal)',
    `Aktivitas utama harian: ${dailyActivity || 'Aktivitas harian modern fleksibel (kerja, komuter, santai)'}`,
    `Catatan kulit / rambut: ${skinOrHairNote || 'Normal tropis, utamakan perawatan simpel & bersih'}`,
    `Tujuan / nuansa yang diinginkan: ${styleGoal || 'Simple life, rapi, tenang, mudah dipadu-padankan'}`,
    parsedImage
      ? 'Foto terlampir: Analisis harmoni warna, bentuk kerangka wajah/rambut, dan proporsi gaya yang paling serasi.'
      : 'Tanpa foto: Susun orkestrasi gaya berdasarkan profil data di atas.',
  ].join('\n');

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (parsedImage && parsedImage.ok) {
    parts.push({
      inlineData: {
        mimeType: parsedImage.mimeType,
        data: parsedImage.base64Data,
      },
    });
  }
  parts.push({ text: userProfileLines });

  const ai = new GoogleGenAI({ apiKey });
  let parsedObj: Record<string, unknown> | null = null;
  let usedModel = '';

  for (const model of FREE_TIER_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction,
          temperature: 0.35,
          maxOutputTokens: 1100,
          responseMimeType: 'application/json',
        },
      });
      const rawText = response.text?.trim() || '';
      if (!rawText) continue;
      const jsonCandidate = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const decoded = JSON.parse(jsonCandidate) as Record<string, unknown>;
      if (decoded && typeof decoded === 'object' && decoded.sections) {
        parsedObj = decoded;
        usedModel = model;
        break;
      }
    } catch {
      // Try fallback model
    }
  }

  if (!parsedObj) {
    return {
      status: 502,
      body: {
        error: 'Konduktor AI sedang sibuk menyusun harmoni gaya. Silakan coba beberapa saat lagi.',
      },
    };
  }

  // Consume persistent quota only after successful AI response
  const [dbClient] = await Promise.all([
    tryPersistentRateLimit(actorKey, AI_ORCHESTRA_MAX_DAILY, 24 * 60 * 60),
    tryPersistentRateLimit(ipKey, AI_ORCHESTRA_MAX_DAILY * IP_CHAT_MULTIPLIER, 24 * 60 * 60),
  ]);

  const quotaInfo = dbClient
    ? {
        used: dbClient.count,
        max: AI_ORCHESTRA_MAX_DAILY,
        remaining: dbClient.remaining,
        resetAt: dbClient.resetAtMs,
      }
    : (() => {
        const nextC = consumeQuotaWindow(memClient, now, AI_ORCHESTRA_MAX_DAILY);
        serverQuotaStore.set(actorKey, { windowStart: nextC.windowStart, count: nextC.count });
        const nextI = consumeQuotaWindow(memIp, now, AI_ORCHESTRA_MAX_DAILY * IP_CHAT_MULTIPLIER);
        serverQuotaStore.set(ipKey, { windowStart: nextI.windowStart, count: nextI.count });
        return {
          used: nextC.count,
          max: AI_ORCHESTRA_MAX_DAILY,
          remaining: nextC.remaining,
          resetAt: nextC.resetAt,
        };
      })();

  const rawSections =
    parsedObj.sections && typeof parsedObj.sections === 'object'
      ? (parsedObj.sections as Record<string, unknown>)
      : {};
  const rawSlugs = Array.isArray(parsedObj.matchedProductSlugs) ? parsedObj.matchedProductSlugs : [];
  const matchedProductSlugs = Array.from(
    new Set(
      rawSlugs
        .map((s) => String(s || '').trim().toLowerCase())
        .filter((s) => validSlugs.has(s))
    )
  ).slice(0, 4);

  return {
    status: 200,
    body: {
      harmonyTheme:
        cleanSingleLine(formatCleanChatReply(String(parsedObj.harmonyTheme || '')), 110) ||
        'Harmoni Simple Life Harian',
      visualObservation:
        cleanSingleLine(formatCleanChatReply(String(parsedObj.visualObservation || '')), 300) ||
        'Palet netral terstruktur dengan siluet bersih menjaga penampilan tetap tenang, proporsional, dan siap untuk berbagai agenda.',
      recommendedSize: tbBbComputed ? `${tbBbComputed.size} (${tbBbComputed.silhouette})` : null,
      sections: {
        haircut: normalizeOrchestraSection(
          rawSections.haircut,
          'Potongan Rambut Rapi Natural',
          'Potongan bertekstur bersih di sisi samping dengan bagian atas proporsional yang mudah ditata dalam 2 menit.'
        ),
        skincare: normalizeOrchestraSection(
          rawSections.skincare,
          'Skincare Esensial 3 Langkah',
          'Pembersih wajah lembut, pelembap ringan penjaga skin barrier, dan sunscreen SPF 50 setiap pagi.'
        ),
        hat: normalizeOrchestraSection(
          rawSections.hat,
          'Structured Unbranded Cap',
          'Topi berstruktur minimalis warna arang atau olive gelap untuk melindungi wajah saat aktivitas luar ruang.'
        ),
        top: normalizeOrchestraSection(
          rawSections.top,
          'Atasan Katun Tebal Terstruktur',
          'Kaos atau outer berbahan katun heavyweight jatuh rapi yang tidak mudah kusut dipakai seharian.'
        ),
        bottom: normalizeOrchestraSection(
          rawSections.bottom,
          'Celana Potongan Relaxed Straight',
          'Siluet lurus proporsional berwarna earth-tone atau hitam matte untuk mobilitas tinggi.'
        ),
        shoes: normalizeOrchestraSection(
          rawSections.shoes,
          'Sneakers Low-Profile Minimalis',
          'Sepatu kanvas atau kulit bersih berwarna bone white atau charcoal yang mudah dipadukan dengan berbagai celana.'
        ),
        accessories: normalizeOrchestraSection(
          rawSections.accessories,
          'Aksesoris Fungsional Minimalis',
          'Jam tangan dial bersih dan tas selempang ringkas berbahan tahan cuaca sebagai aksen fungsional.'
        ),
        perfume: normalizeOrchestraSection(
          rawSections.perfume,
          'Parfum Clean Woody & Citrus',
          'Aroma segar bergamot di awal yang berpadu dengan cedarwood lembut agar tetap rapi dan menenangkan sepanjang hari.'
        ),
      },
      curationNote:
        cleanSingleLine(formatCleanChatReply(String(parsedObj.curationNote || '')), 240) ||
        'Seluruh elemen dipilih dengan prinsip Simple Life agar saling menyatu tanpa perlu banyak barang di lemari.',
      matchedProductSlugs,
      model: usedModel,
      quota: quotaInfo,
    },
  };
}

function getPrimaryCategoryRole(filterTags: string[]): string {
  const ordered = ['Aksesori', 'Baju', 'Celana', 'Sepatu', 'Skincare', 'Parfum', 'Tools'];
  for (const tag of ordered) {
    if (filterTags.includes(tag)) return tag;
  }
  if (filterTags.includes('Outerwear') || filterTags.includes('Tees')) return 'Baju';
  if (filterTags.includes('Bottoms')) return 'Celana';
  return 'Aksesori';
}

function buildDeterministicLookSelection(
  targetItem: LookStylistCatalogItem,
  candidates: LookStylistCatalogItem[]
): string[] {
  const rolePriority = ['Baju', 'Celana', 'Aksesori', 'Sepatu', 'Skincare', 'Parfum', 'Tools'];
  const targetRole = getPrimaryCategoryRole(targetItem.filterTags);
  const pickedIds: string[] = [];
  const usedIds = new Set<string>([targetItem.id]);

  for (const role of rolePriority) {
    if (pickedIds.length >= 3) break;
    if (role === targetRole) continue;
    const match = candidates.find(
      (item) => !usedIds.has(item.id) && getPrimaryCategoryRole(item.filterTags) === role
    );
    if (match) {
      pickedIds.push(match.id);
      usedIds.add(match.id);
    }
  }

  for (const item of candidates) {
    if (pickedIds.length >= 3) break;
    if (!usedIds.has(item.id)) {
      pickedIds.push(item.id);
      usedIds.add(item.id);
    }
  }

  return [targetItem.id, ...pickedIds];
}

function describeBodyBuild(heightCm: number, weightKg: number): string {
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  if (bmi < 19.5) return 'slender lean proportions';
  if (bmi < 24.5) return 'balanced average build';
  if (bmi < 28) return 'athletic solid build';
  return 'broad fuller build';
}

const LOOK_EXCLUSION_RULES: Record<string, string> = {
  headwear: 'NO hat, NO cap, NO bucket hat, NO headwear of any kind (bare natural hair/head)',
  bag: 'NO bag, NO sling bag, NO handbag, NO crossbody strap, empty shoulders and hands',
  watch: 'NO wristwatch, bare wrists',
  jewelry: 'NO necklace, NO chain, NO pendant, NO earrings, bare neck',
  shoes: 'NO styled sneakers or fashion shoes (plain barefoot or simple neutral socks)',
  skincare: 'NO skincare bottles, NO cosmetic jars or droppers',
  perfume: 'NO perfume bottles, NO fragrance atomizers',
  tools: 'NO grooming tools, NO brushes, NO trimmers, NO handheld steamer or accessories',
};

export function buildLookImagePromptText(params: {
  gender: 'pria' | 'wanita';
  heightCm: number;
  weightKg: number;
  hasMemberPhoto: boolean;
  wornItems: Array<{
    name: string;
    categoryRole: string;
    colorway: string;
    hasImageRef: boolean;
    imageRefIndex?: number;
    isModestyFallback?: boolean;
  }>;
  excludedCategories: string[];
}): string {
  const { gender, heightCm, weightKg, hasMemberPhoto, wornItems, excludedCategories } = params;
  const buildDesc = describeBodyBuild(heightCm, weightKg);
  const genderSubject =
    gender === 'wanita'
      ? 'Indonesian young adult woman model'
      : 'Indonesian young adult man model';

  const subjectLine = hasMemberPhoto
    ? `Subject: Keep the exact face, identity, hair, and proportions of the person in Reference Image #1 (member photo), posed full-body standing upright facing forward centered head-to-toe (${heightCm} cm, ${weightKg} kg, ${buildDesc}).`
    : `Subject: ${genderSubject}, approximately ${heightCm} cm tall and ${weightKg} kg (${buildDesc}), standing upright facing forward with natural relaxed posture showing head to toe cleanly centered.`;

  const wornLines = wornItems.map((item) => {
    const refTag =
      item.hasImageRef && item.imageRefIndex
        ? ` — MUST match Reference Image #${item.imageRefIndex} faithfully in exact design, silhouette, color, texture, and visual details`
        : '';
    const modestyNote = item.isModestyFallback
      ? ' (automatic basic modest base-layer garment from catalog solely to keep the model properly clothed)'
      : ' (user-selected product — MUST be clearly visible and worn/held accurately)';
    return `- [${item.categoryRole.toUpperCase()}] ${item.name} (${item.colorway})${modestyNote}${refTag}.`;
  });

  const exclusionLines = excludedCategories
    .map((cat) => LOOK_EXCLUSION_RULES[cat.toLowerCase()])
    .filter((rule): rule is string => Boolean(rule));

  const exclusionSection =
    exclusionLines.length > 0
      ? `\nSTRICT EXCLUSIONS (the user unchecked these items, so DO NOT include them anywhere in the image):\n${exclusionLines.map((r) => `- ${r}`).join('\n')}`
      : '';

  return [
    'Full-body minimalist editorial fashion lookbook studio photograph on a seamless soft light warm grey background (#EAE8E3).',
    subjectLine,
    'EXACT ITEMS TO WEAR / SHOW ON THE MODEL:',
    wornLines.length > 0
      ? wornLines.join('\n')
      : '- Basic plain neutral minimalist t-shirt and trousers only.',
    exclusionSection,
    'Requirements: Soft diffused studio lighting, crisp fabric drape, photorealistic editorial photography, no text, no watermarks, no UI overlays, no floating product cut-outs.',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function handleAiLookStylistPayload(
  payload: LookStylistRequestPayload,
  fallbackIpKey: string = 'guest:local',
  req?: IncomingMessage,
  options?: { skipRemoteAi?: boolean; testActorUserId?: string }
): Promise<{ status: number; body: LookStylistResult | { error: string } }> {
  const originCheck = validateSameOriginBrowserRequest(req);
  if (originCheck.ok === false) {
    return { status: originCheck.status, body: { error: originCheck.error } };
  }

  const verifiedUserId =
    options?.skipRemoteAi && options?.testActorUserId
      ? options.testActorUserId
      : await resolveAuthenticatedUserIdFromReq(req);

  if (!verifiedUserId) {
    return {
      status: 401,
      body: {
        error: 'Fitur AI Look Stylist hanya tersedia untuk member yang sudah login. Silakan masuk terlebih dahulu.',
      },
    };
  }

  const targetProductId = cleanSingleLine(payload.targetProductId, 80);
  if (!targetProductId) {
    return { status: 400, body: { error: 'ID produk yang dilihat wajib disertakan.' } };
  }

  const gender: 'pria' | 'wanita' = payload.gender === 'wanita' ? 'wanita' : 'pria';
  const heightNum = Number(payload.heightCm);
  const weightNum = Number(payload.weightKg);
  if (
    !Number.isFinite(heightNum) ||
    heightNum < 130 ||
    heightNum > 220 ||
    !Number.isFinite(weightNum) ||
    weightNum < 30 ||
    weightNum > 180
  ) {
    return {
      status: 400,
      body: { error: 'Isi tinggi badan (130–220 cm) dan berat badan (30–180 kg) yang valid.' },
    };
  }
  const heightCm = Math.round(heightNum);
  const weightKg = Math.round(weightNum);

  const parsedMemberPhoto = parseValidatedImageDataUrl(payload.memberPhotoDataUrl);
  if (parsedMemberPhoto && parsedMemberPhoto.ok === false) {
    return { status: 400, body: { error: parsedMemberPhoto.error } };
  }

  const hasTrustedMemberPhoto = Boolean(verifiedUserId && parsedMemberPhoto && parsedMemberPhoto.ok);

  const rawClientCatalog = Array.isArray(payload.catalog) ? payload.catalog.slice(0, 40) : [];
  const clientPool: LookStylistCatalogItem[] = rawClientCatalog
    .filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string')
    .map((item) => ({
      id: cleanSingleLine(item.id, 80),
      slug: cleanSingleLine(item.slug, 100),
      name: cleanSingleLine(item.name, 100),
      category:
        item.category === 'PRIA' || item.category === 'WANITA' ? item.category : 'UNISEX',
      filterTags: Array.isArray(item.filterTags)
        ? item.filterTags.slice(0, 8).map((t) => cleanSingleLine(t, 24) as LookStylistCatalogItem['filterTags'][number])
        : (['Semua'] as LookStylistCatalogItem['filterTags']),
      price: Math.max(0, Math.round(Number(item.price) || 0)),
      colorway: cleanSingleLine(item.colorway, 48),
      fabricSpec: cleanSingleLine(item.fabricSpec, 80),
      fitSilhouette: cleanSingleLine(item.fitSilhouette, 64),
      soldOut: Boolean(item.soldOut),
    }));

  const authCatalog =
    options?.skipRemoteAi && clientPool.length > 0 ? [] : await resolveAuthoritativeCatalog();
  const mergedMap = new Map<string, LookStylistCatalogItem>();
  if (authCatalog.length > 0) {
    const clientById = new Map(clientPool.map((c) => [c.id, c]));
    for (const dbItem of authCatalog) {
      const fallbackClient = clientById.get(dbItem.id);
      const dbTags =
        Array.isArray(dbItem.filterTags) && dbItem.filterTags.length > 0
          ? (dbItem.filterTags as LookStylistCatalogItem['filterTags'])
          : fallbackClient?.filterTags || (['Semua'] as LookStylistCatalogItem['filterTags']);
      mergedMap.set(dbItem.id, {
        id: dbItem.id,
        slug: dbItem.slug,
        name: dbItem.name,
        category:
          dbItem.category === 'PRIA' || dbItem.category === 'WANITA' ? dbItem.category : 'UNISEX',
        filterTags: dbTags,
        price: dbItem.price,
        colorway: dbItem.colorway,
        fabricSpec: dbItem.fabricSpec,
        fitSilhouette: dbItem.fitSilhouette,
        soldOut: dbItem.soldOut,
      });
    }
  } else {
    for (const c of clientPool) {
      mergedMap.set(c.id, c);
    }
    for (const dbItem of authCatalog) {
      const existing = mergedMap.get(dbItem.id);
      mergedMap.set(dbItem.id, {
        id: dbItem.id,
        slug: dbItem.slug,
        name: dbItem.name,
        category:
          dbItem.category === 'PRIA' || dbItem.category === 'WANITA' ? dbItem.category : 'UNISEX',
        filterTags:
          (dbItem.filterTags as LookStylistCatalogItem['filterTags']) ||
          existing?.filterTags ||
          (['Semua'] as LookStylistCatalogItem['filterTags']),
        price: dbItem.price,
        colorway: dbItem.colorway,
        fabricSpec: dbItem.fabricSpec,
        fitSilhouette: dbItem.fitSilhouette,
        soldOut: dbItem.soldOut,
      });
    }
  }

  const isRenderOnly = Boolean(payload.renderOnly);
  const skipImageGen = Boolean(payload.skipImageGeneration) && !isRenderOnly;

  const allItems = Array.from(mergedMap.values());
  const matchedTarget = allItems.find((item) => item.id === targetProductId);
  if (!matchedTarget) {
    return { status: 400, body: { error: 'Produk yang dilihat tidak ditemukan pada katalog.' } };
  }

  // Validate wornItems against authoritative catalog & override free-text names/colorways to prevent prompt injection
  const allowedCategoryRoles = new Set([
    'headwear',
    'top',
    'bottom',
    'shoes',
    'bag',
    'watch',
    'jewelry',
    'skincare',
    'perfume',
    'tools',
    'accessory',
    'item',
  ]);
  const sanitizedWornInput: LookVisualReferenceItem[] = Array.isArray(payload.wornItems)
    ? payload.wornItems
        .slice(0, 6)
        .map((item) => {
          const pid = cleanSingleLine(item?.productId || '', 80);
          const authoritative = pid ? mergedMap.get(pid) : undefined;
          if (!authoritative) return null;
          const rawRole = cleanSingleLine(item?.categoryRole || 'item', 32).toLowerCase();
          return {
            productId: authoritative.id,
            name: authoritative.name,
            categoryRole: allowedCategoryRoles.has(rawRole) ? rawRole : 'item',
            colorway: authoritative.colorway,
            imageDataUrl: typeof item.imageDataUrl === 'string' ? item.imageDataUrl : undefined,
            isModestyFallback: Boolean(item.isModestyFallback),
          } as LookVisualReferenceItem;
        })
        .filter((x): x is LookVisualReferenceItem => Boolean(x))
    : [];

  if (isRenderOnly && Array.isArray(payload.wornItems) && payload.wornItems.length > 0 && sanitizedWornInput.length === 0) {
    return {
      status: 400,
      body: { error: 'Item produk pada render look tidak ditemukan pada katalog resmi.' },
    };
  }

  const targetItem: LookStylistCatalogItem = matchedTarget;

  const expectedSegment = gender === 'wanita' ? 'WANITA' : 'PRIA';
  const departmentPool = allItems.filter(
    (item) =>
      !item.soldOut &&
      item.id !== targetItem.id &&
      (item.category === expectedSegment || item.category === 'UNISEX')
  );

  const tbBbComputed = calculateStoreSizeFromTbBb(heightCm, weightKg);
  const actorKey = `look:user:${verifiedUserId}::${fallbackIpKey}`;
  const ipKey = `look:ip-cap::${fallbackIpKey}`;

  const now = Date.now();
  pruneQuotaStore(now);
  const memClient = evaluateQuotaWindow(serverQuotaStore.get(actorKey), now, AI_LOOK_MAX_DAILY);
  const memIp = evaluateQuotaWindow(
    serverQuotaStore.get(ipKey),
    now,
    AI_LOOK_MAX_DAILY * IP_CHAT_MULTIPLIER
  );

  if (memClient.exhausted || memIp.exhausted) {
    const resetAt = memClient.exhausted ? memClient.resetAt : memIp.resetAt;
    return {
      status: 429,
      body: {
        error: `Batas ${AI_LOOK_MAX_DAILY} generate AI Look Stylist per 24 jam telah tercapai. Coba kembali dalam ${formatResetCountdown(resetAt, now)}.`,
      },
    };
  }

  const fallbackIds = buildDeterministicLookSelection(targetItem, departmentPool);
  let chosenIds = fallbackIds;
  let stylistNote = `Paduan warna & siluet selaras untuk ${gender === 'wanita' ? 'Wanita' : 'Pria'} (${heightCm} cm / ${weightKg} kg) dengan rekomendasi Size ${tbBbComputed.size}.`;
  let usedModel = 'smart-curation-engine';

  const sanitizedExcluded = Array.isArray(payload.excludedCategories)
    ? payload.excludedCategories
        .slice(0, 10)
        .map((c) => cleanSingleLine(String(c || ''), 32).toLowerCase())
        .filter((c) => c in LOOK_EXCLUSION_RULES)
    : [];

  const apiKey = resolveGeminiApiKey(['CS_GEMINI_API_KEY', 'GEMINI_API_KEY']);
  let generatedImageDataUrl: string | null = null;
  let imageSource: LookStylistResult['imageSource'] = hasTrustedMemberPhoto
    ? 'member_orchestra'
    : 'studio_fallback';
  let aiCallSucceeded = false;

  if (apiKey && (departmentPool.length > 0 || sanitizedWornInput.length > 0) && !options?.skipRemoteAi) {
    const [dbClientCheck, dbIpCheck] = await Promise.all([
      tryPersistentRateCheck(actorKey, AI_LOOK_MAX_DAILY, 24 * 60 * 60),
      tryPersistentRateCheck(ipKey, AI_LOOK_MAX_DAILY * IP_CHAT_MULTIPLIER, 24 * 60 * 60),
    ]);
    if ((dbClientCheck && !dbClientCheck.allowed) || (dbIpCheck && !dbIpCheck.allowed)) {
      const resetAt = dbClientCheck && !dbClientCheck.allowed ? dbClientCheck.resetAtMs : dbIpCheck!.resetAtMs;
      return {
        status: 429,
        body: {
          error: `Batas ${AI_LOOK_MAX_DAILY} generate AI Look Stylist per 24 jam telah tercapai. Coba kembali dalam ${formatResetCountdown(resetAt, now)}.`,
        },
      };
    }

    const ai = new GoogleGenAI({ apiKey });

    if (!isRenderOnly && departmentPool.length > 0) {
      const candidateLines = departmentPool
        .slice(0, 24)
        .map(
          (c) =>
            `- id: "${c.id}" | kategori: ${getPrimaryCategoryRole(c.filterTags)} | nama: "${c.name}" | warna: ${c.colorway} | harga: Rp ${c.price}`
        )
        .join('\n');

      const pairingInstruction = `Anda adalah Stylist Shop-the-Look OerbanStore.
Customer sedang melihat produk: "${targetItem.name}" (kategori ${getPrimaryCategoryRole(targetItem.filterTags)}, warna ${targetItem.colorway}, ${targetItem.fabricSpec}).
Profil belanja: Gender ${gender.toUpperCase()}, Tinggi ${heightCm} cm, Berat ${weightKg} kg (Rekomendasi Size ${tbBbComputed.size} - ${tbBbComputed.silhouette})${payload.orchestraTheme ? `, Tema Orkestra AI member: ${cleanSingleLine(payload.orchestraTheme, 80)}` : ''}.

Pilih TEPAT 3 ID produk pelengkap berbeda kategori dari DAFTAR PRODUK HALAMAN ${gender.toUpperCase()} yang paling serasi disandingkan dengan produk utama agar membentuk 1 look utuh (Baju, Celana, Sepatu, Aksesori, Skincare, Parfum, atau Tools).

Balas HANYA JSON valid:
{
  "complementIds": ["id-1", "id-2", "id-3"],
  "stylistNote": "1 kalimat ringkas bahasa Indonesia mengapa kombinasi ini cocok untuk tinggi/berat dan warna produk tersebut (tanpa markdown * atau #)."
}

DAFTAR PRODUK HALAMAN ${gender.toUpperCase()}:
${candidateLines}`;

      const validPoolIds = new Set(departmentPool.map((c) => c.id));
      for (const model of FREE_TIER_MODELS) {
        try {
          const resAi = await ai.models.generateContent({
            model,
            contents: [{ role: 'user', parts: [{ text: 'Susun 1 look lengkap yang selaras sekarang.' }] }],
            config: {
              systemInstruction: pairingInstruction,
              temperature: 0.35,
              maxOutputTokens: 320,
              responseMimeType: 'application/json',
            },
          });
          const raw = resAi.text?.trim() || '';
          const cleanedJson = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
          const parsed = JSON.parse(cleanedJson) as {
            complementIds?: unknown;
            stylistNote?: unknown;
          };
          if (Array.isArray(parsed.complementIds)) {
            const picked = Array.from(
              new Set(
                parsed.complementIds
                  .map((id) => String(id || '').trim())
                  .filter((id) => validPoolIds.has(id))
              )
            ).slice(0, 3);
            if (picked.length > 0) {
              chosenIds = [targetItem.id, ...picked];
              for (const fId of fallbackIds) {
                if (chosenIds.length >= 4) break;
                if (!chosenIds.includes(fId)) chosenIds.push(fId);
              }
            }
          }
          if (typeof parsed.stylistNote === 'string' && parsed.stylistNote.trim()) {
            stylistNote =
              cleanSingleLine(formatCleanChatReply(parsed.stylistNote), 200) || stylistNote;
          }
          usedModel = model;
          aiCallSucceeded = true;
          break;
        } catch {
          // fallback cleanly
        }
      }
    }

    // Attempt multimodal AI look photo generation referencing exact checked product photos
    if (!skipImageGen) {
      const effectiveWornItems: LookVisualReferenceItem[] =
        sanitizedWornInput.length > 0
          ? sanitizedWornInput
          : chosenIds
              .map((id) => mergedMap.get(id))
              .filter((x): x is LookStylistCatalogItem => Boolean(x))
              .map((item) => ({
                productId: item.id,
                name: item.name,
                categoryRole: getPrimaryCategoryRole(item.filterTags),
                colorway: item.colorway,
                isModestyFallback: false,
              }));

      const inlineImageParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];
      let nextImageIndex = 1;

      if (hasTrustedMemberPhoto && parsedMemberPhoto && parsedMemberPhoto.ok) {
        inlineImageParts.push({
          inlineData: {
            mimeType: parsedMemberPhoto.mimeType,
            data: parsedMemberPhoto.base64Data,
          },
        });
        nextImageIndex++;
      }

      const promptWornItems = effectiveWornItems.map((item) => {
        const parsedRef = parseValidatedImageDataUrl(item.imageDataUrl);
        if (parsedRef && parsedRef.ok) {
          inlineImageParts.push({
            inlineData: {
              mimeType: parsedRef.mimeType,
              data: parsedRef.base64Data,
            },
          });
          const refIdx = nextImageIndex++;
          return {
            name: item.name,
            categoryRole: item.categoryRole,
            colorway: item.colorway,
            hasImageRef: true,
            imageRefIndex: refIdx,
            isModestyFallback: item.isModestyFallback,
          };
        }
        return {
          name: item.name,
          categoryRole: item.categoryRole,
          colorway: item.colorway,
          hasImageRef: false,
          isModestyFallback: item.isModestyFallback,
        };
      });

      const promptText = buildLookImagePromptText({
        gender,
        heightCm,
        weightKg,
        hasMemberPhoto: hasTrustedMemberPhoto,
        wornItems: promptWornItems,
        excludedCategories: sanitizedExcluded,
      });

      const imgParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
        { text: promptText },
        ...inlineImageParts,
      ];

      for (const imageModel of LOOK_IMAGE_MODELS) {
        try {
          const imgResp = await ai.models.generateContent({
            model: imageModel,
            contents: [{ role: 'user', parts: imgParts }],
            config: { responseModalities: ['IMAGE', 'TEXT'] },
          });
          const imgPart = imgResp.candidates?.[0]?.content?.parts?.find(
            (p) => p.inlineData && p.inlineData.data
          );
          if (imgPart?.inlineData?.data && imgPart.inlineData.mimeType?.startsWith('image/')) {
            generatedImageDataUrl = `data:${imgPart.inlineData.mimeType};base64,${imgPart.inlineData.data}`;
            imageSource = 'ai_generated';
            aiCallSucceeded = true;
            if (isRenderOnly) {
              usedModel = imageModel;
            }
            break;
          }
        } catch {
          // Try next image model or fall back gracefully
        }
      }
    }

    if (aiCallSucceeded) {
      await Promise.all([
        tryPersistentRateLimit(actorKey, AI_LOOK_MAX_DAILY, 24 * 60 * 60),
        tryPersistentRateLimit(ipKey, AI_LOOK_MAX_DAILY * IP_CHAT_MULTIPLIER, 24 * 60 * 60),
      ]);
      const nextC = consumeQuotaWindow(memClient, now, AI_LOOK_MAX_DAILY);
      serverQuotaStore.set(actorKey, { windowStart: nextC.windowStart, count: nextC.count });
      const nextI = consumeQuotaWindow(memIp, now, AI_LOOK_MAX_DAILY * IP_CHAT_MULTIPLIER);
      serverQuotaStore.set(ipKey, { windowStart: nextI.windowStart, count: nextI.count });
    }
  }

  return {
    status: 200,
    body: {
      recommendedProductIds: isRenderOnly && sanitizedWornInput.length > 0
        ? sanitizedWornInput.filter((w) => !w.isModestyFallback).map((w) => w.productId)
        : chosenIds,
      recommendedSize: tbBbComputed.size,
      stylistNote,
      generatedImageDataUrl,
      imageSource,
      model: usedModel,
    },
  };
}

export async function handleNodeAiChatRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = req.url || '';
  if (url.startsWith('/api/ai-look-stylist')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const bodyResult = await readJsonBodyWithLimit<LookStylistRequestPayload>(
      req,
      MAX_ORCHESTRA_JSON_BYTES
    );
    if (bodyResult.ok === false) {
      sendJson(res, bodyResult.status, { error: bodyResult.error });
      return true;
    }
    const remoteIp = extractClientIp(req, 'local');
    const result = await handleAiLookStylistPayload(bodyResult.data, remoteIp, req);
    sendJson(res, result.status, result.body);
    return true;
  }
  if (url.startsWith('/api/ai-style-orchestra')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const bodyResult = await readJsonBodyWithLimit<StyleOrchestraRequestPayload>(
      req,
      MAX_ORCHESTRA_JSON_BYTES
    );
    if (bodyResult.ok === false) {
      sendJson(res, bodyResult.status, { error: bodyResult.error });
      return true;
    }
    const remoteIp = extractClientIp(req, 'local');
    const result = await handleAiStyleOrchestra(bodyResult.data, remoteIp, req);
    sendJson(res, result.status, result.body);
    return true;
  }
  if (url.startsWith('/api/ai-sales-insight')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const authCheck = await verifyAdminApiRequest(req);
    if (authCheck.ok === false) {
      sendJson(res, authCheck.status, { error: authCheck.error });
      return true;
    }
    const bodyResult = await readJsonBodyWithLimit<SalesInsightPayload>(req);
    if (bodyResult.ok === false) {
      sendJson(res, bodyResult.status, { error: bodyResult.error });
      return true;
    }
    const result = await handleGenerateSalesInsight(bodyResult.data);
    sendJson(res, result.status, result.body);
    return true;
  }

  if (url.startsWith('/api/ai-product-description')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const authCheck = await verifyAdminApiRequest(req);
    if (authCheck.ok === false) {
      sendJson(res, authCheck.status, { error: authCheck.error });
      return true;
    }
    const bodyResult = await readJsonBodyWithLimit<ProductDescriptionPayload>(req);
    if (bodyResult.ok === false) {
      sendJson(res, bodyResult.status, { error: bodyResult.error });
      return true;
    }
    const result = await handleGenerateProductDescription(bodyResult.data);
    sendJson(res, result.status, result.body);
    return true;
  }

  if (!url.startsWith('/api/ai-chat')) {
    return false;
  }

  const remoteIp = extractClientIp(req, 'local');

  if (req.method === 'GET' && url.startsWith('/api/ai-chat/quota')) {
    const verifiedUserId = await resolveAuthenticatedUserIdFromReq(req);
    if (!verifiedUserId) {
      sendJson(res, 401, {
        error: 'Silakan masuk terlebih dahulu untuk melihat kuota AI Customer Service.',
      });
      return true;
    }
    const safeKey = `user:${verifiedUserId}::${remoteIp}`;
    sendJson(res, 200, { quota: getQuotaStatus(safeKey) });
    return true;
  }

  if (req.method !== 'POST' || url.startsWith('/api/ai-chat/reset')) {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return true;
  }

  const bodyResult = await readJsonBodyWithLimit<AiChatRequestPayload>(req);
  if (bodyResult.ok === false) {
    sendJson(res, bodyResult.status, { error: bodyResult.error });
    return true;
  }
  const result = await handleAiChatPayload(bodyResult.data, remoteIp, req);
  sendJson(res, result.status, result.body);
  return true;
}
