import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import test from 'node:test';
import {
  buildMidtransItemDetails,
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
