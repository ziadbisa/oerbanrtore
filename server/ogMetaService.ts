import { createClient } from '@supabase/supabase-js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { GarmentSize, Product } from '../src/types.ts';
import { formatIDR } from '../src/utils/formatters.ts';
import { resolveAllowedMidtransFinishOrigin } from '../src/utils/midtrans.ts';
import { isSafeInternalPath } from '../src/utils/security.ts';
import {
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_SITE_DESCRIPTION,
  DEFAULT_SITE_NAME,
  DEFAULT_SITE_TITLE,
  DEFAULT_TWITTER_HANDLE,
  buildCanonicalUrl,
  buildHomeJsonLd,
  buildProductJsonLd,
  inferImageMimeType,
  truncateMetaDescription,
} from '../src/utils/seo.ts';
import { resolveEnvValue } from './httpUtils.ts';

interface StaticSeedProduct {
  id: string;
  slug: string;
  name: string;
  category: 'PRIA' | 'WANITA' | 'UNISEX';
  price: number;
  rating: number | null;
  soldCount: number;
  soldOut?: boolean;
  image: string;
  imageAlt: string;
  fabricSpec: string;
  fitSilhouette: string;
  description: string;
  colorway: string;
}

const FALLBACK_PRODUCTS: StaticSeedProduct[] = [
  {
    id: 'boxy-tee-charcoal',
    slug: 'heavyweight-boxy-tee-charcoal',
    name: 'Heavyweight Boxy Tee - Charcoal',
    category: 'PRIA',
    price: 189000,
    rating: 4.9,
    soldCount: 78,
    image: '/og-products/boxy-tee-charcoal.webp',
    imageAlt: 'Flatlay studio kaos boxy heavyweight warna charcoal dengan kerah tebal dan potongan presisi',
    fabricSpec: '100% Heavy Combed Cotton 24s',
    fitSilhouette: 'Boxy Oversized',
    colorway: 'Washed Charcoal',
    description:
      'Kaos boxy berstruktur dengan bahan katun tebal yang jatuh tegas tanpa menerawang dan kerah rib 3cm anti-melar.',
  },
  {
    id: 'utility-jacket-stone',
    slug: 'cropped-utility-jacket-stone-grey',
    name: 'Cropped Utility Jacket - Stone Grey',
    category: 'WANITA',
    price: 349000,
    rating: 5.0,
    soldCount: 142,
    image: '/og-products/utility-jacket-stone.webp',
    imageAlt: 'Jaket utilitas potongan crop warna abu batu dengan resleting hitam matte dan saku kargo simetris',
    fabricSpec: 'Water-Repellent Cotton Twill',
    fitSilhouette: 'Cropped Boxy',
    colorway: 'Stone Grey',
    description:
      'Jaket utilitas berpotongan cropped dengan dua saku dada bervolume, resleting YKK two-way matte black, dan lapisan breathable.',
  },
  {
    id: 'cargo-pants-olive',
    slug: 'relaxed-cargo-pants-olive-drab',
    name: 'Relaxed Cargo Pants - Olive Drab',
    category: 'PRIA',
    price: 279000,
    rating: 4.8,
    soldCount: 64,
    image: '/og-products/cargo-pants-olive.webp',
    imageAlt: 'Celana kargo relaxed fit warna olive drab dengan lipatan lutut ergonomis dan belt webbing',
    fabricSpec: 'Heavy Ripstop Cotton',
    fitSilhouette: 'Relaxed Wide Straight',
    colorway: 'Olive Drab',
    description:
      'Celana kargo siluet lurus lebar dengan lipatan artikulasi lutut, sabuk webbing terintegrasi, dan saku gusseted.',
  },
  {
    id: 'acid-hoodie-sand',
    slug: 'acid-wash-hoodie-vintage-sand',
    name: 'Acid-Wash Hoodie - Vintage Sand',
    category: 'UNISEX',
    price: 319000,
    rating: null,
    soldCount: 210,
    soldOut: true,
    image: '/og-products/acid-hoodie-sand.webp',
    imageAlt: 'Hoodie oversized acid wash warna pasir antik dengan detail raw hem',
    fabricSpec: 'Heavyweight Fleece Terry',
    fitSilhouette: 'Drop-Shoulder Oversized',
    colorway: 'Vintage Sand',
    description:
      'Hoodie fleece tebal dengan proses enzyme acid-wash eksklusif dan detail raw hem pada pinggang serta manset.',
  },
  {
    id: 'ripstop-workshirt-obsidian',
    slug: 'boxy-ripstop-workshirt-obsidian',
    name: 'Boxy Ripstop Workshirt - Obsidian',
    category: 'UNISEX',
    price: 249000,
    rating: 4.9,
    soldCount: 41,
    image: '/og-products/ripstop-workshirt-obsidian.webp',
    imageAlt: 'Kemeja kerja boxy lengan pendek bahan ripstop hitam obsidian dengan saku dada utilitas',
    fabricSpec: 'Micro-Grid Cotton Ripstop',
    fitSilhouette: 'Boxy Camp Collar',
    colorway: 'Obsidian Black',
    description:
      'Kemeja kerja lengan pendek dari tenunan micro-grid ripstop yang ringan namun tahan sobek dengan dua saku utilitas simetris.',
  },
  {
    id: 'urban-twill-cap-obsidian',
    slug: 'urban-6-panel-washed-cap-obsidian',
    name: 'Urban 6-Panel Washed Cap - Obsidian',
    category: 'PRIA',
    price: 139000,
    rating: 4.9,
    soldCount: 134,
    image: '/og-products/cap-obsidian.webp',
    imageAlt: 'Topi baseball 6-panel katun twill hitam obsidian dengan pengait belakang adjustable',
    fabricSpec: 'Washed Cotton Twill 320 GSM',
    fitSilhouette: 'Unstructured Low-Crown (56–61 cm)',
    colorway: 'Obsidian Black',
    description:
      'Topi 6-panel berbahan washed cotton twill lembut dan ringan dengan strap gesper metal adjustable.',
  },
  {
    id: 'titanium-snake-necklace-gold',
    slug: 'dainty-titanium-snake-chain-necklace-gold',
    name: 'Dainty Titanium Snake Necklace - 18K Gold',
    category: 'WANITA',
    price: 159000,
    rating: 5.0,
    soldCount: 196,
    image: '/og-products/necklace-gold.webp',
    imageAlt: 'Kalung rantai pipih herringbone titanium wanita lapis emas 18K',
    fabricSpec: '316L Titanium Steel · 18K Gold Plated',
    fitSilhouette: '42 cm + 5 cm Extender · Anti-Karat',
    colorway: '18K Warm Gold',
    description:
      'Kalung rantai herringbone titanium tahan air, anti-karat, dan hypoallergenic untuk kulit sensitif.',
  },
];

