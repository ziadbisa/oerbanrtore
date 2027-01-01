import assert from 'node:assert/strict';
import test from 'node:test';
import type { IncomingMessage } from 'node:http';
import { buildOrderNotificationContent } from './notificationService.ts';
import {
  handleShippingRatesPayload,
  handleTrackFunnelPayload,
  parseSentryDsn,
  sanitizeErrorText,
} from './opsService.ts';

test('buildOrderNotificationContent renders Indonesian transactional templates for paid, shipped, and rejected events', () => {
  const paid = buildOrderNotificationContent({
    eventType: 'payment_paid',
    orderNumber: 'OER-2026-ABCD1234',
    customerName: 'Budi Santoso',
    totalAmount: 350000,
    siteOrigin: 'https://www.oerbanstore.my.id',
  });
  assert.ok(paid.subject.includes('OER-2026-ABCD1234'));
  assert.ok(paid.whatsappText.includes('LUNAS'));
  assert.ok(paid.emailHtml.includes('https://www.oerbanstore.my.id/pesanan/OER-2026-ABCD1234'));

  const shipped = buildOrderNotificationContent({
    eventType: 'shipping_shipped',
    orderNumber: 'OER-2026-ABCD1234',
    customerName: 'Budi Santoso',
    totalAmount: 350000,
    courierName: 'J&T Express',
    trackingNumber: 'JP9988776655',
    siteOrigin: 'https://www.oerbanstore.my.id',
  });
  assert.ok(shipped.subject.includes('J&T Express'));
  assert.ok(shipped.whatsappText.includes('JP9988776655'));
  assert.ok(shipped.emailHtml.includes('/lacak-pesanan/OER-2026-ABCD1234'));

  const rejected = buildOrderNotificationContent({
    eventType: 'payment_rejected',
    orderNumber: 'OER-2026-ABCD1234',
    customerName: 'Budi Santoso',
    totalAmount: 350000,
    rejectionReason: 'Nominal transfer kurang Rp 10.000',
    siteOrigin: 'https://www.oerbanstore.my.id',
  });
  assert.ok(rejected.whatsappText.includes('Nominal transfer kurang Rp 10.000'));
});

test('sanitizeErrorText redacts tokens, emails, and Indonesian phone numbers', () => {
  const cleaned = sanitizeErrorText(
    'Failed Bearer eyJhbGciOi.secret for user@example.com phone 081234567890',
    300
  );
  assert.equal(cleaned.includes('eyJhbGciOi'), false);
  assert.equal(cleaned.includes('user@example.com'), false);
  assert.equal(cleaned.includes('081234567890'), false);
  assert.ok(cleaned.includes('[REDACTED]'));
  assert.ok(cleaned.includes('[EMAIL]'));
  assert.ok(cleaned.includes('[PHONE]'));
});

test('parseSentryDsn parses valid DSN and rejects malformed strings', () => {
  const parsed = parseSentryDsn('https://abc123key@o12345.ingest.sentry.io/67890');
  assert.deepEqual(parsed, {
    envelopeUrl: 'https://o12345.ingest.sentry.io/api/67890/envelope/',
    publicKey: 'abc123key',
  });
  assert.equal(parseSentryDsn('not-a-dsn'), null);
  assert.equal(parseSentryDsn('https://key@sentry.io/invalid-id'), null);
});

test('handleShippingRatesPayload computes accurate zone quote even without BITESHIP_API_KEY', async () => {
  const res = await handleShippingRatesPayload({
    province: 'Sumatera Utara',
    city: 'Kota Medan',
    postalCode: '20111',
    subtotal: 300000,
    itemCount: 2,
    regulerBaseCost: 20000,
    instantBaseCost: 35000,
    freeShippingMinSubtotal: 500000,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.quote.zoneId, 'sumatera_bali');
  assert.equal(res.body.quote.regulerCost, 38000);
  assert.equal(res.body.quote.instantAvailable, false);
});

test('handleTrackFunnelPayload validates event names & slugs cleanly', async () => {
  const mockReq = {
    headers: {},
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as IncomingMessage;

  const badRes = await handleTrackFunnelPayload(mockReq, {
    landingPageSlug: 'boxy-tee-promo',
    sessionId: 'sess_12345678',
    eventName: 'invalid_event',
  });
  assert.equal(badRes.status, 400);

  const missingSlugRes = await handleTrackFunnelPayload(mockReq, {
    landingPageSlug: '!!!',
    sessionId: 'sess_12345678',
    eventName: 'page_view',
  });
  assert.equal(missingSlugRes.status, 400);
});
