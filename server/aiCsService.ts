import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import {
  AI_CHAT_MAX_MESSAGES,
  QuotaWindowRecord,
  consumeQuotaWindow,
  evaluateQuotaWindow,
  extractHeightWeightFromMessage,
  formatCleanChatReply,
  formatResetCountdown,
  limitToMaxParagraphs,
} from '../src/utils/aiChatUtils.ts';
import type { GarmentSize, Product } from '../src/types.ts';

dotenv.config();

const FREE_TIER_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-latest'] as const;
const serverQuotaStore = new Map<string, QuotaWindowRecord>();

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

  return `Anda adalah CS & Fashion Stylist resmi UrbanStore (juga dikenal sebagai OerbanStore), toko fashion streetwear pria & wanita usia 18-30 tahun di Indonesia.

PERAN & GAYA BAHASA:
- Jawab ramah, hangat, langsung ke inti, dan tidak bertele-tele dalam bahasa Indonesia yang rapi.
- Bantu styling outfit, pilih warna, cek ketersediaan produk/stok, hitung rekomendasi ukuran dari BB/TB, serta info belanja di UrbanStore/OerbanStore (checkout, transfer QRIS/VA/e-wallet dengan batas bayar 1 jam, upload bukti transfer, invoice PDF, gratis ongkir reguler minimal Rp 500.000, garansi tukar size 7 hari, kode promo aktif misalnya OERBAN10 / URBAN10 jika berlaku).

ATURAN KETAT (WAJIB DIPATUHI):
1. DILARANG mengarang produk, harga, warna, bahan, atau stok di luar DATA KATALOG RESMI di bawah. Jika produk tidak ada atau stok size bernilai 0 / HABIS, katakan dengan jujur dan sarankan produk atau ukuran lain yang masih READY di katalog. Setiap kali merekomendasikan atau menyebut produk katalog, sebutkan nama produk persis seperti di katalog beserta link /produk/slug-nya agar bisa langsung diklik customer.
2. DILARANG menjawab topik apa pun di luar konteks UrbanStore/OerbanStore (dilarang membahas pemrograman, politik, berita umum, matematika umum, resep masakan, curhat non-belanja, atau tugas sekolah). Jika ditanya di luar topik toko, tolak dengan sopan dan tawarkan bantuan terkait outfit, size, atau pesanan UrbanStore/OerbanStore.
3. RUMUS RESMI SIZE DARI BB & TB:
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

DATA KATALOG RESMI URBANSTORE / OERBANSTORE SAAT INI:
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

function resolveGeminiApiKey(envVarNames: string[]): string | undefined {
  const isValidKey = (val?: string) =>
    Boolean(val && val.trim() && val.trim() !== 'MY_GEMINI_API_KEY');

  for (const varName of envVarNames) {
    if (isValidKey(process.env[varName])) {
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
        if (isValidKey(candidate)) {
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

export async function handleAiChatPayload(
  payload: AiChatRequestPayload,
  fallbackIpKey: string = 'guest:local'
): Promise<{ status: number; body: AiChatSuccessResult | { error: string; quota?: ReturnType<typeof getQuotaStatus> } }> {
  const message = String(payload.message || '').trim();
  if (!message) {
    return { status: 400, body: { error: 'Pesan tidak boleh kosong.' } };
  }
  if (message.length > 600) {
    return { status: 400, body: { error: 'Pesan maksimal 600 karakter agar ringkas.' } };
  }

  const safeClientKey =
    payload.clientKey && payload.clientKey.trim().length > 3
      ? `${payload.clientKey.trim().slice(0, 80)}::${fallbackIpKey}`
      : fallbackIpKey;

  const now = Date.now();
  const currentQuota = evaluateQuotaWindow(serverQuotaStore.get(safeClientKey), now);

  if (currentQuota.exhausted) {
    const countdown = formatResetCountdown(currentQuota.resetAt, now);
    return {
      status: 429,
      body: {
        error: `Batas ${AI_CHAT_MAX_MESSAGES} chat per 24 jam sudah tercapai. Silakan lanjutkan chat melalui WhatsApp CS atau tunggu reset ${countdown}.`,
        quota: {
          used: currentQuota.count,
          max: AI_CHAT_MAX_MESSAGES,
          remaining: 0,
          windowStart: currentQuota.windowStart,
          resetAt: currentQuota.resetAt,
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
  const systemInstruction = buildSystemInstruction(payload.catalog || [], tbBbComputed);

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

  const nextQuota = consumeQuotaWindow(currentQuota, now);
  serverQuotaStore.set(safeClientKey, {
    windowStart: nextQuota.windowStart,
    count: nextQuota.count,
  });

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

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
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
  const name = String(payload.name || '').trim();
  const fabricSpec = String(payload.fabricSpec || '').trim();
  const fitSilhouette = String(payload.fitSilhouette || '').trim();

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
    payload.colorOptions && payload.colorOptions.length > 0
      ? payload.colorOptions.join(', ')
      : payload.colorway || '-';

  const sizeInfo = payload.measurements
    ? (['S', 'M', 'L', 'XL'] as GarmentSize[])
        .map((sz) => {
          const m = payload.measurements?.[sz];
          return m ? `${sz}: LD ${m.chest}cm, P ${m.length}cm` : '';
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

  const promptData = [
    `Nama Produk: ${name}`,
    `Kategori: ${payload.category || 'UNISEX'}`,
    `Tag Katalog: ${(payload.filterTags || []).join(', ') || '-'}`,
    `Harga: ${payload.price ? `Rp ${Number(payload.price).toLocaleString('id-ID')}` : '-'}`,
    `Material / Fabric Spec: ${fabricSpec || '-'}`,
    `Siluet / Fit: ${fitSilhouette || '-'}`,
    `Warna Default: ${payload.colorway || '-'}`,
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

  const systemInstruction = `Anda adalah Business & Retail Analyst untuk UrbanStore (OerbanStore), toko fashion streetwear Gen Z di Indonesia.

