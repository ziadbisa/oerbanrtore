import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  computeMidtransPageExpiryMinutes,
  computeRemainingExpiryMinutes,
  extractMidtransPaymentInstructions,
  formatMidtransTimestampWib,
  isMidtransRedirectUrlForEnvironment,
  isMidtransTerminalFailureStatus,
  isOrderPaymentExpired,
  mapMidtransStatusToOrderOutcome,
  mapPaymentMethodToMidtransChannels,
  normalizeBaseOrderNumber,
  parseMidtransGrossAmount,
  resolveAllowedMidtransFinishOrigin,
  verifyMidtransWebhookSignature,
  type MidtransStatusPayloadLike,
} from '../src/utils/midtrans.ts';
import {
  readJsonBodyWithLimit,
  resolveEnvValue,
  sendJson,
  validateSameOriginBrowserRequest,
} from './httpUtils.ts';
import { dispatchOrderNotification } from './notificationService.ts';

interface MidtransConfig {
  serverKey: string;
  clientKey: string;
  isProduction: boolean;
  snapApiUrl: string;
  coreApiBaseUrl: string;
}

interface OrderRowForMidtrans {
  id: string;
  order_number: string;
  user_id: string;
  customer_name: string;
  phone: string;
  email: string | null;
  address: string;
  city: string;
  postal_code: string;
  payment_method: string;
  shipping_method: string;
  shipping_cost: number;
  discount_amount: number;
  total_amount: number;
  status: string;
  status_step: number;
  payment_status: string | null;
  payment_expires_at: string | null;
  midtrans_token: string | null;
  midtrans_redirect_url: string | null;
  midtrans_transaction_status?: string | null;
  midtrans_payment_type?: string | null;
  midtrans_transaction_id?: string | null;
  midtrans_order_id?: string | null;
  order_items?: Array<{
    product_id: string;
    product_name: string;
    size: string;
    quantity: number;
    unit_price: number;
  }>;
}

export interface MidtransCreateTxPayload {
  orderNumber?: string;
  forceRefresh?: boolean;
  origin?: string;
}

export interface MidtransWebhookPayload {
  order_id?: string;
  status_code?: string;
  gross_amount?: string | number;
  signature_key?: string;
  transaction_status?: string;
  fraud_status?: string;
  payment_type?: string;
  transaction_id?: string;
}

const MIDTRANS_FETCH_TIMEOUT_MS = 15000;
const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let gatewaySettingCache: { enabled: boolean; expiresAt: number } | null = null;

async function isStorePaymentGatewayEnabled(publicClient: SupabaseClient): Promise<boolean> {
  const now = Date.now();
  if (gatewaySettingCache && gatewaySettingCache.expiresAt > now) {
    return gatewaySettingCache.enabled;
  }
  try {
    const { data, error } = await publicClient
      .from('store_settings')
      .select('settings')
      .eq('id', 'default')
      .maybeSingle();
    if (error || !data || !data.settings || typeof data.settings !== 'object') {
      // If store_settings row is absent or unreachable, do not block configured gateway
      return true;
    }
    const ordersCfg = (data.settings as { orders?: { paymentGatewayEnabled?: boolean } }).orders;
    const enabled =
      typeof ordersCfg?.paymentGatewayEnabled === 'boolean'
        ? ordersCfg.paymentGatewayEnabled
        : true;
    gatewaySettingCache = { enabled, expiresAt: now + 15_000 };
    return enabled;
  } catch {
    return true;
  }
}

export function resetMidtransGatewaySettingCacheForTest(): void {
  gatewaySettingCache = null;
}

