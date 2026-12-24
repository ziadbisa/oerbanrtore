import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeMidtransSignature,
  computeRemainingExpiryMinutes,
  formatMidtransTimestampWib,
  mapMidtransStatusToOrderOutcome,
  mapPaymentMethodToMidtransChannels,
  parseMidtransGrossAmount,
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
  assert.equal(computeRemainingExpiryMinutes(new Date(now + 1 * 60000).toISOString(), now), 5);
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
  assert.equal(mapMidtransStatusToOrderOutcome('pending'), 'pending');
});
