import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMixMatchPricing,
  computeDynamicHotspots,
  filterCartOptionsBySameCategory,
  getBaseHotspotForProduct,
  getProductSwapCategory,
  hasSavedShippingAddress,
  resolveLookVisualComposition,
} from './styleMixMatch.ts';

const SAMPLE_PRODUCTS = [
  {
    id: 'cap-1',
    slug: 'urban-6-panel-washed-cap-obsidian',
    name: 'Urban 6-Panel Washed Cap - Obsidian',
    category: 'PRIA' as const,
    filterTags: ['Semua' as const, 'Pria' as const, 'Aksesori' as const],
    colorway: 'Obsidian Black',
    soldOut: false,
  },
  {
    id: 'bucket-1',
    slug: 'clean-structured-bucket-hat-oat-sand',
    name: 'Clean Structured Bucket Hat - Oat Sand',
    category: 'WANITA' as const,
    filterTags: ['Semua' as const, 'Wanita' as const, 'Aksesori' as const],
    colorway: 'Oat Sand',
    soldOut: false,
  },
  {
    id: 'tee-1',
    slug: 'heavyweight-boxy-tee-charcoal',
    name: 'Heavyweight Boxy Tee - Charcoal',
    category: 'PRIA' as const,
    filterTags: ['Semua' as const, 'Pria' as const, 'Baju' as const, 'Tees' as const],
    colorway: 'Washed Charcoal',
    soldOut: false,
  },
  {
    id: 'jacket-1',
    slug: 'cropped-utility-jacket-stone-grey',
    name: 'Cropped Utility Jacket - Stone Grey',
    category: 'WANITA' as const,
    filterTags: ['Semua' as const, 'Wanita' as const, 'Baju' as const, 'Outerwear' as const],
    colorway: 'Stone Grey',
    soldOut: false,
  },
  {
    id: 'poplin-1',
    slug: 'oversized-poplin-crisp-shirt-chalk-white',
    name: 'Oversized Poplin Crisp Shirt - Chalk White',
    category: 'WANITA' as const,
    filterTags: ['Semua' as const, 'Wanita' as const, 'Baju' as const],
    colorway: 'Chalk White',
    soldOut: false,
  },
  {
    id: 'cargo-1',
    slug: 'relaxed-cargo-pants-olive-drab',
    name: 'Relaxed Cargo Pants - Olive Drab',
    category: 'PRIA' as const,
    filterTags: ['Semua' as const, 'Pria' as const, 'Celana' as const, 'Bottoms' as const],
    colorway: 'Olive Drab',
    soldOut: false,
  },
  {
    id: 'trousers-1',
    slug: 'high-waist-wide-pleated-trousers-espresso',
    name: 'High-Waist Wide Pleated Trousers - Espresso',
    category: 'WANITA' as const,
    filterTags: ['Semua' as const, 'Wanita' as const, 'Celana' as const, 'Bottoms' as const],
    colorway: 'Espresso Brown',
    soldOut: false,
  },
  {
    id: 'sling-1',
    slug: 'urban-ripstop-crossbody-sling-bag-matte',
    name: 'Urban Ripstop Crossbody Sling Bag - Matte',
    category: 'PRIA' as const,
    filterTags: ['Semua' as const, 'Pria' as const, 'Aksesori' as const],
    colorway: 'Matte Black',
    soldOut: false,
  },
  {
    id: 'sneakers-1',
    slug: 'vulcanized-canvas-low-sneakers-bone-gum',
    name: 'Vulcanized Canvas Low Sneakers - Bone Gum',
    category: 'PRIA' as const,
    filterTags: ['Semua' as const, 'Pria' as const, 'Sepatu' as const],
    colorway: 'Bone White',
    soldOut: false,
  },
  {
    id: 'parfum-1',
    slug: 'obsidian-cedar-eau-de-parfum-100ml',
    name: 'Obsidian Cedar Eau de Parfum 100ml',
    category: 'UNISEX' as const,
    filterTags: ['Semua' as const, 'Pria' as const, 'Wanita' as const, 'Parfum' as const],
    colorway: 'Smoked Obsidian 100ml',
    soldOut: false,
  },
];