async function applyMidtransPaymentStatusCompat(
  serviceClient: SupabaseClient,
  params: {
    orderId: string;
    transactionStatus: string;
    fraudStatus?: string | null;
    paymentType?: string | null;
    transactionId?: string | null;
    matchedMidtransOrderId?: string | null;
  }
): Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }> {
  const rawTx = (params.transactionStatus || 'pending').trim().toLowerCase();
  const fraud = (params.fraudStatus || 'accept').trim().toLowerCase();

  let { data, error } = await serviceClient.rpc('midtrans_apply_payment_status', {
    p_order_id: params.orderId,
    p_transaction_status: rawTx,
    p_fraud_status: fraud,
    p_payment_type: params.paymentType || null,
    p_transaction_id: params.transactionId || null,
  });

  // Compat for DBs on migration 012/013 before 016 added 'failure' and 'refunded'
  if (!error && rawTx === 'failure') {
    const appliedObj = (data || {}) as { status?: string; paymentStatus?: string };
    if (appliedObj.status === 'pending_payment' && appliedObj.paymentStatus !== 'paid') {
      const retryCancel = await serviceClient.rpc('midtrans_apply_payment_status', {
        p_order_id: params.orderId,
        p_transaction_status: 'cancel',
        p_fraud_status: fraud,
        p_payment_type: params.paymentType || null,
        p_transaction_id: params.transactionId || null,
      });
      if (!retryCancel.error) {
        data = retryCancel.data;
      }
    }
  }

  if (
    error &&
    ['refund', 'partial_refund', 'chargeback'].includes(rawTx) &&
    /orders_payment_status_check|check constraint/i.test(error.message)
  ) {
    // Migration 016 not yet applied: record note safely without crashing webhook with 500
    const note = `REFUND / CHARGEBACK MIDTRANS (${rawTx.toUpperCase()}): Periksa mutasi di Midtrans MAP.`;
    const fallbackUpd = await serviceClient
      .from('orders')
      .update({
        midtrans_transaction_status: rawTx,
        payment_rejection_reason: note,
      })
      .eq('id', params.orderId);
    if (!fallbackUpd.error) {
      return {
        data: {
          updated: true,
          orderId: params.orderId,
          paymentStatus: 'refunded',
          midtransTransactionStatus: rawTx,
        },
        error: null,
      };
    }
  }

  // Keep midtrans_order_id aligned with the exact Midtrans order_id that actually settled
  if (!error && params.matchedMidtransOrderId) {
    await serviceClient
      .from('orders')
      .update({ midtrans_order_id: params.matchedMidtransOrderId })
      .eq('id', params.orderId)
      .then(() => undefined, () => undefined);
  }

  return {
    data: (data as Record<string, unknown> | null) ?? null,
    error: error ? { message: error.message } : null,
  };
}

export function detectMidtransEnvironmentMismatch(params: {
  serverKey: string;
  clientKey?: string;
  isProduction: boolean;
}): string | null {
  const { serverKey, clientKey = '', isProduction } = params;
  const serverIsSandbox = serverKey.startsWith('SB-Mid-');
  const serverIsProd = serverKey.startsWith('Mid-');
  const clientIsSandbox = clientKey.startsWith('SB-Mid-');
  const clientIsProd = clientKey.startsWith('Mid-');

  if (isProduction && (serverIsSandbox || clientIsSandbox)) {
    return 'Konfigurasi Midtrans tidak sinkron: MIDTRANS_IS_PRODUCTION=true (Production), tetapi kunci masih memakai Sandbox (SB-Mid-...). Ubah ke kunci Production (Mid-...) atau set MIDTRANS_IS_PRODUCTION=false.';
  }
  if (!isProduction && (serverIsProd || clientIsProd)) {
    return 'Konfigurasi Midtrans tidak sinkron: MIDTRANS_IS_PRODUCTION=false (Sandbox), tetapi kunci masih memakai Production (Mid-...). Gunakan kunci Sandbox (SB-Mid-...) dari Dashboard Sandbox Midtrans.';
  }
  return null;
}

