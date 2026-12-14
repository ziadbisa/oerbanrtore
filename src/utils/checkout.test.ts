import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FREE_SHIPPING_THRESHOLD,
  REGULER_SHIPPING_COST,
  calculatePromoDiscount,
  calculateRegulerShippingCost,
  isValidPromoCode,
  validateBuyerProfileInput,
} from './checkout.ts';

test('isValidPromoCode accepts OERBAN10 and URBAN10 case-insensitively', () => {
  assert.equal(isValidPromoCode('oerban10'), true);
  assert.equal(isValidPromoCode(' URBAN10 '), true);
  assert.equal(isValidPromoCode('DISKON99'), false);
  assert.equal(isValidPromoCode(''), false);
});

test('calculatePromoDiscount computes 10% only for valid codes and positive subtotals', () => {
  assert.equal(calculatePromoDiscount(189000, 'OERBAN10'), 18900);
  assert.equal(calculatePromoDiscount(250000, 'urban10'), 25000);
  assert.equal(calculatePromoDiscount(0, 'OERBAN10'), 0);
  assert.equal(calculatePromoDiscount(200000, 'INVALID'), 0);
});

test('calculateRegulerShippingCost applies free shipping at threshold', () => {
  assert.equal(calculateRegulerShippingCost(FREE_SHIPPING_THRESHOLD - 1), REGULER_SHIPPING_COST);
  assert.equal(calculateRegulerShippingCost(FREE_SHIPPING_THRESHOLD), 0);
  assert.equal(calculateRegulerShippingCost(500000), 0);
});

test('validateBuyerProfileInput accepts complete Indonesian address', () => {
  const result = validateBuyerProfileInput({
    customerName: 'Ardi Pratama',
    phone: '0812-3456-7890',
    email: 'ardi@example.com',
    address: 'Jl. Kemang Raya No. 12',
    province: 'DKI Jakarta',
    city: 'Jakarta Selatan',
    district: 'Mampang Prapatan',
    postalCode: '12730',
  });

  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.profile.province, 'DKI Jakarta');
    assert.equal(result.profile.district, 'Mampang Prapatan');
    assert.equal(result.profile.postalCode, '12730');
  }
});

test('validateBuyerProfileInput rejects missing province/district, bad phone, or bad postalCode', () => {
  const missingProv = validateBuyerProfileInput({
    customerName: 'Ardi',
    phone: '081234567890',
    address: 'Jl. Melati 1',
    province: '',
    city: 'Bandung',
    district: 'Coblong',
    postalCode: '40132',
  });
  assert.equal(missingProv.valid, false);

  const badPhone = validateBuyerProfileInput({
    customerName: 'Ardi',
    phone: '12345',
    address: 'Jl. Melati 1',
    province: 'Jawa Barat',
    city: 'Bandung',
    district: 'Coblong',
    postalCode: '40132',
  });
  assert.equal(badPhone.valid, false);

  const badZip = validateBuyerProfileInput({
    customerName: 'Ardi',
    phone: '+6281234567890',
    address: 'Jl. Melati 1',
    province: 'Jawa Barat',
    city: 'Bandung',
    district: 'Coblong',
    postalCode: '401',
  });
  assert.equal(badZip.valid, false);
});