test('getBaseHotspotForProduct places categories on appropriate anatomical zones', () => {
  const cap = getBaseHotspotForProduct(SAMPLE_PRODUCTS[0]);
  const tee = getBaseHotspotForProduct(SAMPLE_PRODUCTS[2]);
  const pants = getBaseHotspotForProduct(SAMPLE_PRODUCTS[5]);
  const shoes = getBaseHotspotForProduct(SAMPLE_PRODUCTS[8]);

  assert.equal(cap.zone, 'headwear');
  assert.equal(tee.zone, 'top');
  assert.equal(pants.zone, 'bottoms');
  assert.equal(shoes.zone, 'footwear');
  assert.ok(cap.top < tee.top);
  assert.ok(tee.top < pants.top);
  assert.ok(pants.top < shoes.top);
});

test('filterCartOptionsBySameCategory restricts cart swap choices strictly to same product category', () => {
  const cartOptions = SAMPLE_PRODUCTS.map((product) => ({ product }));

  const capMatches = filterCartOptionsBySameCategory(SAMPLE_PRODUCTS[0], cartOptions);
  assert.deepEqual(
    capMatches.map((m) => m.product.id),
    ['cap-1', 'bucket-1']
  );

  const topMatches = filterCartOptionsBySameCategory(SAMPLE_PRODUCTS[2], cartOptions);
  assert.deepEqual(
    topMatches.map((m) => m.product.id),
    ['tee-1', 'jacket-1', 'poplin-1']
  );

  const bagMatches = filterCartOptionsBySameCategory(SAMPLE_PRODUCTS[7], cartOptions);
  assert.deepEqual(
    bagMatches.map((m) => m.product.id),
    ['sling-1']
  );

  assert.equal(getProductSwapCategory(SAMPLE_PRODUCTS[0]), 'headwear');
  assert.equal(getProductSwapCategory(SAMPLE_PRODUCTS[7]), 'bag');
  assert.equal(getProductSwapCategory(SAMPLE_PRODUCTS[9]), 'perfume');
});

test('resolveLookVisualComposition wears checked items, excludes unchecked optional items, and auto-adds modesty base top/bottom', () => {
  // Only cap is checked -> model wears cap + auto basic top & bottom (pria), excludes bag/shoes/watch/jewelry/skincare/tools
  const onlyCap = resolveLookVisualComposition({
    checkedProducts: [SAMPLE_PRODUCTS[0]],
    allProducts: SAMPLE_PRODUCTS,
    gender: 'pria',
  });

  assert.equal(onlyCap.wornItems.length, 3);
  assert.equal(onlyCap.wornItems[0].product.id, 'cap-1');
  assert.equal(onlyCap.wornItems[0].isModestyFallback, false);
  assert.equal(onlyCap.modestyFallbackTop?.id, 'tee-1');
  assert.equal(onlyCap.modestyFallbackBottom?.id, 'cargo-1');
  assert.equal(onlyCap.excludedCategories.includes('headwear'), false);
  assert.equal(onlyCap.excludedCategories.includes('bag'), true);
  assert.equal(onlyCap.excludedCategories.includes('shoes'), true);

  // Nothing checked for wanita -> auto picks shirt (prefers shirt over jacket) & trousers for modesty, excludes headwear and all optional items
  const noneCheckedWanita = resolveLookVisualComposition({
    checkedProducts: [],
    allProducts: SAMPLE_PRODUCTS,
    gender: 'wanita',
  });

  assert.equal(noneCheckedWanita.modestyFallbackTop?.id, 'poplin-1');
  assert.equal(noneCheckedWanita.modestyFallbackBottom?.id, 'trousers-1');
  assert.equal(noneCheckedWanita.wornItems.every((w) => w.isModestyFallback), true);
  assert.equal(noneCheckedWanita.excludedCategories.includes('headwear'), true);
  assert.equal(noneCheckedWanita.excludedCategories.includes('bag'), true);
});

test('computeDynamicHotspots only includes checked slots and avoids overlap', () => {
  const map = computeDynamicHotspots([
    {
      slotIndex: 0,
      product: SAMPLE_PRODUCTS[2],
    },
    {
      slotIndex: 2,
      product: SAMPLE_PRODUCTS[4],
    },
  ]);

  assert.equal(map.size, 2);
  assert.equal(map.has(1), false);
  const first = map.get(0)!;
  const second = map.get(2)!;
  const tooClose =
    Math.abs(first.top - second.top) < 12 && Math.abs(first.left - second.left) < 16;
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
