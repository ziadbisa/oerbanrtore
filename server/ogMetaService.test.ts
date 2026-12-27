import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  LOCAL_ID_TO_OG_IMAGE,
  buildOgPayloadForPath,
  escapeHtmlAttr,
  renderOgHtmlDocument,
  resolveProductOgImage,
} from './ogMetaService.ts';
import { renderSitemapXml } from './sitemapService.ts';

test('buildOgPayloadForPath emits complete website OG and Twitter metadata for home and static routes', async () => {
  const origin = 'https://www.oerbanstore.my.id';
  const home = await buildOgPayloadForPath('/', origin);
  assert.equal(home.ogType, 'website');
  assert.equal(home.canonicalUrl, 'https://www.oerbanstore.my.id/');
  assert.equal(home.imageUrl, 'https://www.oerbanstore.my.id/og-banner.png');
  assert.equal(home.imageMimeType, 'image/png');
  assert.equal(home.imageWidth, 1200);
  assert.equal(home.imageHeight, 630);

  const sizeGuide = await buildOgPayloadForPath('/panduan-ukuran', origin);
  assert.equal(sizeGuide.canonicalUrl, 'https://www.oerbanstore.my.id/panduan-ukuran');
  assert.match(sizeGuide.title, /Panduan Ukuran/);

  const urban = await buildOgPayloadForPath('/urban', origin);
  assert.equal(urban.canonicalUrl, 'https://www.oerbanstore.my.id/urban');
  assert.equal(urban.noindex, undefined);
  assert.match(urban.title, /Urban/);

  const urbanSkincare = await buildOgPayloadForPath('/urban/skincare', origin);
  assert.equal(urbanSkincare.canonicalUrl, 'https://www.oerbanstore.my.id/urban/skincare');
  assert.match(urbanSkincare.title, /Skincare/);

  const store = await buildOgPayloadForPath('/store', origin);
  assert.equal(store.canonicalUrl, 'https://www.oerbanstore.my.id/store');
  assert.match(store.title, /Store/);

  const koleksi = await buildOgPayloadForPath('/koleksi', origin);
  assert.equal(koleksi.canonicalUrl, 'https://www.oerbanstore.my.id/store');

  const wanita = await buildOgPayloadForPath('/wanita', origin);
  assert.equal(wanita.canonicalUrl, 'https://www.oerbanstore.my.id/store');
  assert.match(wanita.title, /Wanita/);

  const pria = await buildOgPayloadForPath('/pria', origin);
  assert.equal(pria.canonicalUrl, 'https://www.oerbanstore.my.id/store');
  assert.match(pria.title, /Pria/);
});

test('buildOgPayloadForPath emits product OG metadata, flags unknown slugs as 404/noindex, and maps all local og:images to existing files', async () => {
  const origin = 'https://www.oerbanstore.my.id';
  const prod = await buildOgPayloadForPath('/produk/heavyweight-boxy-tee-charcoal', origin);
  assert.equal(prod.ogType, 'product');
  assert.equal(prod.productPrice, 189000);
  assert.equal(prod.productAvailability, 'instock');
  assert.equal(prod.imageMimeType, 'image/webp');
  assert.match(prod.imageUrl, /^https:\/\/www\.oerbanstore\.my\.id\/og-products\/boxy-tee-charcoal\.webp$/);

  const html = renderOgHtmlDocument(prod, origin);
  assert.match(html, /property="og:image:url"/);
  assert.match(html, /property="og:image:secure_url"/);
  assert.match(html, /property="og:image:type" content="image\/webp"/);
  assert.match(html, /property="product:price:amount" content="189000"/);
  assert.match(html, /property="og:price:currency" content="IDR"/);
  assert.match(html, /name="twitter:site" content="@oerbanstore"/);
  assert.match(html, /name="twitter:image:src"/);
  assert.match(html, /application\/ld\+json/);

  const missingProd = await buildOgPayloadForPath('/produk/non-existent-slug-999', origin);
  assert.equal(missingProd.notFound, true);
  assert.equal(missingProd.noindex, true);
  const missingHtml = renderOgHtmlDocument(missingProd, origin);
  assert.match(missingHtml, /name="robots" content="noindex, nofollow"/);

  for (const [productId, relPath] of Object.entries(LOCAL_ID_TO_OG_IMAGE)) {
    const resolved = resolveProductOgImage(`local:${productId}`, productId, origin);
    assert.equal(resolved, `${origin}${relPath}`);
    const diskPath = path.resolve(process.cwd(), 'public', relPath.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(diskPath), `Missing OG product asset on disk: ${relPath}`);
  }

  const xml = renderSitemapXml([
    { loc: `${origin}/store`, lastmod: '2026-12-27', changefreq: 'daily', priority: '0.95' },
  ]);
  assert.match(xml, /<loc>https:\/\/www\.oerbanstore\.my\.id\/store<\/loc>/);
  assert.match(xml, /<lastmod>2026-12-27<\/lastmod>/);

  assert.equal(escapeHtmlAttr('<script>"test"</script>'), '&lt;script&gt;&quot;test&quot;&lt;/script&gt;');
});
