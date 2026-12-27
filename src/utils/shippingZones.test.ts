import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateRegionalShippingQuote,
  classifyIndonesiaShippingZone,
  estimatePackageWeightGrams,
} from './shippingZones.ts';

test('classifyIndonesiaShippingZone maps Indonesian provinces and Jabodetabek accurately', () => {
  assert.equal(classifyIndonesiaShippingZone('DKI Jakarta', 'Kota Jakarta Selatan').zoneId, 'jabodetabek');
  assert.equal(classifyIndonesiaShippingZone('Jawa Barat', 'Kota Depok').zoneId, 'jabodetabek');
  assert.equal(classifyIndonesiaShippingZone('Banten', 'Kota Tangerang Selatan').zoneId, 'jabodetabek');
  assert.equal(classifyIndonesiaShippingZone('Jawa Barat', 'Kota Bandung').zoneId, 'jawa');
  assert.equal(classifyIndonesiaShippingZone('Jawa Timur', 'Kota Surabaya').zoneId, 'jawa');
  assert.equal(classifyIndonesiaShippingZone('Bali', 'Kota Denpasar').zoneId, 'sumatera_bali');
  assert.equal(classifyIndonesiaShippingZone('Sumatera Utara', 'Kota Medan').zoneId, 'sumatera_bali');
  assert.equal(classifyIndonesiaShippingZone('Sulawesi Selatan', 'Kota Makassar').zoneId, 'kalimantan_sulawesi_nt');
  assert.equal(classifyIndonesiaShippingZone('Kalimantan Timur', 'Kota Balikpapan').zoneId, 'kalimantan_sulawesi_nt');
  assert.equal(classifyIndonesiaShippingZone('Papua', 'Kota Jayapura').zoneId, 'maluku_papua');
  assert.equal(classifyIndonesiaShippingZone('Maluku', 'Kota Ambon').zoneId, 'maluku_papua');
});

test('calculateRegionalShippingQuote enforces Jabodetabek-only instant, kg scaling, and capped outside-Java subsidy', () => {
  // Jabodetabek under free shipping threshold (1 item = 350g = 1kg)
  const jkt = calculateRegionalShippingQuote({
    province: 'DKI Jakarta',
    city: 'Kota Jakarta Selatan',
    subtotal: 250000,
    itemCount: 1,
    regulerBaseCost: 20000,
    instantBaseCost: 35000,
    freeShippingMinSubtotal: 500000,
  });
  assert.equal(jkt.regulerCost, 20000);
  assert.equal(jkt.instantAvailable, true);
  assert.equal(jkt.billableKg, 1);

  // Jabodetabek meeting free shipping threshold => full free shipping
  const jktFree = calculateRegionalShippingQuote({
    province: 'DKI Jakarta',
    city: 'Kota Jakarta Pusat',
    subtotal: 550000,
    itemCount: 2,
    regulerBaseCost: 20000,
    freeShippingMinSubtotal: 500000,
  });
  assert.equal(jktFree.regulerCost, 0);
  assert.equal(jktFree.freeShippingSubsidy, 20000);

  // Papua (outside Java): instant unavailable, regional rate Rp 68.000/kg, subsidy capped at Rp 25.000
  const papua = calculateRegionalShippingQuote({
    province: 'Papua',
    city: 'Kota Jayapura',
    subtotal: 600000,
    itemCount: 1,
    regulerBaseCost: 20000,
    freeShippingMinSubtotal: 500000,
  });
  assert.equal(papua.instantAvailable, false);
  assert.equal(papua.rawRegulerCost, 68000);
  assert.equal(papua.freeShippingSubsidy, 25000);
  assert.equal(papua.regulerCost, 43000);

  // Heavy package (4 items = 1400g => 2 billable kg) scales cleanly
  assert.equal(estimatePackageWeightGrams(4), 1400);
  const heavyBandung = calculateRegionalShippingQuote({
    province: 'Jawa Barat',
    city: 'Kota Bandung',
    subtotal: 300000,
    itemCount: 4,
    regulerBaseCost: 20000,
    freeShippingMinSubtotal: 500000,
  });
  assert.equal(heavyBandung.billableKg, 2);
  assert.equal(heavyBandung.rawRegulerCost, 25000 + Math.round(25000 * 0.65));
  assert.equal(heavyBandung.instantAvailable, false);
});
