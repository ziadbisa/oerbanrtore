import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateRecommendedSize, formatIDR, slugify } from './formatters.ts';
import { getOrderStatusMeta, getPaymentStatusMeta } from './orderStatus.ts';

test('formatIDR formats Indonesian Rupiah consistently with Rp prefix', () => {
  assert.equal(formatIDR(0), 'Rp 0');
  assert.equal(formatIDR(189000), 'Rp 189.000');
  assert.equal(formatIDR(1500000), 'Rp 1.500.000');
});

test('slugify normalizes product names and strips leading/trailing hyphens', () => {
  assert.equal(slugify('Heavyweight Boxy Tee — Charcoal!'), 'heavyweight-boxy-tee-charcoal');
  assert.equal(slugify('  ---Acid Hoodie Sand---  '), 'acid-hoodie-sand');
  assert.equal(slugify(''), '');
});

test('calculateRecommendedSize maps height/weight scores accurately across S/M/L/XL boundaries', () => {
  assert.equal(calculateRecommendedSize(160, 50).size, 'S');
  assert.equal(calculateRecommendedSize(170, 60).size, 'M');
  assert.equal(calculateRecommendedSize(175, 72).size, 'L');
  assert.equal(calculateRecommendedSize(182, 85).size, 'XL');
});

test('getOrderStatusMeta and getPaymentStatusMeta return accurate status labels and steps', () => {
  assert.equal(getPaymentStatusMeta('paid').label, 'Lunas');
  assert.equal(getPaymentStatusMeta('awaiting_verification').label, 'Menunggu Verifikasi');
  assert.equal(getPaymentStatusMeta('rejected').label, 'Bukti Ditolak');
  assert.equal(getPaymentStatusMeta('refunded').label, 'Dana Dikembalikan (Refund)');
  assert.equal(getPaymentStatusMeta('unpaid').label, 'Belum Lunas');

  assert.equal(getOrderStatusMeta('packed').step, 1);
  assert.equal(getOrderStatusMeta('shipped').step, 2);
  assert.equal(getOrderStatusMeta('completed').step, 3);
});