export function escapeHtmlAttr(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function serializeJsonLdSafe(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export const LOCAL_ID_TO_OG_IMAGE: Record<string, string> = {
  'acid-hoodie-sand': '/og-products/acid-hoodie-sand.webp',
  'boxy-tee-charcoal': '/og-products/boxy-tee-charcoal.webp',
  'clean-bucket-hat-sand': '/og-products/bucket-hat-sand.webp',
  'urban-twill-cap-obsidian': '/og-products/cap-obsidian.webp',
  'cargo-pants-olive': '/og-products/cargo-pants-olive.webp',
  'precision-cordless-trimmer': '/og-products/cordless-trimmer.webp',
  'minimal-court-sneakers-white': '/og-products/court-sneakers-white.webp',
  'salises-oil-control-facewash': '/og-products/facewash-salises.webp',
  'field-watch-steel': '/og-products/field-watch-steel.webp',
  'compact-garment-steamer': '/og-products/garment-steamer.webp',
  'rose-quartz-guasha-set': '/og-products/guasha-rose-quartz.webp',
  'vanity-brush-grooming-tools': '/og-products/marble-brush-tools.webp',
  'titanium-snake-necklace-gold': '/og-products/necklace-gold.webp',
  'barrier-night-serum-30ml': '/og-products/night-serum.webp',
  'obsidian-cedar-edp-100ml': '/og-products/obsidian-cedar-edp-100ml.jpg',
  'pebble-leather-bag-dove': '/og-products/pebble-bag-dove.webp',
  'pleated-trousers-espresso': '/og-products/pleated-trousers-espresso.webp',
  'poplin-shirt-chalk': '/og-products/poplin-shirt-chalk.webp',
  'ripstop-workshirt-obsidian': '/og-products/ripstop-workshirt-obsidian.webp',
  'ripstop-sling-bag-matte': '/og-products/sling-bag-matte.webp',
  'vulcanized-low-sneakers-bone': '/og-products/sneakers-bone.webp',
  'daily-sunscreen-spf35': '/og-products/sunscreen-gel.webp',
  'utility-jacket-stone': '/og-products/utility-jacket-stone.webp',
};

export function resolveProductOgImage(imageUrl: string, productId: string, origin: string): string {
  if (/^https?:\/\//i.test(imageUrl)) {
    return imageUrl;
  }
  if (imageUrl.startsWith('local:')) {
    const id = imageUrl.slice('local:'.length);
    const mapped = LOCAL_ID_TO_OG_IMAGE[id] || LOCAL_ID_TO_OG_IMAGE[productId];
    if (mapped) {
      return `${origin}${mapped}`;
    }
    return `${origin}${DEFAULT_OG_IMAGE_PATH}`;
  }
  if (imageUrl.startsWith('/')) {
    return `${origin}${imageUrl}`;
  }
  const mapped = LOCAL_ID_TO_OG_IMAGE[productId];
  if (mapped) {
    return `${origin}${mapped}`;
  }
  const fallback = FALLBACK_PRODUCTS.find((p) => p.id === productId);
  return fallback ? `${origin}${fallback.image}` : `${origin}${DEFAULT_OG_IMAGE_PATH}`;
}

async function fetchProductBySlugForOg(slug: string, origin: string): Promise<Product | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;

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
        .select('id, slug, name, category, price, rating, sold_count, image_url, image_alt, fabric_spec, fit_silhouette, description, colorway, product_variants(size, stock)')
        .eq('slug', cleanSlug)
        .eq('is_active', true)
        .maybeSingle();

      if (!error && data) {
        const variants = (data.product_variants || []) as Array<{ size: GarmentSize; stock: number }>;
        const totalStock = variants.reduce((sum, v) => sum + Math.max(0, v.stock || 0), 0);
        return {
          id: data.id,
          slug: data.slug,
          name: data.name,
          category: data.category,
          filterTags: ['Semua'],
          price: data.price,
          rating: data.rating !== null ? Number(data.rating) : null,
          soldCount: data.sold_count || 0,
          soldOut: variants.length > 0 ? totalStock === 0 : false,
          image: resolveProductOgImage(data.image_url, data.id, origin),
          imageAlt: data.image_alt || data.name,
          fabricSpec: data.fabric_spec,
          fitSilhouette: data.fit_silhouette,
          description: data.description,
          colorway: data.colorway,
          measurements: {} as Product['measurements'],
        };
      }
    } catch {
      // Fallback safely to static seed data
    }
  }

  const seed = FALLBACK_PRODUCTS.find((p) => p.slug === cleanSlug || p.id === cleanSlug);
  if (!seed) return null;

  return {
    id: seed.id,
    slug: seed.slug,
    name: seed.name,
    category: seed.category,
    filterTags: ['Semua'],
    price: seed.price,
    rating: seed.rating,
    soldCount: seed.soldCount,
    soldOut: seed.soldOut,
    image: `${origin}${seed.image}`,
    imageAlt: seed.imageAlt,
    fabricSpec: seed.fabricSpec,
    fitSilhouette: seed.fitSilhouette,
    description: seed.description,
    colorway: seed.colorway,
    measurements: {} as Product['measurements'],
  };
}

