import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AI_CHAT_MAX_MESSAGES,
  AI_CHAT_WINDOW_MS,
  consumeQuotaWindow,
  evaluateQuotaWindow,
  extractHeightWeightFromMessage,
  formatCleanChatReply,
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

test('quota window allows up to 12 chats and resets 24h after first chat', () => {
  const t0 = 1_700_000_000_000;
  let state = evaluateQuotaWindow(null, t0);
  assert.equal(state.remaining, AI_CHAT_MAX_MESSAGES);
  assert.equal(state.exhausted, false);

  for (let i = 0; i < AI_CHAT_MAX_MESSAGES; i += 1) {
    state = consumeQuotaWindow(state, t0 + i * 60_000);
  }

  assert.equal(state.count, 12);
  assert.equal(state.remaining, 0);
  assert.equal(state.exhausted, true);
  assert.equal(state.resetAt, t0 + AI_CHAT_WINDOW_MS);

  // Before 24 hours have passed from t0, quota remains exhausted
  const stillLocked = evaluateQuotaWindow(state, t0 + AI_CHAT_WINDOW_MS - 1_000);
  assert.equal(stillLocked.exhausted, true);
  assert.equal(stillLocked.remaining, 0);

  // At 24 hours after the first chat (t0), quota resets to full 12 chats
  const resetState = evaluateQuotaWindow(state, t0 + AI_CHAT_WINDOW_MS);
  assert.equal(resetState.exhausted, false);
  assert.equal(resetState.remaining, 12);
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
