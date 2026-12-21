import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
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
  jsonLd?: Record<string, unknown> | null;
}

const DEFAULT_DESCRIPTION =
  'OerbanStore menghadirkan streetwear heavyweight berkualitas tinggi dengan ukuran presisi dan garansi tukar size 7 hari.';

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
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
  description = DEFAULT_DESCRIPTION,
  canonicalPath,
  noindex = false,
  robots,
  ogType = 'website',
  ogImage,
  jsonLd = null,
}: SeoHeadProps) {
  const location = useLocation();

  useEffect(() => {
    const envSiteUrl = (import.meta.env.VITE_SITE_URL as string | undefined) || undefined;
    const origin = resolveSeoOrigin(envSiteUrl);
    const cleanDescription = truncateMetaDescription(description, 158);
    const canonicalHref = buildCanonicalUrl(canonicalPath ?? location.pathname, origin);
    const robotsValue = robots ?? (noindex ? 'noindex, nofollow' : 'index, follow');
    const resolvedImage = ogImage
      ? /^https?:\/\//i.test(ogImage)
        ? ogImage
        : `${origin}${ogImage.startsWith('/') ? '' : '/'}${ogImage}`
      : `${origin}/assets/aistudio/Screenshot__2__05ec3383.png`;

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

    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', title);
    upsertMetaTag('name', 'twitter:description', cleanDescription);
    upsertMetaTag('name', 'twitter:image', resolvedImage);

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
  }, [title, description, canonicalPath, location.pathname, noindex, robots, ogType, ogImage, jsonLd]);

  return null;
}
