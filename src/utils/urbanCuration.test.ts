import assert from 'node:assert/strict';
import test from 'node:test';
import {
  URBAN_CONTENT_SOURCES,
  URBAN_SEED_CONTENTS,
  URBAN_TAG_DICTIONARY,
  VALID_TAG_SLUG_SET,
} from '../data/urbanCurationData.ts';
import { isSafePublicFeedUrl, parseFeedXmlItems } from '../../server/urbanPipelineService.ts';
import {
  evaluateContentQualityGate,
  filterValidTagSlugs,
  normalizeCanonicalUrl,
  rankUrbanContentsByMatchScore,
  toSafeYouTubeEmbedUrl,
  validateEditorialOutput,
} from './urbanCuration.ts';

test('AC1: Whitelist separates auto-ingest sources from evergreen references like James Clear', () => {
  const jamesClear = URBAN_CONTENT_SOURCES.find((s) => s.sourceKey === 'james_clear_evergreen');
  assert.ok(jamesClear);
  assert.equal(jamesClear.isAutoIngest, false);

  const labMuffin = URBAN_CONTENT_SOURCES.find((s) => s.sourceKey === 'lab_muffin_rss');
  assert.ok(labMuffin);
  assert.equal(labMuffin.isAutoIngest, true);
  assert.equal(labMuffin.tier, 1);

  const unlistedResult = evaluateContentQualityGate({
    isWhitelistedSource: false,
    sourceTier: 2,
    sourceType: 'rss_article',
    title: 'Random blog post',
    bodyOrTranscript: 'word '.repeat(400),
  });
  assert.equal(unlistedResult.pipelineStatus, 'REJECTED');
  assert.equal(unlistedResult.redFlagSeverity, 'HARD');
});

test('AC2: Duplicate detection and canonical URL normalization prevent duplicate ingestion', () => {
  const cleanUrl = normalizeCanonicalUrl(
    'https://labmuffin.com/sunscreen-guide/?utm_source=ig&utm_medium=social#top'
  );
  assert.equal(cleanUrl, 'https://labmuffin.com/sunscreen-guide');

  const dup = evaluateContentQualityGate({
    isWhitelistedSource: true,
    sourceTier: 1,
    sourceType: 'rss_article',
    isDuplicate: true,
    title: 'Duplicate post',
    bodyOrTranscript: 'word '.repeat(400),
  });
  assert.equal(dup.pipelineStatus, 'REJECTED');
});

test('AC3: Hard Red-Flag auto-rejects while Tier 2 Soft Clickbait routes to HUMAN_REVIEW', () => {
  const hardFlag = evaluateContentQualityGate({
    isWhitelistedSource: true,
    sourceTier: 2,
    sourceType: 'youtube_channel',
    title: 'Turun 10 Kg Tanpa Olahraga & Detox Racun',
    bodyOrTranscript: 'Penjelasan panjang '.repeat(120),
    publishedAt: new Date().toISOString(),
  });
  assert.equal(hardFlag.pipelineStatus, 'REJECTED');
  assert.equal(hardFlag.redFlagSeverity, 'HARD');
  assert.equal(hardFlag.breakdown.redFlagPenalty, 50);

  const softFlag = evaluateContentQualityGate({
    isWhitelistedSource: true,
    sourceTier: 2,
    sourceType: 'youtube_channel',
    title: '10 Strategi Turun Berat Badan dalam 1 Minggu',
    bodyOrTranscript:
      'Referensi jurnal pubmed dan studi klinis defisit kalori sehat jangka panjang. '.repeat(35),
    publishedAt: new Date().toISOString(),
  });
  assert.equal(softFlag.redFlagSeverity, 'SOFT');
  assert.equal(softFlag.breakdown.redFlagPenalty, 10);
  assert.equal(softFlag.pipelineStatus, 'HUMAN_REVIEW');
  assert.ok(softFlag.qualityScore >= 60);

  const cleanTier1 = evaluateContentQualityGate({
    isWhitelistedSource: true,
    sourceTier: 1,
    sourceType: 'rss_article',
    title: 'Systematic Review of Resistance Training Volume',
    bodyOrTranscript: 'Randomized controlled trial doi.org/10.1000/test. '.repeat(90),
    publishedAt: new Date().toISOString(),
  });
  assert.equal(cleanTier1.qualityScore, 100);
  assert.equal(cleanTier1.pipelineStatus, 'READY_FOR_SYNTHESIS');
});

