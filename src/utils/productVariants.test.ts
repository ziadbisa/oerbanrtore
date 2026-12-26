import assert from 'node:assert/strict';
import test from 'node:test';
import type { Product } from '../types.ts';
import {
  formatVariantSizeLabel,
  getProductSizingMode,
  getQuickAddButtonLabel,
  resolveVariantSizeForProduct,
} from './productVariants.ts';

const MOCK_MEASUREMENTS = {
  S: { size: 'S' as const, chest: 54, length: 68, shoulder: 48, sleeve: 22 },
  M: { size: 'M' as const, chest: 56, length: 70, shoulder: 50, sleeve: 23 },
  L: { size: 'L' as const, chest: 58, length: 72, shoulder: 52, sleeve: 24 },
  XL: { size: 'XL' as const, chest: 60, length: 74, shoulder: 54, sleeve: 25 },
};

const SHOE_MEASUREMENTS = {
  S: { size: 'S' as const, chest: 10, length: 25, shoulder: 27, sleeve: 39 },
  M: { size: 'M' as const, chest: 10, length: 26, shoulder: 28, sleeve: 41 },
  L: { size: 'L' as const, chest: 11, length: 27, shoulder: 29, sleeve: 42 },
  XL: { size: 'XL' as const, chest: 11, length: 28, shoulder: 30, sleeve: 44 },
};

test('getProductSizingMode classifies apparel, shoes, and non-apparel one-size items accurately', () => {
  assert.equal(getProductSizingMode({ filterTags: ['Semua', 'Pria', 'Baju'] }), 'apparel');
  assert.equal(getProductSizingMode({ filterTags: ['Semua', 'Wanita', 'Celana'] }), 'apparel');
  assert.equal(getProductSizingMode({ filterTags: ['Semua', 'Pria', 'Sepatu'] }), 'shoes');
  assert.equal(getProductSizingMode({ filterTags: ['Semua', 'Unisex' as never, 'Parfum'] }), 'one_size');
  assert.equal(getProductSizingMode({ filterTags: ['Semua', 'Wanita', 'Skincare'] }), 'one_size');
  assert.equal(getProductSizingMode({ filterTags: ['Semua', 'Pria', 'Tools'] }), 'one_size');
  assert.equal(getProductSizingMode({ filterTags: ['Semua', 'Pria', 'Aksesori'] }), 'one_size');
});

test('resolveVariantSizeForProduct and display labels handle One Size and EU shoe sizes cleanly', () => {
  const parfum: Pick<Product, 'filterTags' | 'stockBySize' | 'measurements'> = {
    filterTags: ['Semua', 'Parfum'],
    stockBySize: { S: 5, M: 0, L: 0, XL: 0 },
    measurements: MOCK_MEASUREMENTS,
  };
  assert.equal(resolveVariantSizeForProduct(parfum, 'L'), 'S');
  assert.equal(formatVariantSizeLabel(parfum, 'L'), 'One Size');
  assert.equal(getQuickAddButtonLabel(parfum, 'L'), 'Tambah');

  const shoe: Pick<Product, 'filterTags' | 'stockBySize' | 'measurements'> = {
    filterTags: ['Semua', 'Sepatu'],
    stockBySize: { S: 5, M: 5, L: 5, XL: 5 },
    measurements: SHOE_MEASUREMENTS,
  };
  assert.equal(resolveVariantSizeForProduct(shoe, 'L'), 'L');
  assert.equal(formatVariantSizeLabel(shoe, 'L'), 'EU 42');
  assert.equal(getQuickAddButtonLabel(shoe, 'M'), 'EU 41');
});
