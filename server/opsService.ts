import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  type LiveCourierRateOption,
  calculateRegionalShippingQuote,
  estimatePackageWeightGrams,
} from '../src/utils/shippingZones.ts';
import {
  extractClientIp,
  readJsonBodyWithLimit,
  resolveEnvValue,
  sendJson,
  validateSameOriginBrowserRequest,
} from './httpUtils.ts';
import {
  type OrderNotificationEventType,
  dispatchOrderNotification,
} from './notificationService.ts';
import {
  handleUrbanIngest,
  handleUrbanRecommendations,
  handleUrbanSynthesize,
} from './urbanPipelineService.ts';
import {
  type FunnelEventName,
  sanitizeLandingPageSlug,
} from '../src/utils/growthMetrics.ts';
import type { UrbanPillar } from '../src/utils/urbanCuration.ts';

const BITESHIP_TIMEOUT_MS = 6000;
const BITESHIP_CACHE_TTL_MS = 10 * 60 * 1000;
const BITESHIP_CACHE_MAX_ENTRIES = 200;
const ERROR_ALERT_TIMEOUT_MS = 4000;
const ERROR_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const ERROR_RATE_LIMIT_MAX_PER_IP = 20;
const FUNNEL_RATE_LIMIT_WINDOW_MS = 60 * 1000;
const FUNNEL_RATE_LIMIT_MAX_PER_IP = 40;
const ALLOWED_FUNNEL_EVENTS = new Set<FunnelEventName>([
  'page_view',
  'view_content',
  'add_to_cart',
  'initiate_checkout',
  'purchase',
]);

const errorRateBuckets = new Map<string, { windowStart: number; count: number }>();
const funnelRateBuckets = new Map<string, { windowStart: number; count: number }>();
const biteshipRatesCache = new Map<
  string,
  { expiresAt: number; rates: LiveCourierRateOption[] }
>();

