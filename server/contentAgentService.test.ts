import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getContentFeed,
  normalizeGeneratedAgentItems,
  resolveEditorialThumbnail,
  slugifyEditorialTitle,
} from './contentAgentService.ts';

test('slugifyEditorialTitle produces clean URL-safe slugs with optional edition suffix', () => {
  assert.equal(
    slugifyEditorialTitle('Quiet Utility 2026: Tren Gaya Urban!', '2026-12-27'),
    'quiet-utility-2026-tren-gaya-urban-2026-12-27'
  );
  assert.equal(slugifyEditorialTitle('   ', '2026-12-27'), 'editorial-harian-2026-12-27');
});

test('resolveEditorialThumbnail only allows safe local /editorial/ assets and falls back by type/topic', () => {
  assert.equal(
    resolveEditorialThumbnail('news', 'trends', '/editorial/editorial_trends_news.webp'),
    '/editorial/editorial_trends_news.webp'
  );
  assert.equal(
    resolveEditorialThumbnail('research', 'habit', 'https://evil.example.com/x.png'),
    '/editorial/editorial_habit_research.webp'
  );
  assert.equal(
    resolveEditorialThumbnail('video', 'lifestyle', '/editorial/../secret.png'),
    '/editorial/editorial_lifestyle_video.webp'
  );
});

test('normalizeGeneratedAgentItems sanitizes model output and enforces unique slugs and safe fields', () => {
  const normalized = normalizeGeneratedAgentItems(
    [
      {
        title: 'Tren Kebiasaan Pagi Minimalis',
        excerpt: 'Ringkasan padat tentang kebiasaan pagi berbasis sains.',
        body: 'Paragraf pertama membahas kebiasaan pagi yang efektif untuk pekerja urban di kota besar. '.repeat(3),
        keyTakeaways: ['Poin 1', 'Poin 2'],
        contentType: 'research',
        topic: 'habit',
        readTimeMinutes: 5,
        relatedProductSlugs: ['heavyweight-boxy-tee-charcoal', '../invalid-slug'],
      },
      {
        title: 'Invalid short body',
        excerpt: 'Short',
        body: 'Too short',
      },
    ],
    '2026-12-27',
    'gemini-3.5-flash-lite'
  );

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].contentType, 'research');
  assert.equal(normalized[0].topic, 'habit');
  assert.equal(normalized[0].editionDate, '2026-12-27');
  assert.deepEqual(normalized[0].relatedProductSlugs, ['heavyweight-boxy-tee-charcoal']);
  assert.ok(normalized[0].thumbnailUrl.startsWith('/editorial/'));
});

test('getContentFeed returns curated daily feed supporting type and topic filtering', async () => {
  const fullFeed = await getContentFeed({ autoSyncDaily: false });
  assert.ok(fullFeed.items.length >= 4);
  assert.match(fullFeed.editionDate, /^\d{4}-\d{2}-\d{2}$/);

  const newsFeed = await getContentFeed({ contentType: 'news', autoSyncDaily: false });
  assert.ok(newsFeed.items.length >= 1);
  assert.ok(newsFeed.items.every((item) => item.contentType === 'news'));

  const habitFeed = await getContentFeed({ topic: 'habit', autoSyncDaily: false });
  assert.ok(habitFeed.items.length >= 1);
  assert.ok(habitFeed.items.every((item) => item.topic === 'habit'));
});
