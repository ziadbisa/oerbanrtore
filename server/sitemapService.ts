import { createClient } from '@supabase/supabase-js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { URBAN_SEED_CONTENTS } from '../src/data/urbanCurationData.ts';
import { resolveAllowedMidtransFinishOrigin } from '../src/utils/midtrans.ts';
import { DEFAULT_SITE_ORIGIN } from '../src/utils/seo.ts';
import { resolveEnvValue } from './httpUtils.ts';

export interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

const FALLBACK_PRODUCT_SLUGS: string[] = [
  'heavyweight-boxy-tee-charcoal',
  'cropped-utility-jacket-stone-grey',
  'relaxed-cargo-pants-olive-drab',
  'boxy-ripstop-workshirt-obsidian',
  'relaxed-poplin-overshirt-chalk',
  'urban-6-panel-washed-cap-obsidian',
  'clean-structured-bucket-hat-sand',
  'tailored-pleated-wide-trousers-espresso',
  'vulcanized-canvas-low-sneakers-bone-gum',
  'minimalist-court-leather-sneakers-white',
  'ripstop-matte-crossbody-sling-bag',
  'minimalist-matte-steel-field-watch',
  'soft-pebble-leather-shoulder-bag-dove',
  'dainty-titanium-snake-chain-necklace-gold',
  'ceramide-barrier-repair-night-serum-30ml',
  'invisible-daily-uv-sunscreen-gel-spf35',
  'oil-control-foamy-facial-wash-300ml',
  'obsidian-cedar-eau-de-parfum-100ml',
  'natural-rose-quartz-gua-sha-facial-roller-set',
  'luxury-marble-makeup-grooming-brush-set',
  'precision-cordless-hair-beard-trimmer-matte',
  'compact-handheld-garment-fabric-steamer',
];

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDate(value?: string | null): string | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return undefined;
  return d.toISOString().slice(0, 10);
}

async function fetchActiveProductEntries(origin: string): Promise<SitemapEntry[]> {
  const supabaseUrl = resolveEnvValue(['supabase_project_url', 'VITE_SUPABASE_URL']);
  const supabaseKey = resolveEnvValue([
    'supabase_publishable_key',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'VITE_SUPABASE_ANON_KEY',
  ]);

  if (supabaseUrl && supabaseKey) {
    try {
      const client = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: {
          fetch: (input, init) =>
            fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(2500) }),
        },
      });
      const { data, error } = await client
        .from('products')
        .select('slug, updated_at')
        .eq('is_active', true)
        .order('sold_count', { ascending: false })
        .limit(500);

      if (!error && Array.isArray(data) && data.length > 0) {
        return data
          .filter((row) => typeof row.slug === 'string' && row.slug.trim().length > 0)
          .map((row) => ({
            loc: `${origin}/produk/${encodeURIComponent(row.slug.trim())}`,
            lastmod: toIsoDate(row.updated_at),
            changefreq: 'weekly' as const,
            priority: '0.8',
          }));
      }
    } catch {
      // Fallback to static slugs if Supabase is temporarily unreachable
    }
  }

  return FALLBACK_PRODUCT_SLUGS.map((slug) => ({
    loc: `${origin}/produk/${slug}`,
    changefreq: 'weekly' as const,
    priority: '0.8',
  }));
}

export function renderSitemapXml(entries: SitemapEntry[]): string {
  const urls = entries
    .map((entry) => {
      const lastmodTag = entry.lastmod ? `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>` : '';
      return `  <url>
    <loc>${escapeXml(entry.loc)}</loc>${lastmodTag}
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;
}

export async function buildSitemapXml(originInput?: string): Promise<string> {
  const origin = (originInput || DEFAULT_SITE_ORIGIN).replace(/\/+$/, '');
  const productEntries = await fetchActiveProductEntries(origin);

  const staticEntries: SitemapEntry[] = [
    { loc: `${origin}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${origin}/store`, changefreq: 'daily', priority: '0.95' },
    { loc: `${origin}/urban`, changefreq: 'daily', priority: '0.9' },
    { loc: `${origin}/urban/fitness`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${origin}/urban/nutrition`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${origin}/urban/skincare`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${origin}/urban/style`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${origin}/urban/habits`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${origin}/panduan-ukuran`, changefreq: 'monthly', priority: '0.7' },
    { loc: `${origin}/kebijakan-retur`, changefreq: 'monthly', priority: '0.6' },
    { loc: `${origin}/kebijakan-privasi`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${origin}/syarat-ketentuan`, changefreq: 'monthly', priority: '0.5' },
  ];

  const urbanArticleEntries: SitemapEntry[] = URBAN_SEED_CONTENTS.map((item) => ({
    loc: `${origin}/urban/${item.pillar}/${item.slug}`,
    changefreq: 'weekly',
    priority: '0.75',
  }));

  return renderSitemapXml([...staticEntries, ...urbanArticleEntries, ...productEntries]);
}

export async function handleSitemapRequest(req: IncomingMessage, res: ServerResponse) {
  const rawForwarded = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(rawForwarded)
    ? rawForwarded[0]
    : rawForwarded || (Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host);
  const requestHost = rawHost ? rawHost.split(',')[0].trim() : null;

  const origin = resolveAllowedMidtransFinishOrigin({
    configuredSiteUrl: resolveEnvValue(['VITE_SITE_URL']),
    requestHost,
  });

  const xml = await buildSitemapXml(origin);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.end(xml);
}