function getSupabasePublicCreds(): { url: string; anonKey: string } | null {
  const url = resolveEnvValue(['SUPABASE_URL', 'supabase_project_url', 'VITE_SUPABASE_URL']);
  const anonKey = resolveEnvValue([
    'supabase_publishable_key',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'VITE_SUPABASE_ANON_KEY',
  ]);
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

function getSupabaseServiceClient() {
  const url = resolveEnvValue(['SUPABASE_URL', 'supabase_project_url', 'VITE_SUPABASE_URL']);
  const serviceKey = resolveEnvValue(['SUPABASE_SERVICE_ROLE_KEY']);
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function extractBearerToken(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw) return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

async function verifyAdminBearer(
  req: IncomingMessage
): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  const token = extractBearerToken(req);
  if (!token) {
    return { ok: false, status: 401, error: 'Autentikasi admin diperlukan.' };
  }
  const creds = getSupabasePublicCreds();
  if (!creds) {
    return { ok: false, status: 503, error: 'Konfigurasi Supabase belum aktif.' };
  }

  try {
    const userClient = createClient(creds.url, creds.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser(token);
    if (userErr || !userData?.user) {
      return { ok: false, status: 401, error: 'Sesi login admin tidak valid atau kedaluwarsa.' };
    }
    const { data: profile, error: profErr } = await userClient
      .from('profiles')
      .select('role')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (profErr || !profile || profile.role !== 'admin') {
      return { ok: false, status: 403, error: 'Akses ditolak. Khusus akun Admin.' };
    }
    return { ok: true, userId: userData.user.id };
  } catch {
    return { ok: false, status: 503, error: 'Gagal memverifikasi otorisasi admin.' };
  }
}

export function sanitizeErrorText(input: unknown, maxLen: number): string {
  const raw = typeof input === 'string' ? input : '';
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]')
    .replace(/(\+?62|0)8[0-9]{7,12}/g, '[PHONE]')
    .trim()
    .slice(0, maxLen);
}

export function parseSentryDsn(dsn: string): {
  envelopeUrl: string;
  publicKey: string;
} | null {
  try {
    const parsed = new URL(dsn.trim());
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    if (!publicKey || !projectId || !/^\d+$/.test(projectId)) return null;
    return {
      envelopeUrl: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
      publicKey,
    };
  } catch {
    return null;
  }
}

function checkErrorReportRateLimit(ip: string, now = Date.now()): boolean {
  if (errorRateBuckets.size > 500) {
    for (const [k, v] of errorRateBuckets.entries()) {
      if (now - v.windowStart > ERROR_RATE_LIMIT_WINDOW_MS) {
        errorRateBuckets.delete(k);
      }
    }
  }
  const existing = errorRateBuckets.get(ip);
  if (!existing || now - existing.windowStart >= ERROR_RATE_LIMIT_WINDOW_MS) {
    errorRateBuckets.set(ip, { windowStart: now, count: 1 });
    return true;
  }
  if (existing.count >= ERROR_RATE_LIMIT_MAX_PER_IP) {
    return false;
  }
  existing.count += 1;
  return true;
}

export interface ShippingRatesPayload {
  province?: string;
  city?: string;
  postalCode?: string;
  subtotal?: number;
  itemCount?: number;
  regulerBaseCost?: number;
  instantBaseCost?: number;
  freeShippingMinSubtotal?: number;
}

interface BiteshipPricingEntry {
  company?: string;
  courier_name?: string;
  courier_service_name?: string;
  service_type?: string;
  price?: number;
  duration?: string;
}

async function fetchBiteshipLiveRates(params: {
  destinationPostalCode: string;
  weightGrams: number;
  subtotal: number;
}): Promise<LiveCourierRateOption[]> {
  const apiKey = resolveEnvValue(['BITESHIP_API_KEY']);
  if (!apiKey || !/^\d{5}$/.test(params.destinationPostalCode)) {
    return [];
  }

  const originPostalCode = resolveEnvValue(['BITESHIP_ORIGIN_POSTAL_CODE']) || '12190';
  const couriers = resolveEnvValue(['BITESHIP_COURIERS']) || 'jne,jnt,sicepat,anteraja,gosend,grab';
  const billableKg = Math.max(1, Math.ceil(Math.max(300, params.weightGrams || 350) / 1000));
  const cacheKey = `${originPostalCode}:${params.destinationPostalCode}:${billableKg}:${couriers}`;
  const now = Date.now();
  const cached = biteshipRatesCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.rates;
  }

  try {
    const res = await fetch('https://api.biteship.com/v1/rates/couriers', {
      method: 'POST',
      headers: {
        Authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        origin_postal_code: Number(originPostalCode),
        destination_postal_code: Number(params.destinationPostalCode),
        couriers,
        items: [
          {
            name: 'OerbanStore Package',
            value: Math.max(10000, Math.round(params.subtotal || 100000)),
            weight: Math.max(300, Math.round(params.weightGrams || 350)),
            quantity: 1,
          },
        ],
      }),
      signal: AbortSignal.timeout(BITESHIP_TIMEOUT_MS),
    });

    if (!res.ok) return [];
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      pricing?: BiteshipPricingEntry[];
    };
    if (!Array.isArray(data.pricing)) return [];

    const rates = data.pricing
      .filter((p) => typeof p.price === 'number' && p.price > 0)
      .map((p): LiveCourierRateOption => {
        const company = String(p.company || '').toLowerCase();
        const isInstant =
          company === 'gosend' ||
          company === 'grab' ||
          /instant|same\s*day/i.test(String(p.courier_service_name || p.service_type || ''));
        return {
          courierCode: company || 'courier',
          courierName: String(p.courier_name || company.toUpperCase()),
          serviceName: String(p.courier_service_name || 'Reguler'),
          serviceType: isInstant ? 'instant' : 'reguler',
          price: Math.round(Number(p.price)),
          estimatedDays: String(p.duration || (isInstant ? 'Hari yang sama' : '2–4 hari')),
        };
      })
      .sort((a, b) => a.price - b.price)
      .slice(0, 8);

    if (biteshipRatesCache.size >= BITESHIP_CACHE_MAX_ENTRIES) {
      const oldestKey = biteshipRatesCache.keys().next().value;
      if (oldestKey) biteshipRatesCache.delete(oldestKey);
    }
    biteshipRatesCache.set(cacheKey, { expiresAt: now + BITESHIP_CACHE_TTL_MS, rates });
    return rates;
  } catch {
    return [];
  }
}

