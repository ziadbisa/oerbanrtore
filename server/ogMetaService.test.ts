import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOgPayloadForPath,
  escapeHtmlAttr,
  renderOgHtmlDocument,
} from './ogMetaService.ts';

test('buildOgPayloadForPath emits complete website OG and Twitter metadata for home and static routes', async () => {
  const origin = 'https://oerbanrtore.vercel.app';
  const home = await buildOgPayloadForPath('/', origin);
  assert.equal(home.ogType, 'website');
  assert.equal(home.canonicalUrl, 'https://oerbanrtore.vercel.app/');
  assert.equal(home.imageUrl, 'https://oerbanrtore.vercel.app/og-banner.png');
  assert.equal(home.imageMimeType, 'image/png');
  assert.equal(home.imageWidth, 1200);
  assert.equal(home.imageHeight, 630);

  const sizeGuide = await buildOgPayloadForPath('/panduan-ukuran', origin);
  assert.equal(sizeGuide.canonicalUrl, 'https://oerbanrtore.vercel.app/panduan-ukuran');
  assert.match(sizeGuide.title, /Panduan Ukuran/);
});

test('buildOgPayloadForPath emits product OG metadata and renders XSS-safe HTML document', async () => {
  const origin = 'https://oerbanrtore.vercel.app';
  const prod = await buildOgPayloadForPath('/produk/heavyweight-boxy-tee-charcoal', origin);
  assert.equal(prod.ogType, 'product');
  assert.equal(prod.productPrice, 189000);
  assert.equal(prod.productAvailability, 'instock');
  assert.equal(prod.imageMimeType, 'image/webp');
  assert.match(prod.imageUrl, /^https:\/\/oerbanrtore\.vercel\.app\/og-products\/boxy-tee-charcoal\.webp$/);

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
