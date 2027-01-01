import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import { limitToMaxParagraphs } from '../../src/utils/aiChatUtils.ts';
import {
  type StructuredAiSalesDiagnosis,
  aggregateLpScorecardRows,
  computeUnitEconomicsSummary,
  formatStructuredDiagnosisAsText,
  parseStructuredSalesInsight,
} from '../../src/utils/growthMetrics.ts';
import type { GarmentSize, Product } from '../../src/types.ts';
import { resolveEnvValue } from '../httpUtils.ts';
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
  totalCogsIdr?: number;
  totalAdSpendIdr?: number;
  grossProfitIdr?: number;
  netContributionProfitIdr?: number;
  roas?: number;
  poas?: number;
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

function getGrowthServiceClient() {
  const url = resolveEnvValue(['SUPABASE_URL', 'supabase_project_url', 'VITE_SUPABASE_URL']);
  const serviceKey = resolveEnvValue(['SUPABASE_SERVICE_ROLE_KEY']);
  if (!url || !serviceKey || serviceKey.includes('YOUR_SUPABASE_SERVICE_ROLE_KEY')) {
    return null;
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function sanitizeSalesInsightPayload(payload: SalesInsightPayload) {
  const cleanStr = (v: unknown, max = 120) => String(v ?? '').trim().slice(0, max);
  const cleanNum = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

  const paidRevenue = cleanNum(payload.paidRevenue);
  const totalCogsIdr = cleanNum(payload.totalCogsIdr);
  const totalAdSpendIdr = cleanNum(payload.totalAdSpendIdr);
  const econ = computeUnitEconomicsSummary({
    paidRevenueIdr: paidRevenue,
    totalCogsIdr,
    totalAdSpendIdr,
    paidOrdersCount: cleanNum(payload.paidOrdersCount),
  });

  return {
    periodLabel: cleanStr(payload.periodLabel, 60) || '30 Hari',
    focusTopic: cleanStr(payload.focusTopic, 80) || 'Kondisi bisnis menyeluruh',
    paidRevenue,
    totalCogsIdr,
    totalAdSpendIdr,
    grossProfitIdr: econ.grossProfitIdr,
    grossMarginPct: econ.grossMarginPct,
    netContributionProfitIdr: econ.netContributionProfitIdr,
    roas: econ.roas,
    poas: econ.poas,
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

export async function handleGenerateSalesInsight(payload: SalesInsightPayload): Promise<{
  status: number;
  body:
    | {
        insight: string;
        structured: StructuredAiSalesDiagnosis | null;
        strategyLogId: string | null;
        model: string;
      }
    | { error: string };
}> {
  const apiKey = resolveGeminiApiKey(['ADMIN_GEMINI_API_KEY', 'GEMINI_API_KEY']);
  if (!apiKey) {
    return {
      status: 503,
      body: { error: 'ADMIN_GEMINI_API_KEY belum terpasang di environment server (.env).' },
    };
  }

  const safePayload = sanitizeSalesInsightPayload(payload);
  const serviceClient = getGrowthServiceClient();

  // Pull grounded non-PII Landing Page Unit Economics from PostgreSQL view (if migration 021 applied)
  let lpScorecard: ReturnType<typeof aggregateLpScorecardRows> = [];
  if (serviceClient) {
    try {
      const { data: viewRows } = await serviceClient
        .from('vw_lp_unit_economics_daily_idr')
        .select(
          'landing_page_id, slug, landing_page_title, landing_page_status, primary_product_id, page_views, checkout_starts, total_orders, paid_orders, failed_orders, paid_revenue_idr, total_cogs_idr, total_ad_spend_idr'
        )
        .limit(300);
      if (Array.isArray(viewRows) && viewRows.length > 0) {
        lpScorecard = aggregateLpScorecardRows(viewRows).slice(0, 8);
      }
    } catch {
      // Graceful fallback when migration 021 has not yet been run
    }
  }

  const groundedContext = {
    ...safePayload,
    currency: 'IDR',
    landingPageUnitEconomics: lpScorecard.map((lp) => ({
      slug: lp.slug,
      title: lp.title,
      pageViews: lp.pageViews,
      paidOrders: lp.paidOrders,
      cvrPct: lp.cvrPct,
      paidRevenueIdr: lp.paidRevenueIdr,
      totalCogsIdr: lp.totalCogsIdr,
      totalAdSpendIdr: lp.totalAdSpendIdr,
      netContributionProfitIdr: lp.netContributionProfitIdr,
      roas: lp.roas,
      poas: lp.poas,
    })),
  };

  const systemInstruction = `Anda adalah Deterministic-First Retail & Growth Business Analyst untuk OerbanStore (Multi-Category Lifestyle Store Indonesia, mata uang IDR).

TUGAS:
Analisis DATA TERVERIFIKASI (SQL & metrik laporan nyata, bebas PII) dan kembalikan HANYA JSON valid dengan 4 pilar analisis bisnis:
{
  "descriptive": "2-3 kalimat ringkasan fakta angka omzet, HPP, profit bersih, ad spend/ROAS, dan produk terkuat.",
  "diagnostic": "2-3 kalimat diagnosis akar masalah pada margin, konversi, order gagal/expired, stok menipis, atau performa landing page.",
  "predictive": "2-3 kalimat proyeksi risiko dan peluang 7-14 hari ke depan berdasarkan tren stok & performa sekarang.",
  "prescriptive": [
    {
      "title": "Judul singkat aksi strategis",
      "priority": "high" | "medium",
      "target": "Produk / LP / Promo / Stok / Iklan spesifik",
      "expectedImpact": "Estimasi dampak konkret (tanpa mengarang angka palsu)",
      "actionStep": "Langkah eksekusi praktis yang bisa langsung dilakukan admin hari ini"
    }
  ]
}

ATURAN MUTLAK:
1. Gunakan HANYA angka, produk, dan slug landing page yang ada di DATA INPUT. DILARANG mengarang angka, persentase, atau produk fiktif.
2. Semua nominal dalam Rupiah (IDR). Jika HPP (totalCogsIdr) atau Ad Spend masih 0, catat secara jujur agar admin melengkapi HPP/Ad Spend.
3. Berikan tepat 3-4 item pada array "prescriptive".
4. Kembalikan JSON murni valid tanpa markdown, tanpa simbol bintang (*), pagar (#), atau backtick.`;

  const summaryText = JSON.stringify(groundedContext, null, 2);
  const ai = new GoogleGenAI({ apiKey });
  let structured: StructuredAiSalesDiagnosis | null = null;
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
                text: `Susun diagnosis bisnis 4 pilar dalam format JSON (fokus: ${safePayload.focusTopic}) dari data terverifikasi berikut:\n${summaryText}`,
              },
            ],
          },
        ],
        config: {
          systemInstruction,
          temperature: 0.2,
          maxOutputTokens: 1100,
          responseMimeType: 'application/json',
        },
      });
      const candidate = response.text?.trim();
      if (candidate) {
        const parsed = parseStructuredSalesInsight(candidate);
        if (parsed) {
          structured = parsed;
          insight = formatStructuredDiagnosisAsText(parsed);
        } else {
          insight = limitToMaxParagraphs(candidate, 6);
        }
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

  // Persist Closed-Loop AI Strategy Log to PostgreSQL (best-effort if migration 021 applied)
  let strategyLogId: string | null = null;
  if (serviceClient) {
    try {
      const { data: inserted } = await serviceClient
        .from('ai_strategy_logs')
        .insert({
          period_label: safePayload.periodLabel,
          focus_topic: safePayload.focusTopic,
          grounded_metrics_json: groundedContext,
          ai_diagnosis: {
            ...(structured || {
              descriptive: insight,
              diagnostic: '',
              predictive: '',
              prescriptive: [],
            }),
            summaryText: insight,
            model: usedModel,
          },
          action_status: 'proposed',
        })
        .select('id')
        .single();
      if (inserted?.id) {
        strategyLogId = String(inserted.id);
      }
    } catch {
      // Graceful fallback before migration 021 is executed
    }
  }

  return { status: 200, body: { insight, structured, strategyLogId, model: usedModel } };
}