export interface OgRenderPayload {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: 'website' | 'product';
  imageUrl: string;
  imageAlt: string;
  imageMimeType: string;
  imageWidth?: number;
  imageHeight?: number;
  productPrice?: number;
  productAvailability?: 'instock' | 'oos';
  productCategory?: string;
  notFound?: boolean;
  noindex?: boolean;
  jsonLd: Record<string, unknown>;
}

export async function buildOgPayloadForPath(rawPath: string, origin: string): Promise<OgRenderPayload> {
  const safePath = isSafeInternalPath(rawPath) ? rawPath.split('?')[0].split('#')[0] : '/';
  const normalizedPath = safePath === '/' ? '/' : safePath.replace(/\/+$/, '');

  if (normalizedPath.startsWith('/produk/')) {
    const slug = normalizedPath.slice('/produk/'.length).split('/')[0] || '';
    const product = await fetchProductBySlugForOg(slug, origin);
    if (product) {
      const priceText = formatIDR(product.price);
      const imageUrl = product.image;
      const isDefaultBanner = imageUrl.endsWith(DEFAULT_OG_IMAGE_PATH);
      return {
        title: `${product.name} — ${priceText} | ${DEFAULT_SITE_NAME}`,
        description: truncateMetaDescription(
          `${priceText} · ${product.fabricSpec}, ${product.fitSilhouette}. ${product.description}`,
          158
        ),
        canonicalUrl: buildCanonicalUrl(`/produk/${product.slug}`, origin),
        ogType: 'product',
        imageUrl,
        imageAlt: product.imageAlt,
        imageMimeType: inferImageMimeType(imageUrl),
        imageWidth: isDefaultBanner ? 1200 : undefined,
        imageHeight: isDefaultBanner ? 630 : undefined,
        productPrice: product.price,
        productAvailability: product.soldOut ? 'oos' : 'instock',
        productCategory: product.category,
        jsonLd: buildProductJsonLd(product, origin),
      };
    }

    const bannerUrl = `${origin}${DEFAULT_OG_IMAGE_PATH}`;
    return {
      title: `Produk Tidak Ditemukan | ${DEFAULT_SITE_NAME}`,
      description: 'Produk yang Anda cari tidak tersedia atau telah dihapus dari katalog OerbanStore.',
      canonicalUrl: buildCanonicalUrl('/store', origin),
      ogType: 'website',
      imageUrl: bannerUrl,
      imageAlt: DEFAULT_OG_IMAGE_ALT,
      imageMimeType: 'image/png',
      imageWidth: 1200,
      imageHeight: 630,
      notFound: true,
      noindex: true,
      jsonLd: buildHomeJsonLd(origin),
    };
  }

  const routeMap: Record<
    string,
    { title: string; description: string; path: string; noindex?: boolean }
  > = {
    '/urban': {
      title: `Urban — Kurasi Gaya Hidup Berbasis Bukti | ${DEFAULT_SITE_NAME}`,
      description:
        'Simple, Produktif, Worth It. Kurasi Fitness, Nutrition, Skincare, Style & Habits dari sumber Tier 1 & Tier 2 terverifikasi.',
      path: '/urban',
    },
    '/urban/fitness': {
      title: `Urban Fitness — Latihan Berbasis Riset | ${DEFAULT_SITE_NAME}`,
      description:
        'Panduan latihan berbasis bukti, progressive overload, home workout, dan pemulihan otot.',
      path: '/urban/fitness',
    },
    '/urban/nutrition': {
      title: `Urban Nutrition — Nutrisi Rasional & Menu Lokal | ${DEFAULT_SITE_NAME}`,
      description:
        'Panduan nutrisi berbasis riset, defisit kalori sehat, dan adaptasi menu lokal halal praktis.',
      path: '/urban/nutrition',
    },
    '/urban/skincare': {
      title: `Urban Skincare — Sains Bahan Aktif & Iklim Tropis | ${DEFAULT_SITE_NAME}`,
      description:
        'Rutinitas skincare minimalis 3 langkah, cek fakta sunscreen, dan sains bahan aktif dermatologi.',
      path: '/urban/skincare',
    },
    '/urban/style': {
      title: `Urban Style — Proporsi Tubuh & Capsule Wardrobe | ${DEFAULT_SITE_NAME}`,
      description:
        'Panduan fit pakaian, analisis warna, dan kriteria objektif memilih item dasar yang awet.',
      path: '/urban/style',
    },
    '/urban/habits': {
      title: `Urban Habits — Protokol Tidur, Fokus & Habit Stacking | ${DEFAULT_SITE_NAME}`,
      description:
        'Protokol cahaya sirkadian, fokus mendalam, dan kebiasaan harian berbasis sains tanpa biaya.',
      path: '/urban/habits',
    },
    '/store': {
      title: `Store — Baju, Celana, Sepatu, Aksesori, Skincare, Parfum & Tools | ${DEFAULT_SITE_NAME}`,
      description:
        'Kurasi Store OerbanStore: baju, celana, sepatu, aksesori, skincare, parfum & tools harian dengan pengiriman cepat se-Indonesia.',
      path: '/store',
    },
    '/wanita': {
      title: `Koleksi Wanita Best Seller — Baju, Celana, Sepatu, Aksesori, Skincare & Parfum | ${DEFAULT_SITE_NAME}`,
      description:
        'Kurasi Best Seller Wanita OerbanStore: baju, celana, sepatu, aksesori & perhiasan, skincare, parfum & beauty tools.',
      path: '/store',
    },
    '/pria': {
      title: `Koleksi Pria Best Seller — Baju, Celana, Sepatu, Aksesori, Skincare & Parfum | ${DEFAULT_SITE_NAME}`,
      description:
        'Kurasi Best Seller Pria OerbanStore: baju, celana, sepatu, aksesori, skincare, parfum & grooming tools.',
      path: '/store',
    },
    '/koleksi': {
      title: `Store — Baju, Celana, Sepatu, Aksesori, Skincare, Parfum & Tools | ${DEFAULT_SITE_NAME}`,
      description:
        'Kurasi Store OerbanStore: baju, celana, sepatu, aksesori, skincare, parfum & tools harian dengan pengiriman cepat se-Indonesia.',
      path: '/store',
    },
    '/panduan-ukuran': {
      title: `Panduan Ukuran & Kalkulator Fit BB/TB | ${DEFAULT_SITE_NAME}`,
      description:
        'Anti salah size! Hitung rekomendasi ukuran pakaian otomatis dari tinggi & berat badan plus tabel ukuran flatlay cm presisi 1:1 di OerbanStore.',
      path: '/panduan-ukuran',
    },
    '/kebijakan-retur': {
      title: `Garansi Tukar Size Gratis 7 Hari | ${DEFAULT_SITE_NAME}`,
      description:
        'Salah ukuran pakaian? Tukar size 100% gratis ongkir PP selama 7 hari di OerbanStore. Belanja tanpa ragu dengan proses cepat.',
      path: '/kebijakan-retur',
    },
    '/kebijakan-privasi': {
      title: `Kebijakan Privasi & Perlindungan Data | ${DEFAULT_SITE_NAME}`,
      description:
        'Kebijakan privasi resmi OerbanStore mengenai pengelolaan data pribadi pelanggan, pembayaran Midtrans, serta foto Orkestra AI sesuai UU PDP Indonesia.',
      path: '/kebijakan-privasi',
    },
    '/syarat-ketentuan': {
      title: `Syarat & Ketentuan Belanja | ${DEFAULT_SITE_NAME}`,
      description:
        'Syarat dan ketentuan resmi transaksi, pembayaran Midtrans, ongkos kirim wilayah Indonesia, serta kebijakan retur & refund OerbanStore.',
      path: '/syarat-ketentuan',
    },
  };

  const matchedRoute = routeMap[normalizedPath];
  const title = matchedRoute?.title ?? DEFAULT_SITE_TITLE;
  const description = matchedRoute?.description ?? DEFAULT_SITE_DESCRIPTION;
  const canonicalUrl = buildCanonicalUrl(matchedRoute?.path ?? normalizedPath, origin);
  const bannerUrl = `${origin}${DEFAULT_OG_IMAGE_PATH}`;

  return {
    title,
    description,
    canonicalUrl,
    ogType: 'website',
    imageUrl: bannerUrl,
    imageAlt: DEFAULT_OG_IMAGE_ALT,
    imageMimeType: 'image/png',
    imageWidth: 1200,
    imageHeight: 630,
    noindex: matchedRoute?.noindex,
    jsonLd: buildHomeJsonLd(origin),
  };
}

