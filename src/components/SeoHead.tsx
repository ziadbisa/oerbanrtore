import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_SITE_DESCRIPTION,
  buildCanonicalUrl,
  resolveSeoOrigin,
  truncateMetaDescription,
} from '../utils/seo';

interface SeoHeadProps {
  title: string;
  description?: string;
  canonicalPath?: string;
  noindex?: boolean;
  robots?: string;
  ogType?: 'website' | 'product';
  ogImage?: string;
  ogImageAlt?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  productPrice?: number;
  productCurrency?: string;
  productAvailability?: 'instock' | 'oos';
  jsonLd?: Record<string, unknown> | null;
}

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMetaTag(attrName: 'name' | 'property', attrValue: string) {
  document.head.querySelector(`meta[${attrName}="${attrValue}"]`)?.remove();
}

function upsertCanonicalLink(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function SeoHead({
  title,
  description = DEFAULT_SITE_DESCRIPTION,
  canonicalPath,
  noindex = false,
  robots,
  ogType = 'website',
  ogImage,
  ogImageAlt,
  ogImageWidth,
  ogImageHeight,
  productPrice,
  productCurrency = 'IDR',
  productAvailability,
  jsonLd = null,
}: SeoHeadProps) {
  const location = useLocation();

  useEffect(() => {
    const envSiteUrl = (import.meta.env.VITE_SITE_URL as string | undefined) || undefined;
    const origin = resolveSeoOrigin(envSiteUrl);
    const cleanDescription = truncateMetaDescription(description, 158);
    const canonicalHref = buildCanonicalUrl(canonicalPath ?? location.pathname, origin);
    const robotsValue = robots ?? (noindex ? 'noindex, nofollow' : 'index, follow');
    const isDefaultBanner = !ogImage;
    const resolvedImage = ogImage
      ? /^https?:\/\//i.test(ogImage)
        ? ogImage
        : `${origin}${ogImage.startsWith('/') ? '' : '/'}${ogImage}`
      : `${origin}${DEFAULT_OG_IMAGE_PATH}`;
    const resolvedImageAlt = ogImageAlt || DEFAULT_OG_IMAGE_ALT;

    document.title = title;
    upsertMetaTag('name', 'description', cleanDescription);
    upsertMetaTag('name', 'robots', robotsValue);
    upsertCanonicalLink(canonicalHref);

    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', cleanDescription);
    upsertMetaTag('property', 'og:type', ogType);
    upsertMetaTag('property', 'og:url', canonicalHref);
    upsertMetaTag('property', 'og:site_name', 'OerbanStore');
    upsertMetaTag('property', 'og:locale', 'id_ID');
    upsertMetaTag('property', 'og:image', resolvedImage);
    upsertMetaTag('property', 'og:image:secure_url', resolvedImage);
    upsertMetaTag('property', 'og:image:alt', resolvedImageAlt);

    const imgWidth = ogImageWidth ?? (isDefaultBanner ? 1200 : undefined);
    const imgHeight = ogImageHeight ?? (isDefaultBanner ? 630 : undefined);
    if (imgWidth && imgHeight) {
      upsertMetaTag('property', 'og:image:width', String(imgWidth));
      upsertMetaTag('property', 'og:image:height', String(imgHeight));
    } else {
      removeMetaTag('property', 'og:image:width');
      removeMetaTag('property', 'og:image:height');
    }

    if (ogType === 'product' && typeof productPrice === 'number') {
      upsertMetaTag('property', 'product:price:amount', String(productPrice));
      upsertMetaTag('property', 'product:price:currency', productCurrency);
      if (productAvailability) {
        upsertMetaTag('property', 'product:availability', productAvailability);
      }
    } else {
      removeMetaTag('property', 'product:price:amount');
      removeMetaTag('property', 'product:price:currency');
      removeMetaTag('property', 'product:availability');
    }

    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', title);
    upsertMetaTag('name', 'twitter:description', cleanDescription);
    upsertMetaTag('name', 'twitter:image', resolvedImage);
    upsertMetaTag('name', 'twitter:image:alt', resolvedImageAlt);

    const existingScript = document.getElementById('seo-jsonld');
    if (jsonLd) {
      const script =
        existingScript instanceof HTMLScriptElement
          ? existingScript
          : Object.assign(document.createElement('script'), {
              id: 'seo-jsonld',
              type: 'application/ld+json',
            });
      script.textContent = JSON.stringify(jsonLd);
      if (!existingScript) {
        document.head.appendChild(script);
      }
    } else if (existingScript) {
      existingScript.remove();
    }

    return () => {
      if (jsonLd) {
        document.getElementById('seo-jsonld')?.remove();
      }
    };
  }, [
    title,
    description,
    canonicalPath,
    location.pathname,
    noindex,
    robots,
    ogType,
    ogImage,
    ogImageAlt,
    ogImageWidth,
    ogImageHeight,
    productPrice,
    productCurrency,
    productAvailability,
    jsonLd,
  ]);

  return null;
}
