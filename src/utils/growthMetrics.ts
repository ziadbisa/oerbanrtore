export type AdPlatform = 'meta' | 'tiktok' | 'google' | 'other';
export type LandingPageStatus = 'draft' | 'published' | 'archived';
export type AiStrategyActionStatus = 'proposed' | 'adopted' | 'dismissed' | 'completed';
export type FunnelEventName =
  | 'page_view'
  | 'view_content'
  | 'add_to_cart'
  | 'initiate_checkout'
  | 'purchase';

export interface PromoLandingPage {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  badgeLabel: string;
  primaryProductId: string;
  heroImageUrl?: string;
  highlights: string[];
  offerNote?: string;
  ctaLabel: string;
  promoCode?: string;
  pixelConfig: {
    metaPixelId?: string;
    tiktokPixelId?: string;
  };
  status: LandingPageStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdSpendEntry {
  id: string;
  spendDate: string; // YYYY-MM-DD
  landingPageId?: string | null;
  platform: AdPlatform;
  campaignName: string;
  amountSpent: number;
  taxAmount: number;
  impressions: number;
  clicks: number;
  notes?: string;
  createdAt?: string;
}

export interface LpScorecardRow {
  landingPageId: string;
  slug: string;
  title: string;
  status: LandingPageStatus;
  primaryProductId: string;
  pageViews: number;
  checkoutStarts: number;
  totalOrders: number;
  paidOrders: number;
  failedOrders: number;
  cvrPct: number;
  paidRevenueIdr: number;
  totalCogsIdr: number;
  grossProfitIdr: number;
  totalAdSpendIdr: number;
  netContributionProfitIdr: number;
  roas: number;
  poas: number;
}

export interface AiPrescriptiveActionCard {
  title: string;
  priority: 'high' | 'medium';
  target: string;
  expectedImpact: string;
  actionStep: string;
}

export interface StructuredAiSalesDiagnosis {
  descriptive: string;
  diagnostic: string;
  predictive: string;
  prescriptive: AiPrescriptiveActionCard[];
}

export interface AiStrategyLogEntry {
  id: string;
  periodLabel: string;
  focusTopic: string;
  groundedMetrics: Record<string, unknown>;
  diagnosis: StructuredAiSalesDiagnosis & { model?: string; summaryText?: string };
  actionStatus: AiStrategyActionStatus;
  adoptedBy?: string | null;
  outcomeNotes?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface UnitEconomicsSummary {
  paidRevenueIdr: number;
  totalCogsIdr: number;
  grossProfitIdr: number;
  grossMarginPct: number;
  totalAdSpendIdr: number;
  netContributionProfitIdr: number;
  roas: number;
  poas: number;
  cvrPct: number;
}

const VALID_SLUGS_STRIP_REGEX = /[^a-z0-9-]+/g;

export function sanitizeLandingPageSlug(input: string): string {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(VALID_SLUGS_STRIP_REGEX, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

export function buildLandingPageShareUrl(params: {
  origin: string;
  slug: string;
  utmSource?: string;
  utmCampaign?: string;
}): string {
  const cleanOrigin = params.origin.replace(/\/+$/, '');
  const cleanSlug = sanitizeLandingPageSlug(params.slug);
  const url = new URL(`${cleanOrigin}/lp/${cleanSlug}`);
  if (params.utmSource?.trim()) {
    url.searchParams.set('utm_source', params.utmSource.trim().toLowerCase().slice(0, 60));
  }
  if (params.utmCampaign?.trim()) {
    url.searchParams.set('utm_campaign', params.utmCampaign.trim().slice(0, 80));
  }
  return url.toString();
}

export function computeGrossMarginPct(priceIdr: number, costPriceIdr: number): number {
  const price = Math.max(0, Math.round(Number(priceIdr) || 0));
  const cost = Math.max(0, Math.round(Number(costPriceIdr) || 0));
  if (price <= 0) return 0;
  return Number((((price - cost) / price) * 100).toFixed(1));
}

export function computeUnitEconomicsSummary(input: {
  paidRevenueIdr: number;
  totalCogsIdr: number;
  totalAdSpendIdr: number;
  paidOrdersCount?: number;
  pageViews?: number;
}): UnitEconomicsSummary {
  const paidRevenueIdr = Math.max(0, Math.round(Number(input.paidRevenueIdr) || 0));
  const totalCogsIdr = Math.max(0, Math.round(Number(input.totalCogsIdr) || 0));
  const totalAdSpendIdr = Math.max(0, Math.round(Number(input.totalAdSpendIdr) || 0));
  const paidOrdersCount = Math.max(0, Math.round(Number(input.paidOrdersCount) || 0));
  const pageViews = Math.max(0, Math.round(Number(input.pageViews) || 0));

  const grossProfitIdr = paidRevenueIdr - totalCogsIdr;
  const grossMarginPct =
    paidRevenueIdr > 0 ? Number(((grossProfitIdr / paidRevenueIdr) * 100).toFixed(1)) : 0;
  const netContributionProfitIdr = grossProfitIdr - totalAdSpendIdr;
  const roas = totalAdSpendIdr > 0 ? Number((paidRevenueIdr / totalAdSpendIdr).toFixed(2)) : 0;
  const poas = totalAdSpendIdr > 0 ? Number((grossProfitIdr / totalAdSpendIdr).toFixed(2)) : 0;
  const cvrPct = pageViews > 0 ? Number(((paidOrdersCount / pageViews) * 100).toFixed(2)) : 0;

  return {
    paidRevenueIdr,
    totalCogsIdr,
    grossProfitIdr,
    grossMarginPct,
    totalAdSpendIdr,
    netContributionProfitIdr,
    roas,
    poas,
    cvrPct,
  };
}

export function aggregateLpScorecardRows(
  rawRows: Array<{
    landing_page_id: string;
    slug: string;
    landing_page_title: string;
    landing_page_status: string;
    primary_product_id: string;
    page_views?: number | null;
    checkout_starts?: number | null;
    total_orders?: number | null;
    paid_orders?: number | null;
    failed_orders?: number | null;
    paid_revenue_idr?: number | null;
    total_cogs_idr?: number | null;
    total_ad_spend_idr?: number | null;
  }>
): LpScorecardRow[] {
  const byId = new Map<
    string,
    {
      landingPageId: string;
      slug: string;
      title: string;
      status: LandingPageStatus;
      primaryProductId: string;
      pageViews: number;
      checkoutStarts: number;
      totalOrders: number;
      paidOrders: number;
      failedOrders: number;
      paidRevenueIdr: number;
      totalCogsIdr: number;
      totalAdSpendIdr: number;
    }
  >();

  for (const row of rawRows) {
    if (!row?.landing_page_id) continue;
    const status = (
      ['draft', 'published', 'archived'].includes(row.landing_page_status)
        ? row.landing_page_status
        : 'draft'
    ) as LandingPageStatus;

    const current = byId.get(row.landing_page_id) || {
      landingPageId: row.landing_page_id,
      slug: row.slug,
      title: row.landing_page_title,
      status,
      primaryProductId: row.primary_product_id,
      pageViews: 0,
      checkoutStarts: 0,
      totalOrders: 0,
      paidOrders: 0,
      failedOrders: 0,
      paidRevenueIdr: 0,
      totalCogsIdr: 0,
      totalAdSpendIdr: 0,
    };

    current.pageViews += Number(row.page_views || 0);
    current.checkoutStarts += Number(row.checkout_starts || 0);
    current.totalOrders += Number(row.total_orders || 0);
    current.paidOrders += Number(row.paid_orders || 0);
    current.failedOrders += Number(row.failed_orders || 0);
    current.paidRevenueIdr += Number(row.paid_revenue_idr || 0);
    current.totalCogsIdr += Number(row.total_cogs_idr || 0);
    current.totalAdSpendIdr += Number(row.total_ad_spend_idr || 0);
    byId.set(row.landing_page_id, current);
  }

  return Array.from(byId.values())
    .map((item) => {
      const econ = computeUnitEconomicsSummary({
        paidRevenueIdr: item.paidRevenueIdr,
        totalCogsIdr: item.totalCogsIdr,
        totalAdSpendIdr: item.totalAdSpendIdr,
        paidOrdersCount: item.paidOrders,
        pageViews: item.pageViews,
      });
      return {
        ...item,
        cvrPct: econ.cvrPct,
        grossProfitIdr: econ.grossProfitIdr,
        netContributionProfitIdr: econ.netContributionProfitIdr,
        roas: econ.roas,
        poas: econ.poas,
      };
    })
    .sort((a, b) => b.paidRevenueIdr - a.paidRevenueIdr || b.pageViews - a.pageViews);
}

function stripMarkdownNoise(text: unknown, maxLen: number): string {
  return String(text ?? '')
    .replace(/[*#`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function parseStructuredSalesInsight(rawText: string): StructuredAiSalesDiagnosis | null {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;

  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidateJson = fencedMatch ? fencedMatch[1].trim() : trimmed;
  const firstBrace = candidateJson.indexOf('{');
  const lastBrace = candidateJson.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) return null;

  try {
    const parsed = JSON.parse(candidateJson.slice(firstBrace, lastBrace + 1)) as Record<
      string,
      unknown
    >;
    const descriptive = stripMarkdownNoise(parsed.descriptive, 600);
    const diagnostic = stripMarkdownNoise(parsed.diagnostic, 600);
    const predictive = stripMarkdownNoise(parsed.predictive, 600);

    const rawActions = Array.isArray(parsed.prescriptive) ? parsed.prescriptive : [];
    const prescriptive: AiPrescriptiveActionCard[] = rawActions
      .slice(0, 5)
      .map((item) => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const priorityRaw = String(obj.priority || '').toLowerCase();
        return {
          title: stripMarkdownNoise(obj.title, 110),
          priority: (priorityRaw === 'high' ? 'high' : 'medium') as 'high' | 'medium',
          target: stripMarkdownNoise(obj.target, 90) || 'Toko / Katalog',
          expectedImpact: stripMarkdownNoise(obj.expectedImpact || obj.impact, 160),
          actionStep: stripMarkdownNoise(obj.actionStep || obj.step || obj.steps, 260),
        };
      })
      .filter((a) => Boolean(a.title && a.actionStep));

    if (!descriptive && !diagnostic && prescriptive.length === 0) {
      return null;
    }

    return {
      descriptive: descriptive || 'Ringkasan data periode terpilih tersedia pada metrik KPI.',
      diagnostic: diagnostic || 'Tidak ditemukan anomali kritis pada data periode ini.',
      predictive: predictive || 'Pantau tren konversi dan ketersediaan stok dalam 7–14 hari ke depan.',
      prescriptive,
    };
  } catch {
    return null;
  }
}

export function formatStructuredDiagnosisAsText(diagnosis: StructuredAiSalesDiagnosis): string {
  const lines = [
    `1. RINGKASAN KINERJA (DESCRIPTIVE): ${diagnosis.descriptive}`,
    `2. DIAGNOSIS AKAR MASALAH (DIAGNOSTIC): ${diagnosis.diagnostic}`,
    `3. PROYEKSI 7-14 HARI (PREDICTIVE): ${diagnosis.predictive}`,
  ];
  if (diagnosis.prescriptive.length > 0) {
    lines.push('4. REKOMENDASI AKSI (PRESCRIPTIVE):');
    diagnosis.prescriptive.forEach((act, idx) => {
      lines.push(
        `   ${idx + 1}) [${act.priority.toUpperCase()}] ${act.title} (${act.target}) — ${act.actionStep}${
          act.expectedImpact ? ` | Estimasi Dampak: ${act.expectedImpact}` : ''
        }`
      );
    });
  }
  return lines.join('\n\n');
}
