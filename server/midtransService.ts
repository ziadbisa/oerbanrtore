import { createClient } from '@supabase/supabase-js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  computeRemainingExpiryMinutes,
  formatMidtransTimestampWib,
  mapMidtransStatusToOrderOutcome,
  mapPaymentMethodToMidtransChannels,
  parseMidtransGrossAmount,
  verifyMidtransWebhookSignature,
} from '../src/utils/midtrans.ts';
import {
  readJsonBodyWithLimit,
  resolveEnvValue,
  sendJson,
} from './aiCsService.ts';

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

function getMidtransConfig(): MidtransConfig | null {
  const serverKey = resolveEnvValue(['MIDTRANS_SERVER_KEY']);
  if (!serverKey || serverKey.includes('YOUR_SERVER_KEY')) {
    return null;
  }
  const clientKey = resolveEnvValue(['MIDTRANS_CLIENT_KEY', 'VITE_MIDTRANS_CLIENT_KEY']) || '';
  const isProduction =
    (resolveEnvValue(['MIDTRANS_IS_PRODUCTION']) || '').toLowerCase() === 'true';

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
  const response = await fetch(config.snapApiUrl, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Basic ${authToken}`,
    },
    body: JSON.stringify(body),
  });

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

export async function handleMidtransCreateTransaction(
  req: IncomingMessage,
  payload: MidtransCreateTxPayload
) {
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

  const supabaseCreds = getSupabasePublicCreds();
  if (!supabaseCreds) {
    return { status: 503, body: { error: 'Konfigurasi Supabase belum aktif.' } };
  }

  const accessToken = extractBearerToken(req);
  if (!accessToken) {
    return { status: 401, body: { error: 'Silakan login terlebih dahulu untuk membayar pesanan.' } };
  }

  const orderNumber = String(payload.orderNumber || '').trim().toUpperCase();
  if (!orderNumber) {
    return { status: 400, body: { error: 'Nomor pesanan tidak valid.' } };
  }

  const userClient = createClient(supabaseCreds.url, supabaseCreds.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  const { data: userRes, error: userErr } = await userClient.auth.getUser(accessToken);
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
  if (order.status === 'expired' || order.status === 'cancelled') {
    return { status: 409, body: { error: 'Pesanan sudah kedaluwarsa atau dibatalkan.' } };
  }

  if (!payload.forceRefresh && order.midtrans_token && order.midtrans_redirect_url) {
    return {
      status: 200,
      body: {
        configured: true,
        orderNumber: order.order_number,
        token: order.midtrans_token,
        redirectUrl: order.midtrans_redirect_url,
        clientKey: config.clientKey,
        isProduction: config.isProduction,
      },
    };
  }

  const safeOrigin =
    payload.origin && /^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(payload.origin)
      ? payload.origin
      : resolveEnvValue(['VITE_SITE_URL']) || 'https://oerbanrtore.vercel.app';

  const snapOrderId = payload.forceRefresh
    ? `${order.order_number}-R${Date.now().toString().slice(-4)}`
    : order.order_number;

  const baseSnapBody: Record<string, unknown> = {
    transaction_details: {
      order_id: snapOrderId,
      gross_amount: Math.round(order.total_amount),
    },
    enabled_payments: mapPaymentMethodToMidtransChannels(order.payment_method),
    item_details: buildMidtransItemDetails(order),
    customer_details: {
      first_name: order.customer_name,
      email: order.email || userRes.user.email || undefined,
      phone: order.phone,
      shipping_address: {
        first_name: order.customer_name,
        phone: order.phone,
        address: order.address.slice(0, 200),
        city: order.city.slice(0, 50),
        postal_code: order.postal_code.slice(0, 10),
        country_code: 'IDN',
      },
    },
    expiry: {
      start_time: formatMidtransTimestampWib(),
      unit: 'minutes',
      duration: computeRemainingExpiryMinutes(order.payment_expires_at),
    },
    callbacks: {
      finish: `${safeOrigin.replace(/\/+$/, '')}/pesanan/${order.order_number}`,
    },
  };

  let snapRes = await callMidtransSnapApi(config, baseSnapBody);
  if (
    snapRes.ok === false &&
    snapRes.status === 400 &&
    /payment|channel|enable/i.test(snapRes.error)
  ) {
    const { enabled_payments: _omitted, ...fallbackBody } = baseSnapBody;
    snapRes = await callMidtransSnapApi(config, fallbackBody);
  }

  if (snapRes.ok === false) {
    return { status: 502, body: { error: snapRes.error } };
  }

  await userClient.rpc('save_order_midtrans_session', {
    p_order_id: order.id,
    p_token: snapRes.token,
    p_redirect_url: snapRes.redirectUrl,
  });

  return {
    status: 200,
    body: {
      configured: true,
      orderNumber: order.order_number,
      token: snapRes.token,
      redirectUrl: snapRes.redirectUrl,
      clientKey: config.clientKey,
      isProduction: config.isProduction,
    },
  };
}

function normalizeBaseOrderNumber(midtransOrderId: string): string {
  return midtransOrderId.replace(/-R\d+$/, '').trim().toUpperCase();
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
  const { data: order, error: orderErr } = await serviceClient
    .from('orders')
    .select('id, order_number, total_amount')
    .eq('order_number', baseOrderNumber)
    .maybeSingle();

  if (orderErr || !order) {
    return { status: 404, body: { error: 'Order not found.' } };
  }

  const webhookAmount = parseMidtransGrossAmount(payload.gross_amount);
  if (webhookAmount < 0 || webhookAmount !== Math.round(Number(order.total_amount))) {
    return { status: 400, body: { error: 'Gross amount mismatch.' } };
  }

  const { data: applied, error: rpcErr } = await serviceClient.rpc('midtrans_apply_payment_status', {
    p_order_id: order.id,
    p_transaction_status: payload.transaction_status || 'pending',
    p_fraud_status: payload.fraud_status || 'accept',
    p_payment_type: payload.payment_type || null,
    p_transaction_id: payload.transaction_id || null,
  });

  if (rpcErr) {
    return { status: 500, body: { error: rpcErr.message } };
  }

  return { status: 200, body: { ok: true, result: applied } };
}

export async function handleMidtransSyncStatus(req: IncomingMessage, orderNumberInput: string) {
  const config = getMidtransConfig();
  if (!config) {
    return { status: 503, body: { error: 'MIDTRANS_SERVER_KEY belum terpasang di server.' } };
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

  const { data: accessibleOrder, error: accessErr } = await userClient
    .from('orders')
    .select('id, order_number, total_amount, status, status_step, payment_status')
    .eq('order_number', orderNumber)
    .maybeSingle();

  if (accessErr || !accessibleOrder) {
    return { status: 404, body: { error: 'Pesanan tidak ditemukan.' } };
  }

  const authToken = Buffer.from(`${config.serverKey}:`).toString('base64');
  const statusRes = await fetch(
    `${config.coreApiBaseUrl}/${encodeURIComponent(orderNumber)}/status`,
    {
      headers: {
        Accept: 'application/json',
        Authorization: `Basic ${authToken}`,
      },
    }
  );

  const statusBody = (await statusRes.json().catch(() => ({}))) as MidtransWebhookPayload & {
    status_message?: string;
  };

  if (statusBody.status_code === '404') {
    return {
      status: 200,
      body: {
        synced: false,
        outcome: 'pending',
        message: 'Belum ada transaksi Midtrans tercatat untuk nomor order ini. Silakan klik Bayar Sekarang.',
      },
    };
  }

  if (!statusRes.ok || !statusBody.transaction_status) {
    return {
      status: 502,
      body: { error: statusBody.status_message || 'Gagal memeriksa status transaksi ke Midtrans.' },
    };
  }

  const verifiedAmount = parseMidtransGrossAmount(statusBody.gross_amount);
  if (verifiedAmount >= 0 && verifiedAmount !== Math.round(Number(accessibleOrder.total_amount))) {
    return { status: 400, body: { error: 'Nominal transaksi Midtrans tidak sesuai dengan order.' } };
  }

  const { data: applied, error: rpcErr } = await serviceClient.rpc('midtrans_apply_payment_status', {
    p_order_id: accessibleOrder.id,
    p_transaction_status: statusBody.transaction_status,
    p_fraud_status: statusBody.fraud_status || 'accept',
    p_payment_type: statusBody.payment_type || null,
    p_transaction_id: statusBody.transaction_id || null,
  });

  if (rpcErr) {
    return { status: 500, body: { error: rpcErr.message } };
  }

  return {
    status: 200,
    body: {
      synced: true,
      outcome: mapMidtransStatusToOrderOutcome(
        statusBody.transaction_status,
        statusBody.fraud_status
      ),
      transactionStatus: statusBody.transaction_status,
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