export async function handleShippingRatesPayload(payload: ShippingRatesPayload) {
  const quote = calculateRegionalShippingQuote({
    province: payload.province,
    city: payload.city,
    subtotal: Number(payload.subtotal) || 0,
    itemCount: Number(payload.itemCount) || 1,
    regulerBaseCost: payload.regulerBaseCost,
    instantBaseCost: payload.instantBaseCost,
    freeShippingMinSubtotal: payload.freeShippingMinSubtotal,
  });

  const cleanPostal = String(payload.postalCode || '').trim();
  const weightGrams = estimatePackageWeightGrams(Number(payload.itemCount) || 1);
  const liveRates = await fetchBiteshipLiveRates({
    destinationPostalCode: cleanPostal,
    weightGrams,
    subtotal: Number(payload.subtotal) || 0,
  });

  return {
    status: 200,
    body: {
      quote,
      liveRates,
      biteshipConfigured: Boolean(resolveEnvValue(['BITESHIP_API_KEY'])),
    },
  };
}

export interface ErrorReportPayload {
  source?: string;
  level?: 'error' | 'warning';
  message?: string;
  stack?: string;
  route?: string;
  userAgent?: string;
  release?: string;
}

export async function handleErrorReportPayload(req: IncomingMessage, payload: ErrorReportPayload) {
  const ip = extractClientIp(req);
  if (!checkErrorReportRateLimit(ip)) {
    return { status: 429, body: { error: 'Terlalu banyak laporan error. Coba sebentar lagi.' } };
  }

  const message = sanitizeErrorText(payload.message, 500);
  if (!message) {
    return { status: 400, body: { error: 'Pesan error wajib diisi.' } };
  }

  const record = {
    source: sanitizeErrorText(payload.source || 'frontend', 40) || 'frontend',
    level: payload.level === 'warning' ? 'warning' : 'error',
    message,
    stack: sanitizeErrorText(payload.stack, 3000) || null,
    route: sanitizeErrorText(payload.route, 300) || null,
    user_agent: sanitizeErrorText(payload.userAgent || req.headers['user-agent'], 300) || null,
    release: sanitizeErrorText(payload.release, 60) || null,
  };

  console.error(`[OerbanStore Monitor][${record.source}] ${record.route || '/'}: ${record.message}`);

  const tasks: Promise<unknown>[] = [];

  const serviceClient = getSupabaseServiceClient();
  if (serviceClient) {
    tasks.push(
      Promise.resolve(serviceClient.from('app_error_logs').insert(record)).catch(() => {})
    );
  }

  const webhookUrl = resolveEnvValue(['ERROR_ALERT_WEBHOOK_URL']);
  if (webhookUrl && /^https:\/\//i.test(webhookUrl)) {
    const alertText = `[OerbanStore ${record.level.toUpperCase()}] (${record.source}) ${record.route || '/'}\n${record.message}`;
    tasks.push(
      fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: alertText, text: alertText }),
        signal: AbortSignal.timeout(ERROR_ALERT_TIMEOUT_MS),
      }).catch(() => {})
    );
  }

  const sentryDsn = resolveEnvValue(['SENTRY_DSN']);
  if (sentryDsn) {
    const parsed = parseSentryDsn(sentryDsn);
    if (parsed) {
      const eventId = (
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}0000000000000000000`
      )
        .replace(/-/g, '')
        .slice(0, 32);
      const envelopeHeader = JSON.stringify({
        event_id: eventId,
        sent_at: new Date().toISOString(),
        dsn: sentryDsn,
      });
      const itemHeader = JSON.stringify({ type: 'event' });
      const eventBody = JSON.stringify({
        event_id: eventId,
        level: record.level,
        platform: 'javascript',
        message: record.message,
        tags: { source: record.source, route: record.route || '/' },
        extra: { stack: record.stack, userAgent: record.user_agent },
      });
      tasks.push(
        fetch(parsed.envelopeUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-sentry-envelope',
            'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=oerbanstore-monitor/1.0`,
          },
          body: `${envelopeHeader}\n${itemHeader}\n${eventBody}`,
          signal: AbortSignal.timeout(ERROR_ALERT_TIMEOUT_MS),
        }).catch(() => {})
      );
    }
  }

  await Promise.all(tasks);
  return { status: 202, body: { accepted: true } };
}