export function renderOgHtmlDocument(meta: OgRenderPayload, origin: string): string {
  const host = (() => {
    try {
      return new URL(origin).host;
    } catch {
      return 'www.oerbanstore.my.id';
    }
  })();

  const t = escapeHtmlAttr(meta.title);
  const d = escapeHtmlAttr(meta.description);
  const u = escapeHtmlAttr(meta.canonicalUrl);
  const img = escapeHtmlAttr(meta.imageUrl);
  const alt = escapeHtmlAttr(meta.imageAlt);
  const mime = escapeHtmlAttr(meta.imageMimeType);

  const imageDimensionTags =
    meta.imageWidth && meta.imageHeight
      ? `
    <meta property="og:image:width" content="${meta.imageWidth}" />
    <meta property="og:image:height" content="${meta.imageHeight}" />`
      : '';

  const productMetaTags =
    meta.ogType === 'product' && typeof meta.productPrice === 'number'
      ? `
    <meta property="product:brand" content="${escapeHtmlAttr(DEFAULT_SITE_NAME)}" />
    <meta property="product:condition" content="new" />
    <meta property="product:price:amount" content="${meta.productPrice}" />
    <meta property="product:price:currency" content="IDR" />
    <meta property="og:price:amount" content="${meta.productPrice}" />
    <meta property="og:price:currency" content="IDR" />${
      meta.productCategory
        ? `\n    <meta property="product:category" content="${escapeHtmlAttr(meta.productCategory)}" />`
        : ''
    }${
      meta.productAvailability
        ? `\n    <meta property="product:availability" content="${meta.productAvailability}" />\n    <meta property="og:availability" content="${meta.productAvailability}" />`
        : ''
    }`
      : '';

  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#000000" />
    <meta name="application-name" content="${escapeHtmlAttr(DEFAULT_SITE_NAME)}" />
    <title>${t}</title>
    <meta name="description" content="${d}" />
    <meta name="robots" content="${meta.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1'}" />
    <link rel="canonical" href="${u}" />
    <link rel="icon" type="image/svg+xml" href="${escapeHtmlAttr(origin)}/favicon.svg" />

    <meta property="og:site_name" content="${escapeHtmlAttr(DEFAULT_SITE_NAME)}" />
    <meta property="og:locale" content="id_ID" />
    <meta property="og:locale:alternate" content="en_US" />
    <meta property="og:type" content="${meta.ogType}" />
    <meta property="og:url" content="${u}" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:image" content="${img}" />
    <meta property="og:image:url" content="${img}" />
    <meta property="og:image:secure_url" content="${img}" />
    <meta property="og:image:type" content="${mime}" />
    <meta property="og:image:alt" content="${alt}" />${imageDimensionTags}${productMetaTags}

    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:site" content="${DEFAULT_TWITTER_HANDLE}" />
    <meta name="twitter:creator" content="${DEFAULT_TWITTER_HANDLE}" />
    <meta name="twitter:domain" content="${escapeHtmlAttr(host)}" />
    <meta name="twitter:url" content="${u}" />
    <meta name="twitter:title" content="${t}" />
    <meta name="twitter:description" content="${d}" />
    <meta name="twitter:image" content="${img}" />
    <meta name="twitter:image:src" content="${img}" />
    <meta name="twitter:image:alt" content="${alt}" />

    <script type="application/ld+json">${serializeJsonLdSafe(meta.jsonLd)}</script>
  </head>
  <body>
    <main>
      <h1>${t}</h1>
      <p>${d}</p>
      <p><a href="${u}">${u}</a></p>
    </main>
  </body>
</html>`;
}

export async function handleOgMetaRequest(req: IncomingMessage, res: ServerResponse) {
  const reqUrl = new URL(req.url || '/', 'https://www.oerbanstore.my.id');
  const rawPathParam = reqUrl.searchParams.get('path') || '/';
  const rawForwarded = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(rawForwarded)
    ? rawForwarded[0]
    : rawForwarded || (Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host);
  const requestHost = rawHost ? rawHost.split(',')[0].trim() : null;

  const origin = resolveAllowedMidtransFinishOrigin({
    configuredSiteUrl: resolveEnvValue(['VITE_SITE_URL']),
    requestHost,
  });

  const payload = await buildOgPayloadForPath(rawPathParam, origin);
  const html = renderOgHtmlDocument(payload, origin);

  res.statusCode = payload.notFound ? 404 : 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', payload.noindex ? 'noindex, nofollow' : 'index, follow');
  res.setHeader(
    'Cache-Control',
    payload.notFound ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=600'
  );
  res.end(html);
}