test('AC4 & AC5: Editorial validation enforces 3-5 TLDR points, action_today, and closed tag dictionary', () => {
  const invalidDraft = validateEditorialOutput(
    {
      title: 'Judul Terlalu Pendek',
      contentFormat: 'playbook',
      tldrPoints: ['Poin 1', 'Poin 2'], // Invalid: only 2 points
      bodyMarkdown: 'Body valid panjang '.repeat(12),
      actionToday: 'Pendek', // Invalid: < 10 chars
      primarySourceUrl: 'https://labmuffin.com/test',
      primarySourceLabel: 'Lab Muffin',
      tagSlugs: ['oily_skin', 'hallucinated_llm_tag'],
    },
    VALID_TAG_SLUG_SET
  );
  assert.equal(invalidDraft.valid, false);

  const validDraft = validateEditorialOutput(
    {
      title: 'Panduan Sunscreen Iklim Tropis Berbasis Bukti',
      contentFormat: 'fact_check',
      verdictBadge: 'PROVEN',
      tldrPoints: ['Poin pertama jelas', 'Poin kedua jelas', 'Poin ketiga jelas'],
      bodyMarkdown: 'Penjelasan berbasis bukti ilmiah dermatologi untuk iklim tropis. '.repeat(5),
      actionToday: 'Oleskan sunscreen SPF 35+ takaran 2 ruas jari besok pagi sebelum beraktivitas.',
      primarySourceUrl: 'https://labmuffin.com/test',
      primarySourceLabel: 'Lab Muffin Beauty Science',
      tagSlugs: ['oily_skin', 'spf30_plus', 'tag_liar_dari_llm'],
    },
    VALID_TAG_SLUG_SET
  );
  assert.equal(validDraft.valid, true);
  if (validDraft.valid) {
    assert.deepEqual(validDraft.sanitized.tagSlugs, ['oily_skin', 'spf30_plus']);
  }

  assert.deepEqual(
    filterValidTagSlugs(['oily_skin', 'NOT_A_TAG', 'acne_control'], VALID_TAG_SLUG_SET),
    ['oily_skin', 'acne_control']
  );
  assert.ok(URBAN_TAG_DICTIONARY.length >= 75);
});

test('AC6: Deterministic recommendation eliminates conflicting dry_skin content and ranks by matchScore DESC', () => {
  const syntheticDryOnly = {
    ...URBAN_SEED_CONTENTS[4],
    id: 'dry-only-test',
    slug: 'dry-skin-exclusive-guide',
    qualityScore: 99,
    tagSlugs: ['dry_skin', 'skin_barrier', 'ceramide'],
  };
  const ranked = rankUrbanContentsByMatchScore([...URBAN_SEED_CONTENTS, syntheticDryOnly], {
    pillar: 'skincare',
    hardAttributes: ['oily_skin'],
    goals: ['acne_control'],
  });

  assert.equal(
    ranked.some((r) => r.content.id === 'dry-only-test'),
    false
  );
  assert.ok(ranked.length >= 1);
  assert.equal(ranked[0].content.slug, 'rutinitas-skincare-3-langkah-kulit-berminyak-tropis');
  for (let i = 1; i < ranked.length; i += 1) {
    assert.ok(ranked[i - 1].matchScore >= ranked[i].matchScore);
  }
});

test('Feed XML parser and YouTube privacy embed URL helper behave safely', () => {
  const rss = `
    <rss><channel>
      <item>
        <title><![CDATA[Evidence Based Strength Training]]></title>
        <link>https://www.sciencedaily.com/releases/2026/12/test.htm</link>
        <description>Peer-reviewed study details.</description>
        <pubDate>Tue, 22 Dec 2026 08:00:00 GMT</pubDate>
      </item>
    </channel></rss>
  `;
  const parsed = parseFeedXmlItems(rss);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, 'Evidence Based Strength Training');

  assert.equal(
    toSafeYouTubeEmbedUrl('https://www.youtube.com/watch?v=abc123XYZ00'),
    'https://www.youtube-nocookie.com/embed/abc123XYZ00'
  );
  assert.equal(toSafeYouTubeEmbedUrl('javascript:alert(1)'), null);
});

test('Security: isSafePublicFeedUrl permits HTTPS public feeds and blocks SSRF/internal hosts', () => {
  assert.equal(isSafePublicFeedUrl('https://labmuffin.com/feed/'), true);
  assert.equal(
    isSafePublicFeedUrl('https://www.youtube.com/feeds/videos.xml?channel_id=UC123456'),
    true
  );

  assert.equal(isSafePublicFeedUrl('http://labmuffin.com/feed/'), false);
  assert.equal(isSafePublicFeedUrl('https://localhost/feed'), false);
  assert.equal(isSafePublicFeedUrl('https://127.0.0.1/feed'), false);
  assert.equal(isSafePublicFeedUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafePublicFeedUrl('https://10.0.0.1/internal'), false);
  assert.equal(isSafePublicFeedUrl('https://192.168.1.1/admin'), false);
  assert.equal(isSafePublicFeedUrl('https://172.16.0.5/rss'), false);
  assert.equal(isSafePublicFeedUrl('https://[::1]/feed'), false);
  assert.equal(isSafePublicFeedUrl('https://metadata.internal/feed'), false);
  assert.equal(isSafePublicFeedUrl('file:///etc/passwd'), false);
});
