import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMixMatchPricing,
  computeDynamicHotspots,
  getBaseHotspotForProduct,
  hasSavedShippingAddress,
} from './styleMixMatch.ts';

test('getBaseHotspotForProduct places categories on appropriate anatomical zones', () => {
  const cap = getBaseHotspotForProduct({
    name: 'Urban 6-Panel Washed Cap - Obsidian',
    slug: 'urban-6-panel-washed-cap-obsidian',
    filterTags: ['Semua', 'Pria', 'Aksesori'],
  });
  const tee = getBaseHotspotForProduct({
    name: 'Heavyweight Boxy Tee - Charcoal',
    slug: 'heavyweight-boxy-tee-charcoal',
    filterTags: ['Semua', 'Pria', 'Baju', 'Tees'],
  });
  const pants = getBaseHotspotForProduct({
    name: 'Relaxed Cargo Pants - Olive Drab',
    slug: 'relaxed-cargo-pants-olive-drab',
    filterTags: ['Semua', 'Pria', 'Celana', 'Bottoms'],
  });
  const shoes = getBaseHotspotForProduct({
    name: 'Vulcanized Canvas Low Sneakers - Bone Gum',
    slug: 'vulcanized-canvas-low-sneakers-bone-gum',
    filterTags: ['Semua', 'Pria', 'Sepatu'],
  });

  assert.equal(cap.zone, 'headwear');
  assert.equal(tee.zone, 'top');
  assert.equal(pants.zone, 'bottoms');
  assert.equal(shoes.zone, 'footwear');
  assert.ok(cap.top < tee.top);
  assert.ok(tee.top < pants.top);
  assert.ok(pants.top < shoes.top);
});

test('computeDynamicHotspots only includes checked slots and avoids overlap', () => {
  const map = computeDynamicHotspots([
    {
      slotIndex: 0,
      product: {
        name: 'Heavyweight Boxy Tee - Charcoal',
        slug: 'heavyweight-boxy-tee-charcoal',
        filterTags: ['Semua', 'Pria', 'Baju', 'Tees'],
      },
    },
    {
      slotIndex: 2,
      product: {
        name: 'Boxy Ripstop Workshirt - Obsidian',
        slug: 'boxy-ripstop-workshirt-obsidian',
        filterTags: ['Semua', 'Pria', 'Baju', 'Tees'],
      },
    },
  ]);

  assert.equal(map.size, 2);
  assert.equal(map.has(1), false);
  const first = map.get(0)!;
  const second = map.get(2)!;
  const tooClose =
    Math.abs(first.top - second.top) < 11 && Math.abs(first.left - second.left) < 12;
  assert.equal(tooClose, false);
});

test('calculateMixMatchPricing excludes shipping when no address is saved', () => {
  const result = calculateMixMatchPricing({
    checkedProducts: [{ price: 189000 }, { price: 139000 }],
    hasSavedAddress: false,
  });

  assert.equal(result.subtotal, 328000);
  assert.equal(result.shippingCost, 0);
  assert.equal(result.total, 328000);
  assert.equal(result.shippingApplied, false);
});

test('calculateMixMatchPricing adds reguler shipping when address is saved and below threshold', () => {
  const result = calculateMixMatchPricing({
    checkedProducts: [{ price: 189000 }],
    hasSavedAddress: true,
    shippingConfig: {
      regulerEnabled: true,
      regulerCost: 20000,
      freeShippingMinSubtotal: 500000,
    },
  });

  assert.equal(result.subtotal, 189000);
  assert.equal(result.shippingCost, 20000);
  assert.equal(result.total, 209000);
  assert.equal(result.shippingApplied, true);
  assert.equal(result.isFreeShipping, false);
});

test('calculateMixMatchPricing applies free shipping when saved address and subtotal meets threshold', () => {
  const result = calculateMixMatchPricing({
    checkedProducts: [{ price: 289000 }, { price: 279000 }],
    hasSavedAddress: true,
    shippingConfig: {
      regulerEnabled: true,
      regulerCost: 20000,
      freeShippingMinSubtotal: 500000,
    },
  });

  assert.equal(result.subtotal, 568000);
  assert.equal(result.shippingCost, 0);
  assert.equal(result.total, 568000);
  assert.equal(result.shippingApplied, true);
  assert.equal(result.isFreeShipping, true);
});

test('calculateMixMatchPricing returns zero when no products are checked even with saved address', () => {
  const result = calculateMixMatchPricing({
    checkedProducts: [],
    hasSavedAddress: true,
  });

  assert.equal(result.total, 0);
  assert.equal(result.shippingCost, 0);
  assert.equal(result.shippingApplied, false);
});

test('hasSavedShippingAddress detects saved defaultAddress or buyerProfile', () => {
  assert.equal(hasSavedShippingAddress(null, null), false);
  assert.equal(
    hasSavedShippingAddress(null, {
      customerName: 'Budi',
      phone: '081234567890',
      address: '   ',
      province: 'DKI Jakarta',
      city: 'Jakarta Selatan',
      district: 'Tebet',
      postalCode: '12810',
    }),
    false
  );
  assert.equal(
    hasSavedShippingAddress(null, {
      customerName: 'Budi',
      phone: '081234567890',
      address: 'Jl. Tebet Raya No. 12',
      province: 'DKI Jakarta',
      city: 'Jakarta Selatan',
      district: 'Tebet',
      postalCode: '12810',
    }),
    true
  );
});
