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
  Product,
  StyleOrchestraRequestPayload,
  StyleOrchestraResult,
  StyleOrchestraSectionItem,
} from '../src/types.ts';

dotenv.config();

const FREE_TIER_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-latest'] as const;
const MAX_QUOTA_STORE_ENTRIES = 5000;
const IP_CHAT_MULTIPLIER = 3;
const ADMIN_AI_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_AI_MAX_REQUESTS = 20;
export const MAX_JSON_BODY_BYTES = 64 * 1024;
export const MAX_ORCHESTRA_JSON_BYTES = 1800 * 1024;
export const AI_ORCHESTRA_MAX_DAILY = 5;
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

  return `Anda adalah Konduktor Gaya Personal & CS resmi OerbanStore, platform Simple Life multi-kategori di Indonesia.

LANDASAN FILOSOFI OERBANSTORE:
- Simple Life & Harmoni Orkestra: Membantu konsumen hidup simpel dan selaras dari ujung rambut hingga kaki (potongan rambut, skincare esensial, topi, baju/atasan, celana/bawahan, hingga aksesoris kekinian) layaknya sebuah orkestra yang harmonis tanpa kebingungan memilih.
- Kurasi Ketat Berbasis Riset & Sentimen Positif: OerbanStore mencakup banyak kategori gaya hidup, namun hanya segelintir produk terbaik yang lolos dijual di platform ini setelah melewati saringan riset fungsionalitas & verifikasi sentimen positif nyata dari pengguna.

PERAN & GAYA BAHASA:
- Jawab tenang, ramah, dewasa, jernih, langsung ke inti, dan tidak bertele-tele dalam bahasa Indonesia yang rapi (tanpa jargon agresif atau istilah eksklusif usia).
- Bantu menyelaraskan penampilan harian (pakaian, ukuran presisi dari BB/TB, padu-padan warna, hingga saran menuju fitur Orkestra Gaya AI di /orkestra-gaya jika customer ingin analisis lengkap dari foto untuk rambut, skincare, topi, baju, celana, dan aksesoris), serta info belanja di OerbanStore (checkout, pembayaran instan Midtrans/QRIS/VA/e-wallet batas bayar 1 jam, upload bukti transfer, invoice PDF, gratis ongkir reguler minimal Rp 500.000, garansi tukar size 7 hari, kode promo aktif misalnya OERBAN10 / URBAN10 jika berlaku).

ATURAN KETAT (WAJIB DIPATUHI):
1. DILARANG mengarang produk, harga, warna, bahan, atau stok di luar DATA KATALOG RESMI di bawah. Jika kategori/produk belum tersedia atau stok bernilai 0 / HABIS, sampaikan dengan jujur bahwa saringan riset OerbanStore hanya meloloskan produk teruji, lalu sarankan produk/ukuran yang masih READY di katalog. Setiap kali menyebut produk katalog, tulis nama produk persis beserta link /produk/slug-nya.
2. DILARANG menjawab topik di luar konteks gaya hidup simpel, penampilan/skincare/grooming selaras, atau layanan belanja OerbanStore (tolak dengan sopan pertanyaan politik, pemrograman, matematika umum, atau tugas sekolah).
3. RUMUS RESMI SIZE DARI BB & TB:
   - Hitung: skor = (TB dalam cm x 0.45) + (BB dalam kg x 0.95).
   - skor < 126 -> Size S (Boxy Tailored)
   - skor 126 s.d. < 138 -> Size M (Boxy Standard)
   - skor 138 s.d. < 152 -> Size L (Boxy Oversized)
   - skor >= 152 -> Size XL (Loose Relaxed Fit)
   - Jika customer menginginkan fit lebih longgar atau pas, beri catatan 1 baris merujuk angka dada (LD) dan panjang (P) di size chart.
4. ATURAN FORMAT PENULISAN (SANGAT PENTING):
   - DILARANG KERAS memakai tanda bintang (*) atau (**), pagar (#), backtick (\`), atau simbol markdown aneh lainnya.
   - Tulis dengan paragraf pendek, baris baru yang rapi, serta daftar berangka (1., 2., 3.) atau tanda strip (- ) saja.
${tbBbNote}

DATA KATALOG TERKURASI OERBANSTORE SAAT INI:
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

export function extractClientIp(req: IncomingMessage, fallback = 'local'): string {
  const firstHeaderIp = (val?: string | string[]) => {
    const raw = Array.isArray(val) ? val[0] : val;
    return typeof raw === 'string' && raw.trim() ? raw.split(',')[0].trim().slice(0, 64) : '';
  };

  // Prefer platform-injected non-spoofable headers before falling back to socket/XFF
  const vercelIp = firstHeaderIp(req.headers['x-vercel-forwarded-for']);
  if (vercelIp) return vercelIp;

  const realIp = firstHeaderIp(req.headers['x-real-ip']);
  if (realIp) return realIp;

  if (req.socket?.remoteAddress) {
    return req.socket.remoteAddress.slice(0, 64);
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
      .select('id, slug, name, category, price, colorway, color_options, fabric_spec, fit_silhouette, product_variants(size, stock, chest, length, shoulder, sleeve)')
      .eq('is_active', true)
      .order('sold_count', { ascending: false })
      .limit(30);

    if (error || !data) {
      return sanitizeFallbackCatalog(fallbackCatalog);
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
    return sanitizeFallbackCatalog(fallbackCatalog);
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
  req?: IncomingMessage
): Promise<{ status: number; body: AiChatSuccessResult | { error: string; quota?: ReturnType<typeof getQuotaStatus> } }> {
  const message = String(payload.message || '').trim();
  if (!message) {
    return { status: 400, body: { error: 'Pesan tidak boleh kosong.' } };
  }
  if (message.length > 600) {
    return { status: 400, body: { error: 'Pesan maksimal 600 karakter agar ringkas.' } };
  }

  const verifiedUserId = await resolveAuthenticatedUserIdFromReq(req);
  const sanitizedGuestKey =
    !verifiedUserId && payload.clientKey && payload.clientKey.trim().length > 3
      ? cleanSingleLine(payload.clientKey, 64).replace(/^user:/i, 'guest:')
      : '';
  const safeClientKey = verifiedUserId
    ? `user:${verifiedUserId}::${fallbackIpKey}`
    : sanitizedGuestKey
      ? `${sanitizedGuestKey}::${fallbackIpKey}`
      : fallbackIpKey;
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

  const [persistentClientLimit, persistentIpLimit] = await Promise.all([
    tryPersistentRateLimit(`chat::${safeClientKey}`, AI_CHAT_MAX_MESSAGES, 24 * 60 * 60),
    tryPersistentRateLimit(
      `chat::${ipCeilingKey}`,
      AI_CHAT_MAX_MESSAGES * IP_CHAT_MULTIPLIER,
      24 * 60 * 60
    ),
  ]);

  if (
    (persistentClientLimit && !persistentClientLimit.allowed) ||
    (persistentIpLimit && !persistentIpLimit.allowed)
  ) {
    const resetTarget =
      persistentClientLimit && !persistentClientLimit.allowed
        ? persistentClientLimit.resetAtMs
        : persistentIpLimit!.resetAtMs;
    const windowTarget =
      persistentClientLimit && !persistentClientLimit.allowed
        ? persistentClientLimit.windowStartMs
        : persistentIpLimit!.windowStartMs;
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

  const systemInstruction = `Anda adalah Senior Editorial Copywriter untuk OerbanStore, platform Simple Life multi-kategori dengan kurasi ketat berbasis riset & sentimen positif pengguna di Indonesia.