function getMidtransConfig(): MidtransConfig | null {
  const isProduction =
    (resolveEnvValue(['MIDTRANS_IS_PRODUCTION']) || '').toLowerCase() === 'true';
  const serverKey = isProduction
    ? resolveEnvValue(['MIDTRANS_SERVER_KEY'])
    : resolveEnvValue(['MIDTRANS_SERVER_KEY_SB', 'MIDTRANS_SERVER_KEY']);
  if (!serverKey || serverKey.includes('YOUR_SERVER_KEY')) {
    return null;
  }
  const clientKey =
    (isProduction
      ? resolveEnvValue(['MIDTRANS_CLIENT_KEY', 'VITE_MIDTRANS_CLIENT_KEY'])
      : resolveEnvValue([
          'MIDTRANS_CLIENT_KEY_SB',
          'MIDTRANS_CLIENT_KEY',
          'VITE_MIDTRANS_CLIENT_KEY',
        ])) || '';

  return {
    serverKey,
    clientKey,
    isProduction,
    snapApiUrl: isProduction
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions',
    coreApiBaseUrl: isProduction
      ? 'https://api.midtrans.com/v2'
      : 'https://api.sandbox.midtrans.com/v2',
  };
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

function extractBearerToken(req: IncomingMessage): string | null {
  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  const match = authHeader?.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

function extractRequestHost(req: IncomingMessage): string | null {
  const rawForwarded = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(rawForwarded)
    ? rawForwarded[0]
    : rawForwarded || (Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host);
  return rawHost ? rawHost.split(',')[0].trim() : null;
}

function buildRetrySnapOrderId(baseOrderNumber: string): string {
  const suffix = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
  return `${baseOrderNumber}-R${suffix}`;
}

export function buildMidtransItemDetails(order: OrderRowForMidtrans) {
  const items = (order.order_items || []).map((item) => ({
    id: item.product_id.slice(0, 48),
    price: Math.round(item.unit_price),
    quantity: Math.max(1, Math.round(item.quantity)),
    name: `${item.product_name} (${item.size})`.slice(0, 50),
  }));

  if (order.shipping_cost > 0) {
    items.push({
      id: `SHIP-${order.shipping_method.toUpperCase()}`,
      price: Math.round(order.shipping_cost),
      quantity: 1,
      name: order.shipping_method === 'instant' ? 'Ongkir Instant' : 'Ongkir Reguler',
    });
  }

  if (order.discount_amount > 0) {
    items.push({
      id: 'PROMO-DISCOUNT',
      price: -Math.round(order.discount_amount),
      quantity: 1,
      name: 'Diskon Kode Promo',
    });
  }

  const sum = items.reduce((acc, it) => acc + it.price * it.quantity, 0);
  if (items.length === 0 || sum !== Math.round(order.total_amount)) {
    return undefined;
  }
  return items;
}

async function callMidtransSnapApi(
  config: MidtransConfig,
  body: Record<string, unknown>
): Promise<{ ok: true; token: string; redirectUrl: string } | { ok: false; status: number; error: string }> {
  const authToken = Buffer.from(`${config.serverKey}:`).toString('base64');
  let response: Response;
  try {
    response = await fetch(config.snapApiUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Basic ${authToken}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(MIDTRANS_FETCH_TIMEOUT_MS),
    });
  } catch {
    return {
      ok: false,
      status: 504,
      error: 'Koneksi ke Midtrans timeout. Silakan coba beberapa saat lagi.',
    };
  }

  const data = (await response.json().catch(() => ({}))) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  };

  if (!response.ok || !data.token || !data.redirect_url) {
    const message =
      Array.isArray(data.error_messages) && data.error_messages.length > 0
        ? data.error_messages.join(' ')
        : 'Gagal membuat sesi pembayaran Midtrans.';
    return { ok: false, status: response.status || 502, error: message };
  }

  return { ok: true, token: data.token, redirectUrl: data.redirect_url };
}

async function persistMidtransSessionCompat(
  serviceClient: SupabaseClient,
  userClient: SupabaseClient,
  params: { orderId: string; orderNumber: string; token: string; redirectUrl: string; midtransOrderId: string }
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!/^https:\/\/app\.(sandbox\.)?midtrans\.com\//i.test(params.redirectUrl)) {
    return { ok: false, error: 'Redirect URL Midtrans tidak valid.' };
  }
  const escapedOrderNum = params.orderNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!new RegExp(`^${escapedOrderNum}(-R\\d+)?$`, 'i').test(params.midtransOrderId)) {
    return { ok: false, error: 'Midtrans order_id tidak sesuai dengan nomor pesanan.' };
  }

  // 1. Primary path (migration 014+): service_role-only 4-arg RPC
  const { error: svcErr } = await serviceClient.rpc('save_order_midtrans_session', {
    p_order_id: params.orderId,
    p_token: params.token,
    p_redirect_url: params.redirectUrl,
    p_midtrans_order_id: params.midtransOrderId,
  });
  if (!svcErr) return { ok: true };

  // 2. Backwards-compat path (migration 013): authenticated 4-arg RPC checks auth.uid()
  if (/masuk|auth|permission denied|could not find the function|schema cache/i.test(svcErr.message)) {
    const { error: user4Err } = await userClient.rpc('save_order_midtrans_session', {
      p_order_id: params.orderId,
      p_token: params.token,
      p_redirect_url: params.redirectUrl,
      p_midtrans_order_id: params.midtransOrderId,
    });
    if (!user4Err) return { ok: true };

    // 3. Backwards-compat path (migration 012): authenticated 3-arg RPC
    if (/could not find the function|schema cache/i.test(user4Err.message)) {
      const { error: user3Err } = await userClient.rpc('save_order_midtrans_session', {
        p_order_id: params.orderId,
        p_token: params.token,
        p_redirect_url: params.redirectUrl,
      });
      if (!user3Err) return { ok: true };
    }
  }

  // 4. Safe direct service_role fallback (ownership, status & origin already verified server-side)
  const { error: directErr } = await serviceClient
    .from('orders')
    .update({
      midtrans_token: params.token,
      midtrans_redirect_url: params.redirectUrl,
      midtrans_order_id: params.midtransOrderId,
      midtrans_transaction_status: 'pending',
    })
    .eq('id', params.orderId)
    .neq('payment_status', 'paid');

  if (!directErr) {
    return { ok: true };
  }

  console.error(
    '[Midtrans] persistMidtransSessionCompat failed:',
    svcErr.message,
    '| direct fallback:',
    directErr.message
  );
  return { ok: false, error: directErr.message };
}

