import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_SITE_DESCRIPTION,
  DEFAULT_SITE_TITLE,
  buildCanonicalUrl,
  buildHomeJsonLd,
  buildProductJsonLd,
  inferImageMimeType,
  truncateMetaDescription,
} from './seo.ts';
import type { Product } from '../types.ts';

const SAMPLE_PRODUCT: Product = {
  id: 'tee-1',
  slug: 'heavyweight-boxy-tee-charcoal',
  name: 'Heavyweight Boxy Tee - Charcoal',
  category: 'UNISEX',
  filterTags: ['Semua', 'Pria', 'Tees'],
  price: 189000,
  rating: 4.9,
  soldCount: 120,
  image: '/assets/tee.webp',
  imageAlt: 'Heavyweight Boxy Tee Charcoal',
  fabricSpec: 'Cotton Combed 20s 235 GSM',
  fitSilhouette: 'Boxy Oversized',
  description: 'Kaos boxy tebal dan jatuh presisi di bahu.',
  colorway: 'Washed Charcoal',
  measurements: {
    S: { size: 'S', chest: 54, length: 68, shoulder: 48, sleeve: 22 },
    M: { size: 'M', chest: 56, length: 70, shoulder: 50, sleeve: 23 },
    L: { size: 'L', chest: 58, length: 72, shoulder: 52, sleeve: 24 },
    XL: { size: 'XL', chest: 60, length: 74, shoulder: 54, sleeve: 25 },
  },
};

test('buildCanonicalUrl strips query params, hashes, and trailing slashes', () => {
  assert.equal(
    buildCanonicalUrl('/produk/acid-wash-hoodie-vintage-sand?size=L#detail', 'https://www.oerbanstore.my.id/'),
    'https://www.oerbanstore.my.id/produk/acid-wash-hoodie-vintage-sand'
  );
  assert.equal(buildCanonicalUrl('/', 'https://www.oerbanstore.my.id'), 'https://www.oerbanstore.my.id/');
});

test('truncateMetaDescription collapses whitespace and truncates cleanly at word boundary', () => {
  const longText = 'A '.repeat(120);
  const truncated = truncateMetaDescription(longText, 155);
  assert.ok(truncated.length <= 156);
  assert.ok(truncated.endsWith('…'));
});

test('buildHomeJsonLd and buildProductJsonLd emit valid Schema.org graph structures', () => {
  assert.equal(DEFAULT_OG_IMAGE_PATH, '/og-banner.png');
  assert.ok(DEFAULT_SITE_TITLE.length >= 40 && DEFAULT_SITE_TITLE.length <= 65);
  assert.ok(DEFAULT_SITE_DESCRIPTION.length >= 110 && DEFAULT_SITE_DESCRIPTION.length <= 160);
  assert.equal(inferImageMimeType('/og-banner.png'), 'image/png');
  assert.equal(inferImageMimeType('/assets/tee.webp?v=1'), 'image/webp');
  assert.equal(inferImageMimeType('/assets/banner.jpg'), 'image/jpeg');

  const home = buildHomeJsonLd('https://www.oerbanstore.my.id') as { '@graph': Array<Record<string, unknown>> };
  assert.equal(home['@graph'].length, 2);
  assert.equal(home['@graph'][0]['@type'], 'Organization');
  assert.equal(home['@graph'][0]['image'], 'https://www.oerbanstore.my.id/og-banner.png');
  assert.equal(home['@graph'][1]['@type'], 'WebSite');

  const inStockGraph = buildProductJsonLd(SAMPLE_PRODUCT, 'https://www.oerbanstore.my.id') as {
    '@graph': Array<Record<string, unknown>>;
  };
  assert.equal(inStockGraph['@graph'][0]['@type'], 'BreadcrumbList');
  const prodNode = inStockGraph['@graph'][1] as {
    offers: { availability: string; price: number };
    aggregateRating?: unknown;
  };
  assert.equal(prodNode.offers.availability, 'https://schema.org/InStock');
  assert.equal(prodNode.offers.price, 189000);
  assert.equal(prodNode.aggregateRating, undefined);

  const soldOutGraph = buildProductJsonLd(
    { ...SAMPLE_PRODUCT, soldOut: true },
    'https://www.oerbanstore.my.id'
  ) as { '@graph': Array<Record<string, unknown>> };
  const soldOutNode = soldOutGraph['@graph'][1] as { offers: { availability: string } };
  assert.equal(soldOutNode.offers.availability, 'https://schema.org/OutOfStock');
});
