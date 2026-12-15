import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AI_CHAT_MAX_MESSAGES,
  AI_CHAT_WINDOW_MS,
  buildWhatsAppHandoffUrl,
  consumeQuotaWindow,
  evaluateQuotaWindow,
  extractHeightWeightFromMessage,
  formatCleanChatReply,
  limitToMaxParagraphs,
  normalizeIndonesianWhatsApp,
  segmentChatTextWithProducts,
} from './aiChatUtils.ts';

test('formatCleanChatReply strips asterisks, headings, and markdown clutter cleanly', () => {
  const dirty = `### **Rekomendasi Produk**\n* **Heavyweight Boxy Tee** — \`Rp 189.000\`\n* Size *L* cocok untuk look oversized*\n\n\nSilakan cek di keranjang!`;
  const clean = formatCleanChatReply(dirty);

  assert.equal(clean.includes('*'), false);
  assert.equal(clean.includes('#'), false);
  assert.equal(clean.includes('`'), false);
  assert.match(clean, /- Heavyweight Boxy Tee — Rp 189\.000/);
  assert.match(clean, /- Size L cocok untuk look oversized/);
});

test('quota window allows up to 7 chats and resets 24h after first chat', () => {
  const t0 = 1_700_000_000_000;
  let state = evaluateQuotaWindow(null, t0);
  assert.equal(AI_CHAT_MAX_MESSAGES, 7);
  assert.equal(state.remaining, 7);
  assert.equal(state.exhausted, false);

  for (let i = 0; i < AI_CHAT_MAX_MESSAGES; i += 1) {
    state = consumeQuotaWindow(state, t0 + i * 60_000);
  }

  assert.equal(state.count, 7);
  assert.equal(state.remaining, 0);
  assert.equal(state.exhausted, true);
  assert.equal(state.resetAt, t0 + AI_CHAT_WINDOW_MS);

  // Before 24 hours have passed from t0, quota remains exhausted
  const stillLocked = evaluateQuotaWindow(state, t0 + AI_CHAT_WINDOW_MS - 1_000);
  assert.equal(stillLocked.exhausted, true);
  assert.equal(stillLocked.remaining, 0);

  // At 24 hours after the first chat (t0), quota resets to full 7 chats
  const resetState = evaluateQuotaWindow(state, t0 + AI_CHAT_WINDOW_MS);
  assert.equal(resetState.exhausted, false);
  assert.equal(resetState.remaining, 7);
  assert.equal(resetState.count, 0);
});

test('extractHeightWeightFromMessage parses Indonesian TB/BB inputs reliably', () => {
  assert.deepEqual(extractHeightWeightFromMessage('Kak TB 172 BB 65 pakai size apa?'), {
    heightCm: 172,
    weightKg: 65,
  });
  assert.deepEqual(extractHeightWeightFromMessage('tinggi saya 165cm berat 54kg'), {
    heightCm: 165,
    weightKg: 54,
  });
  assert.equal(extractHeightWeightFromMessage('Ada promo apa kak?'), null);
});

test('normalizeIndonesianWhatsApp validates and formats WA handoff links', () => {
  assert.equal(normalizeIndonesianWhatsApp('0812-3456-7890'), '6281234567890');
  assert.equal(normalizeIndonesianWhatsApp('+62 812 3456 7890'), '6281234567890');
  assert.equal(normalizeIndonesianWhatsApp('12345'), null);

  const url = buildWhatsAppHandoffUrl('6281234567890', '6289911223344', 'Cek stok L');
  assert.match(url, /^https:\/\/wa\.me\/6281234567890\?text=/);
  assert.match(decodeURIComponent(url), /6289911223344/);
});

test('segmentChatTextWithProducts turns product names and /produk/slug links into clickable segments', () => {
  const prods = [
    { name: 'Heavyweight Boxy Tee - Charcoal', slug: 'heavyweight-boxy-tee-charcoal' },
    { name: 'Cropped Utility Jacket - Stone Grey', slug: 'cropped-utility-jacket-stone-grey' },
  ];
  const segments = segmentChatTextWithProducts(
    'Coba cek Heavyweight Boxy Tee - Charcoal atau buka /produk/cropped-utility-jacket-stone-grey sekarang.',
    prods
  );
  const productSegments = segments.filter((s) => s.type === 'product');
  assert.equal(productSegments.length, 2);
  assert.equal(productSegments[0].slug, 'heavyweight-boxy-tee-charcoal');
  assert.equal(productSegments[1].slug, 'cropped-utility-jacket-stone-grey');
});

test('limitToMaxParagraphs cleans asterisks and enforces max 3 paragraphs', () => {
  const raw = '**Paragraf 1** bahan tebal.\n\nParagraf 2 nyaman.\n\nParagraf 3 cocok.\n\nParagraf 4 berlebih.';
  const result = limitToMaxParagraphs(raw, 3);
  assert.equal(result.includes('*'), false);
  assert.equal(result.split(/\n{2,}/).length, 3);
});