export async function handleMidtransCreateTransaction(
  req: IncomingMessage,
  payload: MidtransCreateTxPayload
) {
  const originCheck = validateSameOriginBrowserRequest(req);
  if (originCheck.ok === false) {
    return { status: originCheck.status, body: { error: originCheck.error } };
  }

  const config = getMidtransConfig();
  if (!config) {
    return {
      status: 503,
      body: {
        configured: false,
        error: 'MIDTRANS_SERVER_KEY belum terpasang di environment server (.env).',
      },
    };
  }

  const mismatchError = detectMidtransEnvironmentMismatch(config);
  if (mismatchError) {
    return {
      status: 503,
      body: {
        configured: false,
        error: mismatchError,
      },
    };
  }

  const supabaseCreds = getSupabasePublicCreds();
  const serviceClient = getSupabaseServiceClient();
  if (!supabaseCreds) {
    return { status: 503, body: { error: 'Konfigurasi Supabase belum aktif.' } };
  }
  if (!serviceClient) {
    return {
      status: 503,
      body: {
        error: 'SUPABASE_SERVICE_ROLE_KEY belum terpasang di server (.env) untuk menyimpan sesi Midtrans.',
      },
    };
  }

  const accessToken = extractBearerToken(req);
  if (!accessToken) {
    return { status: 401, body: { error: 'Silakan login terlebih dahulu untuk membayar pesanan.' } };
  }

  const orderNumber = normalizeBaseOrderNumber(payload.orderNumber || '');
  if (!orderNumber) {
    return { status: 400, body: { error: 'Nomor pesanan tidak valid.' } };
  }

  const userClient = createClient(supabaseCreds.url, supabaseCreds.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  const [gatewayEnabled, authRes] = await Promise.all([
    isStorePaymentGatewayEnabled(userClient),
    userClient.auth.getUser(accessToken),
  ]);

  if (!gatewayEnabled) {
    return {
      status: 403,
      body: {
        configured: false,
        error:
          'Pembayaran otomatis Midtrans sedang dinonaktifkan sementara oleh toko. Silakan gunakan metode transfer manual.',
      },
    };
  }

  const { data: userRes, error: userErr } = authRes;
  if (userErr || !userRes?.user) {
    return { status: 401, body: { error: 'Sesi login Anda tidak valid atau kedaluwarsa.' } };
  }

  const { data: orderData, error: orderErr } = await userClient
    .from('orders')
    .select('*, order_items(*)')
    .eq('order_number', orderNumber)
    .maybeSingle();

  if (orderErr || !orderData) {
    return { status: 404, body: { error: 'Pesanan tidak ditemukan atau bukan milik akun Anda.' } };
  }

  const order = orderData as unknown as OrderRowForMidtrans;
  if (order.payment_status === 'paid') {
    return { status: 409, body: { error: 'Pesanan ini sudah lunas.' } };
  }
  if (order.payment_status === 'awaiting_verification') {
    return {
      status: 409,
      body: {
        error:
          'Bukti transfer manual untuk pesanan ini sedang diverifikasi admin. Hindari pembayaran ganda.',
      },
    };
  }
  if (
    order.status === 'expired' ||
    order.status === 'cancelled' ||
    isOrderPaymentExpired(order.payment_expires_at)
  ) {
    return {
      status: 409,
      body: { error: 'Batas waktu pembayaran pesanan ini telah berakhir atau dibatalkan.' },
    };
  }

  const grossAmount = Math.round(Number(order.total_amount));
  if (!Number.isFinite(grossAmount) || grossAmount <= 0) {
    return { status: 400, body: { error: 'Nominal tagihan pesanan tidak valid untuk Midtrans.' } };
  }

  const previousAttemptFailed = isMidtransTerminalFailureStatus(order.midtrans_transaction_status);
  const cachedTokenMatchesEnv = isMidtransRedirectUrlForEnvironment(
    order.midtrans_redirect_url,
    config.isProduction
  );
  if (
    !payload.forceRefresh &&
    !previousAttemptFailed &&
    cachedTokenMatchesEnv &&
    order.midtrans_token &&
    order.midtrans_redirect_url
  ) {
    return {
      status: 200,
      body: {
        configured: true,
        orderNumber: order.order_number,
        midtransOrderId: order.midtrans_order_id || order.order_number,
        token: order.midtrans_token,
        redirectUrl: order.midtrans_redirect_url,
        clientKey: config.clientKey,
        isProduction: config.isProduction,
      },
    };
  }

  const safeOrigin = resolveAllowedMidtransFinishOrigin({
    requestedOrigin: payload.origin,
    configuredSiteUrl: resolveEnvValue(['VITE_SITE_URL']),
    requestHost: extractRequestHost(req),
  });

  const needsFreshOrderId = Boolean(
    payload.forceRefresh ||
      previousAttemptFailed ||
      !cachedTokenMatchesEnv ||
      order.midtrans_order_id
  );
  let activeSnapOrderId = needsFreshOrderId
    ? buildRetrySnapOrderId(order.order_number)
    : order.order_number;

  const cleanPhone = order.phone.replace(/[^\d+]/g, '').slice(0, 19);
  const cleanName = order.customer_name.trim().slice(0, 100);
  const candidateEmail = (order.email || userRes.user.email || '').trim();
  const safeEmail = EMAIL_FORMAT_REGEX.test(candidateEmail) ? candidateEmail : undefined;

  const buildSnapPayload = (
    snapOrderId: string,
    enabledPaymentsOverride?: string[] | false
  ): Record<string, unknown> => {
    const body: Record<string, unknown> = {
      transaction_details: {
        order_id: snapOrderId,
        gross_amount: grossAmount,
      },
      item_details: buildMidtransItemDetails(order),
      customer_details: {
        first_name: cleanName,
        email: safeEmail,
        phone: cleanPhone || undefined,
        shipping_address: {
          first_name: cleanName,
          phone: cleanPhone || undefined,
          address: order.address.slice(0, 200),
          city: order.city.slice(0, 50),
          postal_code: order.postal_code.slice(0, 10),
          country_code: 'IDN',
        },
      },
      expiry: {
        start_time: formatMidtransTimestampWib(),
        unit: 'minutes',
        duration: computeRemainingExpiryMinutes(order.payment_expires_at, Date.now(), 1440),
      },
      page_expiry: {
        duration: computeMidtransPageExpiryMinutes(order.payment_expires_at, Date.now()),
        unit: 'minutes',
      },
      callbacks: {
        finish: `${safeOrigin.replace(/\/+$/, '')}/pesanan/${order.order_number}`,
      },
    };
    if (enabledPaymentsOverride === undefined) {
      body.enabled_payments = mapPaymentMethodToMidtransChannels(order.payment_method);
    } else if (Array.isArray(enabledPaymentsOverride)) {
      body.enabled_payments = enabledPaymentsOverride;
    }
    return body;
  };

  let snapRes = await callMidtransSnapApi(config, buildSnapPayload(activeSnapOrderId));

  // If order_id already exists at Midtrans (e.g. partial retry), retry once with a unique -R suffix
  if (
    snapRes.ok === false &&
    snapRes.status === 400 &&
    /order_id.*(already|taken|duplicate|used)/i.test(snapRes.error)
  ) {
    activeSnapOrderId = buildRetrySnapOrderId(order.order_number);
    snapRes = await callMidtransSnapApi(config, buildSnapPayload(activeSnapOrderId));
  }

  // If 'other_qris' isn't enabled on the merchant account, try GoPay QRIS first before all channels
  if (
    snapRes.ok === false &&
    snapRes.status === 400 &&
    order.payment_method === 'qris' &&
    /payment|channel|enable/i.test(snapRes.error)
  ) {
    snapRes = await callMidtransSnapApi(config, buildSnapPayload(activeSnapOrderId, ['gopay']));
  }

  // If a specific channel isn't enabled on the merchant account, retry with all account channels
  if (
    snapRes.ok === false &&
    snapRes.status === 400 &&
    /payment|channel|enable/i.test(snapRes.error)
  ) {
    snapRes = await callMidtransSnapApi(config, buildSnapPayload(activeSnapOrderId, false));
  }

  if (snapRes.ok === false) {
    return { status: snapRes.status === 504 ? 504 : 502, body: { error: snapRes.error } };
  }

  const persistRes = await persistMidtransSessionCompat(serviceClient, userClient, {
    orderId: order.id,
    orderNumber: order.order_number,
    token: snapRes.token,
    redirectUrl: snapRes.redirectUrl,
    midtransOrderId: activeSnapOrderId,
  });

  if (persistRes.ok === false) {
    return {
      status: 500,
      body: {
        error: 'Gagal menyimpan sesi pembayaran Midtrans ke database. Silakan coba beberapa saat lagi.',
      },
    };
  }

  return {
    status: 200,
    body: {
      configured: true,
      orderNumber: order.order_number,
      midtransOrderId: activeSnapOrderId,
      token: snapRes.token,
      redirectUrl: snapRes.redirectUrl,
      clientKey: config.clientKey,
      isProduction: config.isProduction,
    },
  };
}

export async function handleMidtransWebhook(payload: MidtransWebhookPayload) {
  const config = getMidtransConfig();
  if (!config) {
    return { status: 503, body: { error: 'MIDTRANS_SERVER_KEY belum dikonfigurasi.' } };
  }

  const rawOrderId = String(payload.order_id || '').trim();
  const statusCode = String(payload.status_code || '').trim();
  const signatureKey = String(payload.signature_key || '').trim();

  if (
    !verifyMidtransWebhookSignature({
      orderId: rawOrderId,
      statusCode,
      grossAmount: payload.gross_amount ?? '',
      signatureKey,
      serverKey: config.serverKey,
    })
  ) {
    return { status: 401, body: { error: 'Invalid Midtrans webhook signature.' } };
  }

  // Midtrans Dashboard "Test notification URL" sends a signed probe with order_id "payment_notif_test_..."
  if (rawOrderId.startsWith('payment_notif_test_')) {
    return { status: 200, body: { ok: true, test: true } };
  }

  const serviceClient = getSupabaseServiceClient();
  if (!serviceClient) {
    return {
      status: 503,
      body: { error: 'SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server.' },
    };
  }

  const baseOrderNumber = normalizeBaseOrderNumber(rawOrderId);
  const { data: orderData, error: orderErr } = await serviceClient
    .from('orders')
    .select('*')
    .eq('order_number', baseOrderNumber)
    .maybeSingle();

  if (orderErr || !orderData) {
    return { status: 404, body: { error: 'Order not found.' } };
  }

  const order = orderData as unknown as OrderRowForMidtrans;

  const webhookAmount = parseMidtransGrossAmount(payload.gross_amount);
  if (webhookAmount < 0 || webhookAmount !== Math.round(Number(order.total_amount))) {
    return { status: 400, body: { error: 'Gross amount mismatch.' } };
  }

  // Ignore delayed expire/cancel/pending webhooks from an older superseded Snap attempt
  const outcome = mapMidtransStatusToOrderOutcome(payload.transaction_status, payload.fraud_status);
  if (
    order.midtrans_order_id &&
    order.midtrans_order_id !== rawOrderId &&
    outcome !== 'paid' &&
    outcome !== 'refunded'
  ) {
    return { status: 200, body: { ok: true, ignored: 'superseded_attempt' } };
  }

  const { data: applied, error: rpcErr } = await applyMidtransPaymentStatusCompat(serviceClient, {
    orderId: order.id,
    transactionStatus: payload.transaction_status || 'pending',
    fraudStatus: payload.fraud_status || 'accept',
    paymentType: payload.payment_type || null,
    transactionId: payload.transaction_id || null,
    matchedMidtransOrderId: outcome === 'paid' ? rawOrderId : null,
  });

  if (rpcErr) {
    console.error('[Midtrans] midtrans_apply_payment_status failed (webhook):', rpcErr.message);
    return { status: 500, body: { error: 'Gagal memperbarui status pembayaran di database.' } };
  }

  const appliedObj = (applied || {}) as { paymentStatus?: string };
  if (appliedObj.paymentStatus === 'paid' && order.payment_status !== 'paid') {
    await dispatchOrderNotification({
      orderId: order.id,
      eventType: 'payment_paid',
    }).catch((err) => {
      console.error('[Midtrans] order notification dispatch failed:', err);
    });
  }

  return { status: 200, body: { ok: true, result: applied } };
}

type MidtransStatusResponseBody = MidtransWebhookPayload &
  MidtransStatusPayloadLike & {
    status_message?: string;
  };

async function fetchMidtransTransactionStatus(
  config: MidtransConfig,
  midtransOrderId: string
): Promise<{
  ok: boolean;
  notFound: boolean;
  body: MidtransStatusResponseBody;
}> {
  const authToken = Buffer.from(`${config.serverKey}:`).toString('base64');
  let statusRes: Response;
  try {
    statusRes = await fetch(
      `${config.coreApiBaseUrl}/${encodeURIComponent(midtransOrderId)}/status`,
      {
        headers: {
          Accept: 'application/json',
          Authorization: `Basic ${authToken}`,
        },
        signal: AbortSignal.timeout(MIDTRANS_FETCH_TIMEOUT_MS),
      }
    );
  } catch {
    return {
      ok: false,
      notFound: false,
      body: { status_message: 'Koneksi cek status ke Midtrans timeout.' },
    };
  }

  const statusBody = (await statusRes.json().catch(() => ({}))) as MidtransStatusResponseBody;
  return {
    ok: statusRes.ok && Boolean(statusBody.transaction_status),
    notFound: statusBody.status_code === '404' || statusRes.status === 404,
    body: statusBody,
  };
}

export async function handleMidtransSyncStatus(req: IncomingMessage, orderNumberInput: string) {
  const originCheck = validateSameOriginBrowserRequest(req);
  if (originCheck.ok === false) {
    return { status: originCheck.status, body: { error: originCheck.error } };
  }

  const config = getMidtransConfig();
  if (!config) {
    return { status: 503, body: { error: 'MIDTRANS_SERVER_KEY belum terpasang di server.' } };
  }

  const mismatchError = detectMidtransEnvironmentMismatch(config);
  if (mismatchError) {
    return { status: 503, body: { error: mismatchError } };
  }

  const supabaseCreds = getSupabasePublicCreds();
  const serviceClient = getSupabaseServiceClient();
  if (!supabaseCreds || !serviceClient) {
    return {
      status: 503,
      body: { error: 'SUPABASE_SERVICE_ROLE_KEY belum terpasang di server (.env).' },
    };
  }

  const accessToken = extractBearerToken(req);
  if (!accessToken) {
    return { status: 401, body: { error: 'Silakan login terlebih dahulu.' } };
  }

  const orderNumber = normalizeBaseOrderNumber(orderNumberInput);
  if (!orderNumber) {
    return { status: 400, body: { error: 'Nomor pesanan tidak valid.' } };
  }

  const userClient = createClient(supabaseCreds.url, supabaseCreds.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  const [gatewayEnabled, authRes] = await Promise.all([
    isStorePaymentGatewayEnabled(userClient),
    userClient.auth.getUser(accessToken),
  ]);

  if (!gatewayEnabled) {
    return {
      status: 403,
      body: {
        configured: false,
        error:
          'Pembayaran otomatis Midtrans sedang dinonaktifkan sementara oleh toko. Silakan gunakan metode transfer manual.',
      },
    };
  }

  const { data: userRes, error: userErr } = authRes;
  if (userErr || !userRes?.user) {
    return { status: 401, body: { error: 'Sesi login Anda tidak valid atau kedaluwarsa.' } };
  }

  const { data: accessibleData, error: accessErr } = await userClient
    .from('orders')
    .select('*')
    .eq('order_number', orderNumber)
    .maybeSingle();

  if (accessErr || !accessibleData) {
    return { status: 404, body: { error: 'Pesanan tidak ditemukan.' } };
  }

  const accessibleOrder = accessibleData as unknown as OrderRowForMidtrans;
  const trustedStoredMidtransId =
    accessibleOrder.midtrans_order_id &&
    normalizeBaseOrderNumber(accessibleOrder.midtrans_order_id) === accessibleOrder.order_number
      ? accessibleOrder.midtrans_order_id
      : null;
  const candidateOrderIds = Array.from(
    new Set([trustedStoredMidtransId, accessibleOrder.order_number].filter(Boolean) as string[])
  );

  let resolvedStatus: MidtransStatusResponseBody | null = null;
  let lastErrorMsg: string | undefined;

  // Check all candidate IDs so an earlier settled QRIS/VA attempt is never masked by a newer 'pending' retry session
  for (const candidateId of candidateOrderIds) {
    const check = await fetchMidtransTransactionStatus(config, candidateId);
    if (check.ok) {
      const candidateOutcome = mapMidtransStatusToOrderOutcome(
        check.body.transaction_status,
        check.body.fraud_status
      );
      if (candidateOutcome === 'paid' || candidateOutcome === 'refunded') {
        resolvedStatus = check.body;
        break;
      }
      if (!resolvedStatus) {
        resolvedStatus = check.body;
      }
      continue;
    }
    if (!check.notFound && !lastErrorMsg) {
      lastErrorMsg = check.body.status_message;
    }
  }

  if (!resolvedStatus) {
    if (lastErrorMsg) {
      return { status: 502, body: { error: lastErrorMsg } };
    }
    return {
      status: 200,
      body: {
        synced: false,
        outcome: 'pending',
        isProduction: config.isProduction,
        message: 'Belum ada transaksi Midtrans tercatat untuk nomor order ini. Silakan klik Tampilkan Barcode / Nomor VA.',
      },
    };
  }

  const resolvedOutcome = mapMidtransStatusToOrderOutcome(
    resolvedStatus.transaction_status,
    resolvedStatus.fraud_status
  );

  // Never downgrade an already-paid order if only a superseded non-paid attempt was returned
  if (
    accessibleOrder.payment_status === 'paid' &&
    resolvedOutcome !== 'paid' &&
    resolvedOutcome !== 'refunded'
  ) {
    return {
      status: 200,
      body: {
        synced: true,
        outcome: 'paid',
        transactionStatus: accessibleOrder.midtrans_transaction_status || 'settlement',
        paymentType: accessibleOrder.midtrans_payment_type || undefined,
        transactionId: accessibleOrder.midtrans_transaction_id || undefined,
      },
    };
  }

  if (
    resolvedStatus.order_id &&
    normalizeBaseOrderNumber(resolvedStatus.order_id) !== accessibleOrder.order_number
  ) {
    return {
      status: 403,
      body: { error: 'ID transaksi Midtrans tidak sesuai dengan nomor pesanan Anda.' },
    };
  }

  const verifiedAmount = parseMidtransGrossAmount(resolvedStatus.gross_amount);
  if (verifiedAmount < 0 || verifiedAmount !== Math.round(Number(accessibleOrder.total_amount))) {
    return { status: 400, body: { error: 'Nominal transaksi Midtrans tidak sesuai dengan order.' } };
  }

  const { data: applied, error: rpcErr } = await applyMidtransPaymentStatusCompat(serviceClient, {
    orderId: accessibleOrder.id,
    transactionStatus: resolvedStatus.transaction_status || 'pending',
    fraudStatus: resolvedStatus.fraud_status || 'accept',
    paymentType: resolvedStatus.payment_type || null,
    transactionId: resolvedStatus.transaction_id || null,
    matchedMidtransOrderId: resolvedOutcome === 'paid' ? resolvedStatus.order_id || null : null,
  });

  if (rpcErr) {
    console.error('[Midtrans] midtrans_apply_payment_status failed (sync):', rpcErr.message);
    return { status: 500, body: { error: 'Gagal memperbarui status pembayaran di database.' } };
  }

  const appliedSyncObj = (applied || {}) as { paymentStatus?: string };
  if (appliedSyncObj.paymentStatus === 'paid' && accessibleOrder.payment_status !== 'paid') {
    await dispatchOrderNotification({
      orderId: accessibleOrder.id,
      eventType: 'payment_paid',
    }).catch((err) => {
      console.error('[Midtrans] order notification dispatch failed (sync):', err);
    });
  }

  const paymentDetails = extractMidtransPaymentInstructions(resolvedStatus, config.isProduction);

  return {
    status: 200,
    body: {
      synced: true,
      outcome: mapMidtransStatusToOrderOutcome(
        resolvedStatus.transaction_status,
        resolvedStatus.fraud_status
      ),
      isProduction: config.isProduction,
      transactionStatus: resolvedStatus.transaction_status,
      paymentType: resolvedStatus.payment_type,
      transactionId: resolvedStatus.transaction_id,
      paymentDetails,
      result: applied,
    },
  };
}

export async function handleNodeMidtransRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const url = req.url || '';

  if (url.startsWith('/api/midtrans-create-transaction')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const body = await readJsonBodyWithLimit<MidtransCreateTxPayload>(req);
    if (body.ok === false) {
      sendJson(res, body.status, { error: body.error });
      return true;
    }
    const result = await handleMidtransCreateTransaction(req, body.data);
    sendJson(res, result.status, result.body);
    return true;
  }

  if (url.startsWith('/api/midtrans-sync-status')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const body = await readJsonBodyWithLimit<{ orderNumber?: string }>(req);
    if (body.ok === false) {
      sendJson(res, body.status, { error: body.error });
      return true;
    }
    const result = await handleMidtransSyncStatus(req, body.data.orderNumber || '');
    sendJson(res, result.status, result.body);
    return true;
  }

  if (url.startsWith('/api/midtrans-webhook')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const body = await readJsonBodyWithLimit<MidtransWebhookPayload>(req);
    if (body.ok === false) {
      sendJson(res, body.status, { error: body.error });
      return true;
    }
    const result = await handleMidtransWebhook(body.data);
    sendJson(res, result.status, result.body);
    return true;
  }

  return false;
}
