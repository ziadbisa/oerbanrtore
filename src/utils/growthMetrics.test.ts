import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateLpScorecardRows,
  buildLandingPageShareUrl,
  computeGrossMarginPct,
  computeUnitEconomicsSummary,
  formatStructuredDiagnosisAsText,
  parseStructuredSalesInsight,
  sanitizeLandingPageSlug,
} from './growthMetrics.ts';

test('sanitizeLandingPageSlug and buildLandingPageShareUrl produce safe UTM promo links', () => {
  assert.equal(sanitizeLandingPageSlug('  Boxy Tee Promo!! 2027  '), 'boxy-tee-promo-2027');
  assert.equal(sanitizeLandingPageSlug('---hello___world---'), 'helloworld');

  const url = buildLandingPageShareUrl({
    origin: 'https://www.oerbanstore.my.id/',
    slug: 'Boxy Tee Promo',
    utmSource: 'Meta',
    utmCampaign: 'q1_launch',
  });
  assert.equal(
    url,
    'https://www.oerbanstore.my.id/lp/boxy-tee-promo?utm_source=meta&utm_campaign=q1_launch'
  );
});

test('computeGrossMarginPct and computeUnitEconomicsSummary calculate IDR ROAS, POAS, and Net Profit accurately', () => {
  assert.equal(computeGrossMarginPct(200000, 80000), 60);
  assert.equal(computeGrossMarginPct(0, 50000), 0);

  const summary = computeUnitEconomicsSummary({
    paidRevenueIdr: 2000000,
    totalCogsIdr: 800000,
    totalAdSpendIdr: 500000,
    paidOrdersCount: 10,
    pageViews: 250,
  });

  assert.equal(summary.grossProfitIdr, 1200000);
  assert.equal(summary.grossMarginPct, 60);
  assert.equal(summary.netContributionProfitIdr, 700000);
  assert.equal(summary.roas, 4);
  assert.equal(summary.poas, 2.4);
  assert.equal(summary.cvrPct, 4);
});

test('aggregateLpScorecardRows rolls up multi-day SQL view rows per landing page cleanly', () => {
  const rows = aggregateLpScorecardRows([
    {
      landing_page_id: 'lp-1',
      slug: 'boxy-tee-promo',
      landing_page_title: 'Boxy Tee Promo',
      landing_page_status: 'published',
      primary_product_id: 'boxy-tee-charcoal',
      page_views: 100,
      checkout_starts: 12,
      total_orders: 5,
      paid_orders: 4,
      failed_orders: 1,
      paid_revenue_idr: 800000,
      total_cogs_idr: 320000,
      total_ad_spend_idr: 200000,
    },
    {
      landing_page_id: 'lp-1',
      slug: 'boxy-tee-promo',
      landing_page_title: 'Boxy Tee Promo',
      landing_page_status: 'published',
      primary_product_id: 'boxy-tee-charcoal',
      page_views: 100,
      checkout_starts: 8,
      total_orders: 4,
      paid_orders: 4,
      failed_orders: 0,
      paid_revenue_idr: 800000,
      total_cogs_idr: 320000,
      total_ad_spend_idr: 200000,
    },
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].pageViews, 200);
  assert.equal(rows[0].paidOrders, 8);
  assert.equal(rows[0].cvrPct, 4);
  assert.equal(rows[0].paidRevenueIdr, 1600000);
  assert.equal(rows[0].grossProfitIdr, 960000);
  assert.equal(rows[0].netContributionProfitIdr, 560000);
  assert.equal(rows[0].roas, 4);
  assert.equal(rows[0].poas, 2.4);
});

test('parseStructuredSalesInsight parses 4-pillar Gemini JSON safely and strips markdown noise', () => {
  const raw = '```json\n' +
    JSON.stringify({
      descriptive: '**Omzet lunas** mencapai Rp 1.600.000 dengan margin 60%.',
      diagnostic: 'Konversi masih tertahan pada 2 order expired.',
      predictive: 'Stok ukuran L berisiko habis dalam 7 hari.',
      prescriptive: [
        {
          title: 'Restock Ukuran L',
          priority: 'high',
          target: 'Boxy Tee Charcoal',
          expectedImpact: 'Menjaga omzet harian tetap stabil',
          actionStep: 'Tambah stok ukuran L minimal 15 pcs minggu ini.',
        },
      ],
    }) +
    '\n```';

  const parsed = parseStructuredSalesInsight(raw);
  assert.ok(parsed);
  assert.equal(parsed.descriptive.includes('*'), false);
  assert.equal(parsed.prescriptive.length, 1);
  assert.equal(parsed.prescriptive[0].priority, 'high');

  const formatted = formatStructuredDiagnosisAsText(parsed);
  assert.ok(formatted.includes('DESCRIPTIVE'));
  assert.ok(formatted.includes('PRESCRIPTIVE'));
  assert.equal(parseStructuredSalesInsight('not valid json'), null);
});
