import { GoogleGenAI } from '@google/genai';
import { limitToMaxParagraphs } from '../../src/utils/aiChatUtils.ts';
import type { GarmentSize, Product } from '../../src/types.ts';
import { FREE_TIER_MODELS, cleanSingleLine, resolveGeminiApiKey } from './aiShared.ts';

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

  const systemInstruction = `Anda adalah Senior Lifestyle & Fashion Copywriter untuk OerbanStore, multi-category lifestyle store Indonesia untuk Gen Z & milenial usia 18-30 tahun.

TUGAS:
Tulis deskripsi produk yang menarik, persuasif, dan profesional berdasarkan DATA INPUT ADMIN.

ATURAN MUTLAK:
1. DILARANG KERAS mengarang atau menambahkan detail fiktif di luar DATA INPUT ADMIN (dilarang mengarang klaim anti-air/waterproof, jenis resleting YKK, saku rahasia, jahitan rantai, sertifikat, promo, atau keunggulan apa pun yang tidak tertulis di input).
2. Panjang deskripsi MAKSIMAL 3 PARAGRAF singkat (pisahkan antar paragraf dengan 1 baris kosong). Jangan terlalu panjang.
   - Paragraf 1: Hook & daya tarik utama produk berdasarkan nama, kategori, dan siluet/fit-nya.
   - Paragraf 2: Keunggulan nyata dari Material / Fabric Spec, pilihan warna, serta kenyamanan ukuran/potongan.
   - Paragraf 3: Ajakan styling/pemakaian harian yang relevan dan singkat untuk mendorong pembelian.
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
        contents: [
          {
            role: 'user',
            parts: [{ text: `Buat deskripsi produk maksimal 3 paragraf dari data berikut:\n${promptData}` }],
          },
        ],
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

  const systemInstruction = `Anda adalah Business & Retail Analyst untuk OerbanStore, multi-category lifestyle store Gen Z di Indonesia.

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
