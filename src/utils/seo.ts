import type { Product } from '../types.ts';

export const DEFAULT_SITE_ORIGIN = 'https://oerbanrtore.vercel.app';
export const DEFAULT_SITE_NAME = 'OerbanStore';
export const DEFAULT_TWITTER_HANDLE = '@oerbanstore';
export const DEFAULT_SITE_TITLE = 'OerbanStore — Streetwear Heavyweight 24s & Fit Presisi 1:1';
export const DEFAULT_SITE_DESCRIPTION =
  'Streetwear heavyweight 24s anti-melar dengan kalkulator fit BB/TB presisi 1:1, garansi tukar size gratis 7 hari, & kirim cepat se-Indonesia. Cek koleksi!';
export const DEFAULT_OG_IMAGE_PATH = '/og-banner.png';
export const DEFAULT_OG_IMAGE_ALT =
  'OerbanStore — Streetwear Heavyweight 24s dengan Cutting Presisi 1:1, Kalkulator Fit BB/TB, dan Garansi Tukar Size Gratis 7 Hari';

export function inferImageMimeType(imageUrl: string): string {
  const clean = String(imageUrl || '').split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  return 'image/png';
}

export function resolveSeoOrigin(explicitOrigin?: string): string {
  const candidate = (explicitOrigin || '').trim().replace(/\/+$/, '');
  if (candidate && /^https?:\/\//i.test(candidate)) {
    return candidate;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return DEFAULT_SITE_ORIGIN;
}

export function buildCanonicalUrl(pathname: string, origin?: string): string {
  const base = resolveSeoOrigin(origin);
  const rawPath = (pathname || '/').split('?')[0].split('#')[0].trim();
  const normalizedPath =
    !rawPath || rawPath === '/'
      ? '/'
      : `/${rawPath.replace(/^\/+/, '').replace(/\/+$/, '')}`;
  return `${base}${normalizedPath}`;
}

export function truncateMetaDescription(text: string, maxLength = 158): string {
  const cleaned = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLength) return cleaned;
  const sliced = cleaned.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 90 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function buildHomeJsonLd(origin?: string): Record<string, unknown> {
  const base = resolveSeoOrigin(origin);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${base}/#organization`,
        name: DEFAULT_SITE_NAME,
        url: base,
        logo: `${base}/favicon.svg`,
        image: `${base}${DEFAULT_OG_IMAGE_PATH}`,
        slogan: 'Cutting Presisi 1:1. Anti Salah Size.',
        description:
          'Brand streetwear heavyweight Indonesia dengan bahan katun 24s anti-melar, kalkulator fit BB/TB presisi 1:1, dan garansi tukar size gratis 7 hari.',
      },
      {
        '@type': 'WebSite',
        '@id': `${base}/#website`,
        url: base,
        name: DEFAULT_SITE_NAME,
        publisher: { '@id': `${base}/#organization` },
        inLanguage: 'id-ID',
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${base}/koleksi?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
}

export function buildProductJsonLd(product: Product, origin?: string): Record<string, unknown> {
  const base = resolveSeoOrigin(origin);
  const productUrl = buildCanonicalUrl(`/produk/${product.slug}`, base);
  const imageUrl = /^https?:\/\//i.test(product.image)
    ? product.image
    : `${base}${product.image.startsWith('/') ? '' : '/'}${product.image}`;

  const productSchema: Record<string, unknown> = {
    '@type': 'Product',
    name: product.name,
    image: [imageUrl],
    description: truncateMetaDescription(
      `${product.description} Material ${product.fabricSpec}, potongan ${product.fitSilhouette}.`,
      300
    ),
    sku: product.id,
    color: product.colorway,
    material: product.fabricSpec,
    category: product.category,
    brand: {
      '@type': 'Brand',
      name: DEFAULT_SITE_NAME,
    },
    offers: {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: 'IDR',
      price: product.price,
      availability: product.soldOut
        ? 'https://schema.org/OutOfStock'
        : 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  };

  if (product.rating !== null && product.rating > 0) {
    productSchema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: product.rating,
      reviewCount: Math.max(1, product.soldCount || 1),
    };
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Beranda',
            item: `${base}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Koleksi',
            item: `${base}/koleksi`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: product.name,
            item: productUrl,
          },
        ],
      },
      productSchema,
    ],
  };
}
