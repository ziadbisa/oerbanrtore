import { supabase } from '../lib/supabase';
import {
  type AdPlatform,
  type AdSpendEntry,
  type AiStrategyActionStatus,
  type AiStrategyLogEntry,
  type FunnelEventName,
  type LandingPageStatus,
  type LpScorecardRow,
  type PromoLandingPage,
  aggregateLpScorecardRows,
  sanitizeLandingPageSlug,
} from '../utils/growthMetrics';

const LP_ATTRIBUTION_STORAGE_KEY = 'oerbanstore_lp_attribution_v1';
const LP_SESSION_STORAGE_KEY = 'oerbanstore_lp_session_v1';

export interface StoredLpAttribution {
  landingPageSlug: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  capturedAt: number;
}

export function getOrCreateFunnelSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(LP_SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) return existing;
    const generated = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(LP_SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `sess_${Date.now().toString(36)}`;
  }
}

export function saveLpAttribution(attr: Omit<StoredLpAttribution, 'capturedAt'>): void {
  try {
    const cleanSlug = sanitizeLandingPageSlug(attr.landingPageSlug);
    if (!cleanSlug) return;
    const record: StoredLpAttribution = {
      landingPageSlug: cleanSlug,
      utmSource: attr.utmSource?.trim().slice(0, 80) || undefined,
      utmMedium: attr.utmMedium?.trim().slice(0, 80) || undefined,
      utmCampaign: attr.utmCampaign?.trim().slice(0, 120) || undefined,
      utmContent: attr.utmContent?.trim().slice(0, 120) || undefined,
      capturedAt: Date.now(),
    };
    window.sessionStorage.setItem(LP_ATTRIBUTION_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
}

export function loadLpAttribution(): StoredLpAttribution | null {
  try {
    const raw = window.sessionStorage.getItem(LP_ATTRIBUTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLpAttribution>;
    if (!parsed?.landingPageSlug || !parsed.capturedAt) return null;
    // Expire attribution after 24 hours
    if (Date.now() - Number(parsed.capturedAt) > 24 * 60 * 60 * 1000) {
      window.sessionStorage.removeItem(LP_ATTRIBUTION_STORAGE_KEY);
      return null;
    }
    return parsed as StoredLpAttribution;
  } catch {
    return null;
  }
}

export function clearLpAttribution(): void {
  try {
    window.sessionStorage.removeItem(LP_ATTRIBUTION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function trackLpFunnelEvent(params: {
  landingPageSlug: string;
  eventName: FunnelEventName;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
}): void {
  const cleanSlug = sanitizeLandingPageSlug(params.landingPageSlug);
  if (!cleanSlug || typeof window === 'undefined') return;
  const deviceType = window.innerWidth < 768 ? 'mobile' : 'desktop';
  const payload = {
    action: 'track-funnel',
    landingPageSlug: cleanSlug,
    sessionId: getOrCreateFunnelSessionId(),
    eventName: params.eventName,
    utmSource: params.utmSource || undefined,
    utmMedium: params.utmMedium || undefined,
    utmCampaign: params.utmCampaign || undefined,
    utmContent: params.utmContent || undefined,
    deviceType,
  };

  fetch('/api/ops?action=track-funnel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {});
}

export async function attachOrderAttributionRpc(params: {
  orderId: string;
  landingPageSlug?: string;
  utmSource?: string;
  utmCampaign?: string;
}): Promise<boolean> {
  if (!supabase || !params.orderId) return false;
  try {
    const { data, error } = await supabase.rpc('attach_order_attribution', {
      p_order_id: params.orderId,
      p_landing_page_slug: params.landingPageSlug || null,
      p_utm_source: params.utmSource || null,
      p_utm_campaign: params.utmCampaign || null,
    });
    if (error) return false;
    return Boolean(data);
  } catch {
    return false;
  }
}

interface DbLandingPageRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  badge_label: string | null;
  primary_product_id: string;
  hero_image_url: string | null;
  highlights: unknown;
  offer_note: string | null;
  cta_label: string | null;
  promo_code: string | null;
  pixel_config: unknown;
  status: LandingPageStatus;
  created_at?: string;
  updated_at?: string;
}

function mapDbLandingPage(row: DbLandingPageRow): PromoLandingPage {
  const highlights = Array.isArray(row.highlights)
    ? row.highlights.map((h) => String(h || '').trim()).filter(Boolean)
    : [];
  const rawPixel =
    row.pixel_config && typeof row.pixel_config === 'object'
      ? (row.pixel_config as Record<string, unknown>)
      : {};

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle || '',
    badgeLabel: row.badge_label || 'PROMO EKSKLUSIF',
    primaryProductId: row.primary_product_id,
    heroImageUrl: row.hero_image_url || undefined,
    highlights,
    offerNote: row.offer_note || undefined,
    ctaLabel: row.cta_label || 'Beli Sekarang — Checkout Instan',
    promoCode: row.promo_code || undefined,
    pixelConfig: {
      metaPixelId:
        typeof rawPixel.metaPixelId === 'string' && rawPixel.metaPixelId.trim()
          ? rawPixel.metaPixelId.trim()
          : undefined,
      tiktokPixelId:
        typeof rawPixel.tiktokPixelId === 'string' && rawPixel.tiktokPixelId.trim()
          ? rawPixel.tiktokPixelId.trim()
          : undefined,
    },
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function fetchPublishedLandingPageBySlug(
  slug: string
): Promise<PromoLandingPage | null> {
  const cleanSlug = sanitizeLandingPageSlug(slug);
  if (!supabase || !cleanSlug) return null;
  const { data, error } = await supabase
    .from('landing_pages')
    .select('*')
    .eq('slug', cleanSlug)
    .maybeSingle();
  if (error || !data) return null;
  return mapDbLandingPage(data as DbLandingPageRow);
}

export async function fetchAllLandingPagesAdmin(): Promise<{
  pages: PromoLandingPage[];
  migrationReady: boolean;
}> {
  if (!supabase) return { pages: [], migrationReady: false };
  const { data, error } = await supabase
    .from('landing_pages')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) {
    return { pages: [], migrationReady: false };
  }
  return {
    pages: (data as DbLandingPageRow[]).map(mapDbLandingPage),
    migrationReady: true,
  };
}

export async function upsertLandingPageAdmin(payload: {
  id?: string;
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
  metaPixelId?: string;
  tiktokPixelId?: string;
  status: LandingPageStatus;
}): Promise<PromoLandingPage> {
  if (!supabase) throw new Error('Supabase belum terkonfigurasi.');
  const cleanSlug = sanitizeLandingPageSlug(payload.slug);
  if (!cleanSlug || cleanSlug.length < 2) {
    throw new Error('Slug landing page tidak valid (gunakan huruf kecil, angka, dan tanda hubung).');
  }
  const record = {
    ...(payload.id ? { id: payload.id } : {}),
    slug: cleanSlug,
    title: payload.title.trim(),
    subtitle: payload.subtitle.trim(),
    badge_label: payload.badgeLabel.trim() || 'PROMO EKSKLUSIF',
    primary_product_id: payload.primaryProductId.trim(),
    hero_image_url: payload.heroImageUrl?.trim() || null,
    highlights: payload.highlights.map((h) => h.trim()).filter(Boolean),
    offer_note: payload.offerNote?.trim() || null,
    cta_label: payload.ctaLabel.trim() || 'Beli Sekarang — Checkout Instan',
    promo_code: payload.promoCode?.trim().toUpperCase() || null,
    pixel_config: {
      ...(payload.metaPixelId?.trim() ? { metaPixelId: payload.metaPixelId.trim() } : {}),
      ...(payload.tiktokPixelId?.trim() ? { tiktokPixelId: payload.tiktokPixelId.trim() } : {}),
    },
    status: payload.status,
  };

  const { data, error } = await supabase
    .from('landing_pages')
    .upsert(record, { onConflict: payload.id ? 'id' : 'slug' })
    .select('*')
    .single();
  if (error || !data) {
    throw new Error(error?.message || 'Gagal menyimpan landing page.');
  }
  return mapDbLandingPage(data as DbLandingPageRow);
}

export async function deleteLandingPageAdmin(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase belum terkonfigurasi.');
  const { error } = await supabase.from('landing_pages').delete().eq('id', id);
  if (error) throw new Error(error.message || 'Gagal menghapus landing page.');
}

export async function fetchLpScorecardAdmin(): Promise<LpScorecardRow[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('vw_lp_unit_economics_daily_idr')
    .select(
      'landing_page_id, slug, landing_page_title, landing_page_status, primary_product_id, page_views, checkout_starts, total_orders, paid_orders, failed_orders, paid_revenue_idr, total_cogs_idr, total_ad_spend_idr'
    )
    .limit(500);
  if (error || !data) return [];
  return aggregateLpScorecardRows(data);
}

interface DbAdSpendRow {
  id: string;
  spend_date: string;
  landing_page_id: string | null;
  platform: AdPlatform;
  campaign_name: string | null;
  amount_spent: number;
  tax_amount: number;
  impressions: number;
  clicks: number;
  notes: string | null;
  created_at?: string;
}

export async function fetchAdSpendsAdmin(): Promise<{
  entries: AdSpendEntry[];
  migrationReady: boolean;
}> {
  if (!supabase) return { entries: [], migrationReady: false };
  const { data, error } = await supabase
    .from('ad_spends')
    .select('*')
    .order('spend_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) return { entries: [], migrationReady: false };
  return {
    entries: (data as DbAdSpendRow[]).map((r) => ({
      id: r.id,
      spendDate: r.spend_date,
      landingPageId: r.landing_page_id,
      platform: r.platform,
      campaignName: r.campaign_name || '',
      amountSpent: Number(r.amount_spent || 0),
      taxAmount: Number(r.tax_amount || 0),
      impressions: Number(r.impressions || 0),
      clicks: Number(r.clicks || 0),
      notes: r.notes || undefined,
      createdAt: r.created_at,
    })),
    migrationReady: true,
  };
}

export async function createAdSpendAdmin(payload: {
  spendDate: string;
  landingPageId?: string | null;
  platform: AdPlatform;
  campaignName: string;
  amountSpent: number;
  taxAmount?: number;
  impressions?: number;
  clicks?: number;
  notes?: string;
}): Promise<void> {
  if (!supabase) throw new Error('Supabase belum terkonfigurasi.');
  const { error } = await supabase.from('ad_spends').insert({
    spend_date: payload.spendDate,
    landing_page_id: payload.landingPageId || null,
    platform: payload.platform,
    campaign_name: payload.campaignName.trim(),
    amount_spent: Math.max(0, Math.round(Number(payload.amountSpent) || 0)),
    tax_amount: Math.max(0, Math.round(Number(payload.taxAmount) || 0)),
    impressions: Math.max(0, Math.round(Number(payload.impressions) || 0)),
    clicks: Math.max(0, Math.round(Number(payload.clicks) || 0)),
    notes: payload.notes?.trim() || null,
  });
  if (error) throw new Error(error.message || 'Gagal mencatat biaya iklan.');
}

export async function deleteAdSpendAdmin(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase belum terkonfigurasi.');
  const { error } = await supabase.from('ad_spends').delete().eq('id', id);
  if (error) throw new Error(error.message || 'Gagal menghapus catatan iklan.');
}

interface DbAiStrategyLogRow {
  id: string;
  period_label: string;
  focus_topic: string;
  grounded_metrics_json: Record<string, unknown>;
  ai_diagnosis: AiStrategyLogEntry['diagnosis'];
  action_status: AiStrategyActionStatus;
  adopted_by: string | null;
  outcome_notes: string | null;
  created_at: string;
  updated_at?: string;
}

export async function fetchAiStrategyLogsAdmin(): Promise<AiStrategyLogEntry[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('ai_strategy_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(12);
  if (error || !data) return [];
  return (data as DbAiStrategyLogRow[]).map((r) => ({
    id: r.id,
    periodLabel: r.period_label,
    focusTopic: r.focus_topic,
    groundedMetrics: r.grounded_metrics_json || {},
    diagnosis: r.ai_diagnosis || {
      descriptive: '',
      diagnostic: '',
      predictive: '',
      prescriptive: [],
    },
    actionStatus: r.action_status,
    adoptedBy: r.adopted_by,
    outcomeNotes: r.outcome_notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function updateAiStrategyStatusAdmin(
  id: string,
  actionStatus: AiStrategyActionStatus,
  outcomeNotes?: string
): Promise<void> {
  if (!supabase) throw new Error('Supabase belum terkonfigurasi.');
  const { data: userData } = await supabase.auth.getUser();
  const { error } = await supabase
    .from('ai_strategy_logs')
    .update({
      action_status: actionStatus,
      adopted_by: actionStatus === 'adopted' || actionStatus === 'completed' ? userData.user?.id || null : null,
      ...(outcomeNotes !== undefined ? { outcome_notes: outcomeNotes.trim() || null } : {}),
    })
    .eq('id', id);
  if (error) throw new Error(error.message || 'Gagal memperbarui status strategi AI.');
}