function checkFunnelRateLimit(ip: string, now = Date.now()): boolean {
  if (funnelRateBuckets.size > 1000) {
    for (const [k, v] of funnelRateBuckets.entries()) {
      if (now - v.windowStart > FUNNEL_RATE_LIMIT_WINDOW_MS) {
        funnelRateBuckets.delete(k);
      }
    }
  }
  const existing = funnelRateBuckets.get(ip);
  if (!existing || now - existing.windowStart >= FUNNEL_RATE_LIMIT_WINDOW_MS) {
    funnelRateBuckets.set(ip, { windowStart: now, count: 1 });
    return true;
  }
  if (existing.count >= FUNNEL_RATE_LIMIT_MAX_PER_IP) {
    return false;
  }
  existing.count += 1;
  return true;
}

export interface FunnelTrackPayload {
  landingPageSlug?: string;
  sessionId?: string;
  eventName?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  deviceType?: string;
}

export async function handleTrackFunnelPayload(
  req: IncomingMessage,
  payload: FunnelTrackPayload
): Promise<{ status: number; body: Record<string, unknown> }> {
  const slug = sanitizeLandingPageSlug(payload.landingPageSlug || '');
  const eventName = String(payload.eventName || '').trim() as FunnelEventName;
  const sessionId = String(payload.sessionId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 80);

  if (!slug || !ALLOWED_FUNNEL_EVENTS.has(eventName) || !sessionId) {
    return { status: 400, body: { error: 'Parameter funnel event tidak valid.' } };
  }

  const clientIp = extractClientIp(req, 'unknown');
  if (!checkFunnelRateLimit(clientIp)) {
    return { status: 429, body: { error: 'Terlalu banyak event funnel. Coba lagi sebentar.' } };
  }

  const serviceClient = getSupabaseServiceClient();
  if (!serviceClient) {
    return { status: 202, body: { tracked: false } };
  }

  const cleanTag = (val: unknown, max: number) => {
    const text = String(val ?? '').trim().slice(0, max);
    return text || null;
  };

  try {
    const { data: lpRow } = await serviceClient
      .from('landing_pages')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();

    await serviceClient.from('funnel_events').insert({
      landing_page_id: lpRow?.id || null,
      landing_page_slug: slug,
      session_id: sessionId,
      event_name: eventName,
      utm_source: cleanTag(payload.utmSource, 80),
      utm_medium: cleanTag(payload.utmMedium, 80),
      utm_campaign: cleanTag(payload.utmCampaign, 120),
      utm_content: cleanTag(payload.utmContent, 120),
      device_type: cleanTag(payload.deviceType, 24),
    });
  } catch {
    // Graceful no-op before migration 021 is applied
  }

  return { status: 202, body: { tracked: true } };
}

