import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeMidtransSignature,
  computeRemainingExpiryMinutes,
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
} from './midtrans.ts';

test('mapPaymentMethodToMidtransChannels maps storefront methods to Midtrans Snap channels', () => {
  assert.deepEqual(mapPaymentMethodToMidtransChannels('qris'), ['other_qris', 'gopay']);
  assert.deepEqual(mapPaymentMethodToMidtransChannels('bca_va'), ['bca_va']);
  assert.deepEqual(mapPaymentMethodToMidtransChannels('mandiri_va'), ['echannel']);
  assert.deepEqual(mapPaymentMethodToMidtransChannels('gopay'), ['gopay']);
  assert.deepEqual(mapPaymentMethodToMidtransChannels('shopeepay'), ['shopeepay']);
  assert.equal(mapPaymentMethodToMidtransChannels('unknown').length, 5);
});

test('formatMidtransTimestampWib and computeRemainingExpiryMinutes format valid expiry bounds', () => {
  const wib = formatMidtransTimestampWib(new Date('2026-12-24T10:00:00Z'));
  assert.equal(wib, '2026-12-24 17:00:00 +0700');

  const now = Date.UTC(2026, 11, 24, 10, 0, 0);
  assert.equal(computeRemainingExpiryMinutes(new Date(now + 45 * 60000).toISOString(), now), 45);
  assert.equal(computeRemainingExpiryMinutes(new Date(now + 120 * 60000).toISOString(), now), 60);
  assert.equal(computeRemainingExpiryMinutes(new Date(now + 1 * 60000).toISOString(), now), 1);
  assert.equal(computeRemainingExpiryMinutes(new Date(now - 10 * 60000).toISOString(), now), 1);
});

test('isMidtransRedirectUrlForEnvironment prevents cross-environment Snap token reuse', () => {
  assert.equal(
    isMidtransRedirectUrlForEnvironment(
      'https://app.sandbox.midtrans.com/snap/v4/redirection/tok-1',
      false
    ),
    true
  );
  assert.equal(
    isMidtransRedirectUrlForEnvironment(
      'https://app.midtrans.com/snap/v4/redirection/tok-1',
      false
    ),
    false
  );
  assert.equal(
    isMidtransRedirectUrlForEnvironment(
      'https://app.midtrans.com/snap/v4/redirection/tok-1',
      true
    ),
    true
  );
  assert.equal(
    isMidtransRedirectUrlForEnvironment(
      'https://app.sandbox.midtrans.com/snap/v4/redirection/tok-1',
      true
    ),
    false
  );
});

test('verifyMidtransWebhookSignature validates SHA-512 signatures in constant time', () => {
  const serverKey = 'SB-Mid-server-secret-test-key';
  const validSig = computeMidtransSignature('OER-2026-1234', '200', '209000.00', serverKey);

  assert.equal(
    verifyMidtransWebhookSignature({
      orderId: 'OER-2026-1234',
      statusCode: '200',
      grossAmount: '209000.00',
      signatureKey: validSig,
      serverKey,
    }),
    true
  );

  assert.equal(
    verifyMidtransWebhookSignature({
      orderId: 'OER-2026-1234',
      statusCode: '200',
      grossAmount: '1000.00',
      signatureKey: validSig,
      serverKey,
    }),
    false
  );

  assert.equal(
    verifyMidtransWebhookSignature({
      orderId: 'OER-2026-1234',
      statusCode: '200',
      grossAmount: '209000.00',
      signatureKey: 'tampered',
      serverKey,
    }),
    false
  );
});

test('parseMidtransGrossAmount and mapMidtransStatusToOrderOutcome handle statuses safely', () => {
  assert.equal(parseMidtransGrossAmount('209000.00'), 209000);
  assert.equal(parseMidtransGrossAmount(-10), -1);
  assert.equal(parseMidtransGrossAmount('not-a-number'), -1);

  assert.equal(mapMidtransStatusToOrderOutcome('settlement'), 'paid');
  assert.equal(mapMidtransStatusToOrderOutcome('capture', 'accept'), 'paid');
  assert.equal(mapMidtransStatusToOrderOutcome('capture', 'challenge'), 'pending');
  assert.equal(mapMidtransStatusToOrderOutcome('expire'), 'expired');
  assert.equal(mapMidtransStatusToOrderOutcome('cancel'), 'cancelled');
  assert.equal(mapMidtransStatusToOrderOutcome('deny'), 'cancelled');
  assert.equal(mapMidtransStatusToOrderOutcome('failure'), 'cancelled');
  assert.equal(mapMidtransStatusToOrderOutcome('refund'), 'refunded');
  assert.equal(mapMidtransStatusToOrderOutcome('partial_refund'), 'refunded');
  assert.equal(mapMidtransStatusToOrderOutcome('chargeback'), 'refunded');
  assert.equal(mapMidtransStatusToOrderOutcome('pending'), 'pending');
});

test('resolveAllowedMidtransFinishOrigin prevents open-redirect origin injection', () => {
  assert.equal(
    resolveAllowedMidtransFinishOrigin({
      requestedOrigin: 'https://evil-phishing.example',
      configuredSiteUrl: 'https://www.oerbanstore.my.id',
      requestHost: 'www.oerbanstore.my.id',
    }),
    'https://www.oerbanstore.my.id'
  );

  assert.equal(
    resolveAllowedMidtransFinishOrigin({
      requestedOrigin: 'http://localhost:3000',
      configuredSiteUrl: 'https://www.oerbanstore.my.id',
      requestHost: 'localhost:3000',
    }),
    'http://localhost:3000'
  );

  // Reject localhost origin when request arrived on production host
  assert.equal(
    resolveAllowedMidtransFinishOrigin({
      requestedOrigin: 'http://localhost:3000',
      configuredSiteUrl: 'https://www.oerbanstore.my.id',
      requestHost: 'www.oerbanstore.my.id',
    }),
    'https://www.oerbanstore.my.id'
  );

  // Still permits Vercel preview host when matching request host
  assert.equal(
    resolveAllowedMidtransFinishOrigin({
      requestedOrigin: 'https://oerbanrtore.vercel.app',
      configuredSiteUrl: 'https://www.oerbanstore.my.id',
      requestHost: 'oerbanrtore.vercel.app',
    }),
    'https://oerbanrtore.vercel.app'
  );
});

test('isOrderPaymentExpired, isMidtransTerminalFailureStatus, and normalizeBaseOrderNumber behave accurately', () => {
  const now = Date.UTC(2026, 11, 25, 10, 0, 0);
  assert.equal(isOrderPaymentExpired(new Date(now - 1000).toISOString(), now), true);
  assert.equal(isOrderPaymentExpired(new Date(now + 60000).toISOString(), now), false);
  assert.equal(isOrderPaymentExpired(null, now), false);

  assert.equal(isMidtransTerminalFailureStatus('expire'), true);
  assert.equal(isMidtransTerminalFailureStatus('cancel'), true);
  assert.equal(isMidtransTerminalFailureStatus('deny'), true);
  assert.equal(isMidtransTerminalFailureStatus('pending'), false);
  assert.equal(isMidtransTerminalFailureStatus('settlement'), false);

  assert.equal(normalizeBaseOrderNumber('oer-2026-1234-R9912'), 'OER-2026-1234');
  assert.equal(normalizeBaseOrderNumber('OER-2026-1234'), 'OER-2026-1234');
  assert.equal(normalizeBaseOrderNumber('oer-2026-A9F3C102-R123456'), 'OER-2026-A9F3C102');
});