TUGAS:
Berikan ringkasan eksekutif kondisi toko saat ini dan 3 rekomendasi aksi konkret berdasarkan DATA LAPORAN PENJUALAN NYATA.

ATURAN MUTLAK:
1. Gunakan HANYA angka dan produk dari data input. DILARANG mengarang angka atau produk yang tidak ada.
2. Maksimal 3 paragraf pendek (atau 1 ringkasan singkat + 3 poin rekomendasi bernomor).
3. DILARANG memakai tanda bintang (* atau **), pagar (#), backtick (\`), atau simbol markdown aneh. Tulis polos & rapi dalam bahasa Indonesia profesional.`;

  const summaryText = JSON.stringify(payload, null, 2);
  const ai = new GoogleGenAI({ apiKey });
  let insight = '';
  let usedModel = '';

  for (const model of FREE_TIER_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Analisis data laporan penjualan berikut (${payload.focusTopic || 'kondisi bisnis menyeluruh'}) dan berikan insight strategis dalam maks 3 paragraf/poin:\n${summaryText}`,
              },
            ],
          },
        ],
        config: {
          systemInstruction,
          temperature: 0.35,
          maxOutputTokens: 450,
        },
      });
      const candidate = response.text?.trim();
      if (candidate) {
        insight = limitToMaxParagraphs(candidate, 4);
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

export async function handleNodeAiChatRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = req.url || '';
  if (url.startsWith('/api/ai-sales-insight')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    try {
      const raw = await readBody(req);
      const parsed = (raw ? JSON.parse(raw) : {}) as SalesInsightPayload;
      const result = await handleGenerateSalesInsight(parsed);
      sendJson(res, result.status, result.body);
    } catch {
      sendJson(res, 400, { error: 'Payload JSON tidak valid.' });
    }
    return true;
  }

  if (url.startsWith('/api/ai-product-description')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    try {
      const raw = await readBody(req);
      const parsed = (raw ? JSON.parse(raw) : {}) as ProductDescriptionPayload;
      const result = await handleGenerateProductDescription(parsed);
      sendJson(res, result.status, result.body);
    } catch {
      sendJson(res, 400, { error: 'Payload JSON tidak valid.' });
    }
    return true;
  }

  if (!url.startsWith('/api/ai-chat')) {
    return false;
  }

  const remoteIp =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : req.socket.remoteAddress) || 'local';

  if (req.method === 'GET' && url.startsWith('/api/ai-chat/quota')) {
    const parsedUrl = new URL(url, 'http://localhost');
    const clientKey = parsedUrl.searchParams.get('clientKey') || '';
    const safeKey = clientKey ? `${clientKey.slice(0, 80)}::${remoteIp}` : remoteIp;
    sendJson(res, 200, { quota: getQuotaStatus(safeKey) });
    return true;
  }

  if (req.method === 'POST' && url.startsWith('/api/ai-chat/reset')) {
    try {
      const raw = await readBody(req);
      const parsed = (raw ? JSON.parse(raw) : {}) as { clientKey?: string };
      const safeKey =
        parsed.clientKey && parsed.clientKey.trim().length > 3
          ? `${parsed.clientKey.trim().slice(0, 80)}::${remoteIp}`
          : remoteIp;
      serverQuotaStore.delete(safeKey);
      sendJson(res, 200, { quota: getQuotaStatus(safeKey), reset: true });
    } catch {
      sendJson(res, 400, { error: 'Payload reset tidak valid.' });
    }
    return true;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return true;
  }

  try {
    const raw = await readBody(req);
    const parsed = (raw ? JSON.parse(raw) : {}) as AiChatRequestPayload;
    const result = await handleAiChatPayload(parsed, remoteIp);
    sendJson(res, result.status, result.body);
  } catch {
    sendJson(res, 400, { error: 'Payload JSON tidak valid.' });
  }
  return true;
}
