import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOgPayloadForPath,
  escapeHtmlAttr,
  renderOgHtmlDocument,
} from './ogMetaService.ts';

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

  const konten = await buildOgPayloadForPath('/konten', origin);
  assert.equal(konten.canonicalUrl, 'https://www.oerbanstore.my.id/konten');
  assert.match(konten.title, /Konten Edukatif/);

  const produk = await buildOgPayloadForPath('/produk', origin);
  assert.equal(produk.canonicalUrl, 'https://www.oerbanstore.my.id/produk');
  assert.match(produk.title, /Toko Online/);

  const wanita = await buildOgPayloadForPath('/wanita', origin);
  assert.equal(wanita.canonicalUrl, 'https://www.oerbanstore.my.id/wanita');
  assert.match(wanita.title, /Wanita/);

  const pria = await buildOgPayloadForPath('/pria', origin);
  assert.equal(pria.canonicalUrl, 'https://www.oerbanstore.my.id/pria');
  assert.match(pria.title, /Pria/);
});

test('buildOgPayloadForPath emits product OG metadata and renders XSS-safe HTML document', async () => {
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

  assert.equal(escapeHtmlAttr('<script>"test"</script>'), '&lt;script&gt;&quot;test&quot;&lt;/script&gt;');
});