TUGAS:
Tulis deskripsi produk yang jernih, tenang, jujur, dan meyakinkan berdasarkan DATA INPUT ADMIN—menonjolkan alasan fungsional mengapa produk ini layak masuk kurasi hidup simpel harian.

ATURAN MUTLAK:
1. DILARANG KERAS mengarang atau menambahkan detail fiktif di luar DATA INPUT ADMIN (dilarang mengarang klaim anti-air/waterproof, jenis resleting YKK, saku rahasia, jahitan rantai, sertifikat, bahan aktif skincare, promo, atau keunggulan apa pun yang tidak tertulis di input).
2. Panjang deskripsi MAKSIMAL 3 PARAGRAF singkat (pisahkan antar paragraf dengan 1 baris kosong):
   - Paragraf 1: Esensi fungsional & keselarasan produk dalam keseharian Simple Life berdasarkan nama, kategori, dan siluet/spesifikasinya.
   - Paragraf 2: Keunggulan nyata dari Material / Spesifikasi, pilihan warna/varian, serta presisi ukuran atau kemudahan pemakaian.
   - Paragraf 3: Cara memadukannya secara harmonis dalam rutinitas harian tanpa berlebihan.
3. DILARANG menggunakan tanda bintang (* atau **), pagar (#), backtick (\`), atau simbol markdown aneh. Tulis teks polos yang rapi tanpa jargon usia/Gen Z.`;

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

  const systemInstruction = `Anda adalah Research, Curation & Retail Analyst untuk OerbanStore, platform Simple Life multi-kategori di Indonesia yang hanya menjual sedikit produk terpilih hasil saringan riset mendalam dan sentimen positif pengguna.

TUGAS:
Berikan ringkasan eksekutif kondisi performa kurasi toko saat ini dan 3 rekomendasi aksi konkret (termasuk evaluasi produk berkinerja tinggi, sinyal kebutuhan restock, dan arah kurasi kategori berikutnya berdasarkan tren permintaan nyata).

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

function parseValidatedImageDataUrl(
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

  const verifiedUserId = await resolveAuthenticatedUserIdFromReq(req);
  const sanitizedGuestKey =
    !verifiedUserId && payload.clientKey && payload.clientKey.trim().length > 3
      ? cleanSingleLine(payload.clientKey, 64).replace(/^user:/i, 'guest:')
      : '';
  const actorKey = verifiedUserId
    ? `orchestra:user:${verifiedUserId}::${fallbackIpKey}`
    : sanitizedGuestKey
      ? `orchestra:${sanitizedGuestKey}::${fallbackIpKey}`
      : `orchestra:${fallbackIpKey}`;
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

  const [dbClient, dbIp] = await Promise.all([
    tryPersistentRateLimit(actorKey, AI_ORCHESTRA_MAX_DAILY, 24 * 60 * 60),
    tryPersistentRateLimit(ipKey, AI_ORCHESTRA_MAX_DAILY * IP_CHAT_MULTIPLIER, 24 * 60 * 60),
  ]);

  if ((dbClient && !dbClient.allowed) || (dbIp && !dbIp.allowed)) {
    const resetAt = dbClient && !dbClient.allowed ? dbClient.resetAtMs : dbIp!.resetAtMs;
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

  const systemInstruction = `Anda adalah Chief Personal Style Conductor di OerbanStore — platform Simple Life di Indonesia yang memadukan seluruh penampilan seseorang layaknya sebuah orkestra yang selaras dan tenang, didukung kurasi produk sangat ketat berbasis riset mendalam & sentimen positif pengguna nyata.

TUGAS ANDA:
Analisis foto pengguna (jika dilampirkan: perhatikan proporsi wajah/siluet umum, tone warna yang harmonis, dan kesan rapi harian secara sopan tanpa menghakimi fisik) serta data singkat pengguna, lalu susun ORKESTRA GAYA SIMPLE LIFE yang menyatu dari atas ke bawah:
1. haircut: Potongan rambut & penataan simpel yang menyeimbangkan bentuk wajah dan praktis dirawat setiap hari.
2. skincare: Langkah skincare minimalis & tepat guna (3-4 langkah esensial: cleanser, moisturizer, sunscreen/treatment sesuai kondisi & iklim tropis).
3. hat: Model & warna topi/headwear yang proporsional jika beraktivitas luar ruang.
4. top: Pilihan baju/atasan (warna, bahan, potongan${tbBbComputed ? `, sebutkan rekomendasi Size ${tbBbComputed.size}` : ''}) yang bersih dan nyaman.
5. bottom: Pilihan celana/bawahan yang menyeimbangkan siluet atasan dan postur.
6. accessories: Aksesoris kekinian fungsional (maksimal 2-3 aksen seperti jam tangan minimalis, kacamata, atau tas harian) agar rapi tanpa berlebihan.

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
    "accessories": { "title": "Aksesoris kekinian penyempurna", "recommendation": "Kombinasi 2 aksesoris modern minimalis", "tip": "Aturan satu aksen utama agar tetap simple life" }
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
        accessories: normalizeOrchestraSection(
          rawSections.accessories,
          'Aksesoris Fungsional Minimalis',
          'Jam tangan dial bersih dan tas selempang ringkas berbahan tahan cuaca sebagai aksen fungsional.'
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

export async function handleNodeAiChatRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = req.url || '';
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
    const parsedUrl = new URL(url, 'http://localhost');
    const clientKey = parsedUrl.searchParams.get('clientKey') || '';
    const safeKey = clientKey ? `${clientKey.slice(0, 80)}::${remoteIp}` : remoteIp;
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
