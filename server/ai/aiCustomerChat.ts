import { GoogleGenAI } from '@google/genai';
import type { IncomingMessage } from 'node:http';
import {
  AI_CHAT_MAX_MESSAGES,
  consumeQuotaWindow,
  evaluateQuotaWindow,
  extractHeightWeightFromMessage,
  formatCleanChatReply,
  formatResetCountdown,
} from '../../src/utils/aiChatUtils.ts';
import type { GarmentSize } from '../../src/types.ts';
import { validateSameOriginBrowserRequest } from '../httpUtils.ts';
import {
  type AiChatRequestPayload,
  type AiChatSuccessResult,
  type CatalogPromptItem,
  FREE_TIER_MODELS,
  IP_CHAT_MULTIPLIER,
  calculateStoreSizeFromTbBb,
  getQuotaStatus,
  pruneQuotaStore,
  resolveAuthenticatedUserIdFromReq,
  resolveAuthoritativeCatalog,
  resolveGeminiApiKey,
  serverQuotaStore,
  tryPersistentRateCheck,
  tryPersistentRateLimit,
} from './aiShared.ts';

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
- Bantu rekomendasi produk lintas kategori (Baju, Celana, Sepatu, Aksesori, Skincare, Parfum, Tools), styling outfit, cek ketersediaan produk/stok, hitung rekomendasi ukuran pakaian dari BB/TB, serta info belanja di OerbanStore (checkout, transfer manual BCA/Mandiri/QRIS/GoPay/ShopeePay + upload bukti transfer atau pembayaran otomatis saat aktif dengan batas bayar 1 jam, invoice PDF, gratis ongkir reguler minimal Rp 500.000, garansi tukar size 7 hari untuk pakaian, kode promo aktif misalnya OERBAN10 / URBAN10 jika berlaku).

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

export async function handleAiChatPayload(
  payload: AiChatRequestPayload,
  fallbackIpKey: string = 'guest:local',
  req?: IncomingMessage,
  options?: { testActorUserId?: string }
): Promise<{
  status: number;
  body: AiChatSuccessResult | { error: string; quota?: ReturnType<typeof getQuotaStatus> };
}> {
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