function hasValidCronSecret(req: IncomingMessage): boolean {
  const secret = resolveEnvValue(['CRON_SECRET']);
  if (!secret) return false;
  const token = extractBearerToken(req);
  if (!token) return false;
  const a = Buffer.from(token, 'utf8');
  const b = Buffer.from(secret, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function handleOpsRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const parsedUrl = new URL(req.url || '/api/ops', 'http://localhost');
  const queryAction = parsedUrl.searchParams.get('action') || '';

  // Public deterministic GET endpoint: GET /api/ops?action=urban-recommendations
  if (req.method === 'GET' && queryAction === 'urban-recommendations') {
    const result = await handleUrbanRecommendations(parsedUrl.searchParams);
    sendJson(res, result.status, result.body);
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  // Allow CRON_SECRET machine-to-machine calls for urban-ingest / urban-synthesize without browser Origin
  const isCronAuthorized = hasValidCronSecret(req);
  if (!isCronAuthorized) {
    const originCheck = validateSameOriginBrowserRequest(req);
    if (originCheck.ok === false) {
      sendJson(res, originCheck.status, { error: originCheck.error });
      return;
    }
  }

  const body = await readJsonBodyWithLimit<Record<string, unknown>>(req, 64 * 1024);
  if (body.ok === false) {
    sendJson(res, body.status, { error: body.error });
    return;
  }

  const action = String(queryAction || body.data.action || '').trim();

  if (action === 'urban-ingest') {
    if (!isCronAuthorized) {
      const auth = await verifyAdminBearer(req);
      if (auth.ok === false) {
        sendJson(res, auth.status, { error: auth.error });
        return;
      }
    }
    const pillar =
      typeof body.data.pillar === 'string' &&
      ['fitness', 'nutrition', 'skincare', 'style', 'habits'].includes(body.data.pillar)
        ? (body.data.pillar as UrbanPillar)
        : undefined;
    const result = await handleUrbanIngest({ pillar });
    sendJson(res, result.status, result.body);
    return;
  }

  if (action === 'urban-synthesize') {
    if (!isCronAuthorized) {
      const auth = await verifyAdminBearer(req);
      if (auth.ok === false) {
        sendJson(res, auth.status, { error: auth.error });
        return;
      }
    }
    const rawItemId = typeof body.data.rawItemId === 'string' ? body.data.rawItemId.trim() : '';
    if (!rawItemId) {
      sendJson(res, 400, { error: 'rawItemId wajib diisi.' });
      return;
    }
    const result = await handleUrbanSynthesize(rawItemId);
    sendJson(res, result.status, result.body);
    return;
  }

  if (action === 'shipping-rates') {
    const result = await handleShippingRatesPayload(body.data as unknown as ShippingRatesPayload);
    sendJson(res, result.status, result.body);
    return;
  }

  if (action === 'track-funnel') {
    const result = await handleTrackFunnelPayload(
      req,
      body.data as unknown as FunnelTrackPayload
    );
    sendJson(res, result.status, result.body);
    return;
  }

  if (action === 'error-report') {
    const result = await handleErrorReportPayload(
      req,
      body.data as unknown as ErrorReportPayload
    );
    sendJson(res, result.status, result.body);
    return;
  }

  if (action === 'notify-order') {
    const auth = await verifyAdminBearer(req);
    if (auth.ok === false) {
      sendJson(res, auth.status, { error: auth.error });
      return;
    }

    const eventType = String(body.data.eventType || '').trim() as OrderNotificationEventType;
    if (!['payment_paid', 'shipping_shipped', 'payment_rejected'].includes(eventType)) {
      sendJson(res, 400, { error: 'eventType notifikasi tidak valid.' });
      return;
    }

    const dispatchRes = await dispatchOrderNotification({
      orderId: typeof body.data.orderId === 'string' ? body.data.orderId : undefined,
      orderNumber: typeof body.data.orderNumber === 'string' ? body.data.orderNumber : undefined,
      eventType,
      forceResend: body.data.forceResend === true,
    });

    if (!dispatchRes) {
      sendJson(res, 200, {
        dispatched: false,
        message: 'SUPABASE_SERVICE_ROLE_KEY belum aktif atau pesanan tidak ditemukan.',
        channels: [],
      });
      return;
    }

    sendJson(res, 200, {
      dispatched: dispatchRes.channels.some((c) => c.status === 'sent'),
      ...dispatchRes,
    });
    return;
  }

  sendJson(res, 400, { error: 'Parameter action tidak dikenal.' });
}

export async function handleNodeOpsRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const url = req.url || '';
  if (!url.startsWith('/api/ops')) return false;
  await handleOpsRequest(req, res);
  return true;
}
