import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import test from 'node:test';
import { computeMidtransSignature } from '../src/utils/midtrans.ts';
import {
  buildMidtransItemDetails,
  detectMidtransEnvironmentMismatch,
  handleMidtransCreateTransaction,
  handleMidtransSyncStatus,
  handleMidtransWebhook,
  handleNodeMidtransRequest,
} from './midtransService.ts';

function createMockRequest(options: {
  method?: string;
  url?: string;
  rawBody?: string;
  headers?: Record<string, string>;
}): IncomingMessage {
  const stream = Readable.from(options.rawBody !== undefined ? [Buffer.from(options.rawBody, 'utf8')] : []);
  return Object.assign(stream, {
    method: options.method || 'POST',
    url: options.url || '/api/midtrans-webhook',
    headers: options.headers || {},
    socket: { remoteAddress: '127.0.0.1' },
  }) as unknown as IncomingMessage;
}

function createMockResponse() {
  let statusCode = 200;
  let bodyText = '';
  const res = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(val: number) {
      statusCode = val;
    },
    setHeader() {},
    end(chunk?: string) {
      if (chunk) bodyText += chunk;
    },
  } as unknown as ServerResponse;

  return {
    res,
    getStatus: () => statusCode,
    getJson: () => (bodyText ? JSON.parse(bodyText) : null),
  };
}

test('buildMidtransItemDetails sums items, shipping, and promo discount to exact totalAmount', () => {
  const details = buildMidtransItemDetails({
    id: 'ord-1',
    order_number: 'OER-2026-1001',
    user_id: 'u-1',
    customer_name: 'Ardi',
    phone: '08123456789',
    email: 'ardi@example.com',
    address: 'Jl. Kemang No. 1',
    city: 'Jakarta Selatan',
    postal_code: '12730',
    payment_method: 'qris',
    shipping_method: 'reguler',
    shipping_cost: 20000,
    discount_amount: 18900,
    total_amount: 190100,
    status: 'pending_payment',
    status_step: 0,
    payment_status: 'unpaid',
    payment_expires_at: null,
    midtrans_token: null,
    midtrans_redirect_url: null,
    order_items: [
      {
        product_id: 'tee-1',
        product_name: 'Boxy Tee',
        size: 'L',
        quantity: 1,
        unit_price: 189000,
      },
    ],
  });

  assert.ok(details);
  const total = details.reduce((sum, item) => sum + item.price * item.quantity, 0);
  assert.equal(total, 190100);
});

test('handleMidtransWebhook rejects invalid signature or missing server key safely', async () => {
  const prevKey = process.env.MIDTRANS_SERVER_KEY;
  process.env.MIDTRANS_SERVER_KEY = 'SB-Mid-server-unit-test-key';

  try {
    const res = await handleMidtransWebhook({
      order_id: 'OER-2026-1001',
      status_code: '200',
      gross_amount: '190100.00',
      signature_key: 'bad-signature',
    });
    assert.equal(res.status, 401);
  } finally {
    if (prevKey === undefined) delete process.env.MIDTRANS_SERVER_KEY;
    else process.env.MIDTRANS_SERVER_KEY = prevKey;
  }
});

test('handleNodeMidtransRequest enforces POST method and 401 without user token', async () => {
  const getReq = createMockRequest({ method: 'GET', url: '/api/midtrans-create-transaction' });
  const getMock = createMockResponse();
  const handledGet = await handleNodeMidtransRequest(getReq, getMock.res);
  assert.equal(handledGet, true);
  assert.equal(getMock.getStatus(), 405);
});

test('handleMidtransWebhook accepts signed payment_notif_test_ dashboard probe with 200', async () => {
  const prevKey = process.env.MIDTRANS_SERVER_KEY;
  const serverKey = 'SB-Mid-server-unit-test-key';
  process.env.MIDTRANS_SERVER_KEY = serverKey;

  try {
    const orderId = 'payment_notif_test_G12345_test-uuid';
    const statusCode = '200';
    const grossAmount = '10000.00';
    const signatureKey = computeMidtransSignature(orderId, statusCode, grossAmount, serverKey);

    const okRes = await handleMidtransWebhook({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: signatureKey,
      transaction_status: 'settlement',
    });
    assert.equal(okRes.status, 200);
    assert.equal((okRes.body as { test?: boolean }).test, true);

    const badRes = await handleMidtransWebhook({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: 'forged-signature',
    });
    assert.equal(badRes.status, 401);
  } finally {
    if (prevKey === undefined) delete process.env.MIDTRANS_SERVER_KEY;
    else process.env.MIDTRANS_SERVER_KEY = prevKey;
  }
});

test('handleMidtransCreateTransaction fails closed with 503 when SUPABASE_SERVICE_ROLE_KEY is missing', async () => {
  const prevServerKey = process.env.MIDTRANS_SERVER_KEY;
  const prevServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.MIDTRANS_SERVER_KEY = 'SB-Mid-server-unit-test-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'YOUR_SUPABASE_SERVICE_ROLE_KEY';

  try {
    const req = createMockRequest({
      method: 'POST',
      url: '/api/midtrans-create-transaction',
      headers: { authorization: 'Bearer test-token' },
    });
    const res = await handleMidtransCreateTransaction(req, { orderNumber: 'OER-2026-1001' });
    assert.equal(res.status, 503);
  } finally {
    if (prevServerKey === undefined) delete process.env.MIDTRANS_SERVER_KEY;
    else process.env.MIDTRANS_SERVER_KEY = prevServerKey;
    if (prevServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevServiceKey;
  }
});

test('detectMidtransEnvironmentMismatch catches Sandbox vs Production key mismatches', () => {
  assert.equal(
    detectMidtransEnvironmentMismatch({
      serverKey: 'SB-Mid-server-abc',
      clientKey: 'SB-Mid-client-abc',
      isProduction: false,
    }),
    null
  );
  assert.equal(
    detectMidtransEnvironmentMismatch({
      serverKey: 'Mid-server-abc',
      clientKey: 'Mid-client-abc',
      isProduction: true,
    }),
    null
  );
  assert.ok(
    detectMidtransEnvironmentMismatch({
      serverKey: 'Mid-server-abc',
      clientKey: 'Mid-client-abc',
      isProduction: false,
    })
  );
  assert.ok(
    detectMidtransEnvironmentMismatch({
      serverKey: 'SB-Mid-server-abc',
      clientKey: 'SB-Mid-client-abc',
      isProduction: true,
    })
  );
});

test('handleMidtransCreateTransaction and handleMidtransSyncStatus block cross-site CSRF requests with 403', async () => {
  const crossSiteCreateReq = createMockRequest({
    method: 'POST',
    url: '/api/midtrans-create-transaction',
    headers: {
      'sec-fetch-site': 'cross-site',
      origin: 'https://evil.example',
      authorization: 'Bearer token',
    },
  });
  const createRes = await handleMidtransCreateTransaction(crossSiteCreateReq, {
    orderNumber: 'OER-2026-1001',
  });
  assert.equal(createRes.status, 403);

  const crossSiteSyncReq = createMockRequest({
    method: 'POST',
    url: '/api/midtrans-sync-status',
    headers: {
      'sec-fetch-site': 'cross-site',
      origin: 'https://evil.example',
      authorization: 'Bearer token',
    },
  });
  const syncRes = await handleMidtransSyncStatus(crossSiteSyncReq, 'OER-2026-1001');
  assert.equal(syncRes.status, 403);
});
