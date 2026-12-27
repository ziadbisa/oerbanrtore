import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  PlayCircle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Target,
} from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import {
  URBAN_SEED_CONTENTS,
  URBAN_TAG_DICTIONARY,
} from '../data/urbanCurationData';
import { fetchUrbanHubData } from '../services/urbanApi';
import { formatIDR } from '../utils/formatters';
import {
  URBAN_FORMAT_META,
  URBAN_PILLAR_META,
  UrbanContentItem,
  UrbanTagEntry,
  UrbanVerdictBadge,
  toSafeYouTubeEmbedUrl,
} from '../utils/urbanCuration';

const VERDICT_STYLE: Record<UrbanVerdictBadge, string> = {
  PROVEN: 'bg-emerald-primary/15 text-emerald-primary border border-emerald-primary/30',
  CONDITIONAL: 'bg-amber-500/15 text-amber-900 border border-amber-500/35',
  SKIP: 'bg-crimson-danger/10 text-crimson-danger border border-crimson-danger/30',
};

function renderInlineFormatting(text: string) {
  // Safely render **bold** and *italic* without dangerouslySetInnerHTML
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-on-surface">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function EditorialMarkdownBody({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  const blocks: Array<
    | { type: 'h2'; text: string }
    | { type: 'ul'; items: string[] }
    | { type: 'ol'; items: string[] }
    | { type: 'p'; text: string }
  > = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push({ type: 'h2', text: line.slice(3).trim() });
      i += 1;
      continue;
    }
    if (line.startsWith('- ')) {
      const items: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('- ')) {
        items.push(lines[i].trim().slice(2).trim());
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }
    blocks.push({ type: 'p', text: line });
    i += 1;
  }

  return (
    <div className="flex flex-col gap-4 text-sm sm:text-[15px] text-on-surface-variant leading-relaxed">
      {blocks.map((block, idx) => {
        if (block.type === 'h2') {
          return (
            <h2
              key={idx}
              className="font-display text-lg sm:text-xl font-bold text-on-surface tracking-tight pt-2"
            >
              {block.text}
            </h2>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="list-disc pl-5 flex flex-col gap-2">
              {block.items.map((item, j) => (
                <li key={j}>{renderInlineFormatting(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={idx} className="list-decimal pl-5 flex flex-col gap-2">
              {block.items.map((item, j) => (
                <li key={j}>{renderInlineFormatting(item)}</li>
              ))}
            </ol>
          );
        }
        return <p key={idx}>{renderInlineFormatting(block.text)}</p>;
      })}
    </div>
  );
}

export function UrbanArticlePage() {
  const navigate = useNavigate();
  const { pillar, slug } = useParams<{ pillar: string; slug: string }>();
  const { products } = useStore();

  const [contents, setContents] = useState<UrbanContentItem[]>(URBAN_SEED_CONTENTS);
  const [tags, setTags] = useState<UrbanTagEntry[]>(URBAN_TAG_DICTIONARY);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    fetchUrbanHubData()
      .then((res) => {
        if (!active) return;
        setContents(res.contents);
        setTags(res.tags);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const tagBySlug = useMemo(() => new Map(tags.map((t) => [t.slug, t])), [tags]);

  const article = useMemo(
    () =>
      contents.find(
        (c) => c.slug === slug && (!pillar || c.pillar === pillar)
      ) || contents.find((c) => c.slug === slug),
    [contents, pillar, slug]
  );

  // Loose-Coupled Store Bridge: automatically hides if 0 active linked products exist
  const linkedProducts = useMemo(() => {
    if (!article || article.storeLinks.length === 0) return [];
    const byId = new Map(products.map((p) => [p.id, p]));
    return article.storeLinks
      .map((lnk) => {
        const product = byId.get(lnk.productId);
        if (!product || product.isActive === false) return null;
        return { product, matchReason: lnk.matchReason };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [article, products]);

  const relatedArticles = useMemo(() => {
    if (!article) return [];
    return contents
      .filter((c) => c.pillar === article.pillar && c.slug !== article.slug)
      .slice(0, 3);
  }, [contents, article]);

  if (!loading && !article) {
    return (
      <section className="w-full px-4 sm:px-6 lg:px-10 py-14 bg-surface">
        <SeoHead title="Konten Urban Tidak Ditemukan — OerbanStore" noindex />
        <div className="max-w-lg mx-auto bg-surface-white rounded-3xl p-8 text-center border border-border-subtle/70 flex flex-col items-center gap-4">
          <h1 className="font-display text-xl font-bold text-on-surface">
            Panduan Urban Tidak Ditemukan
          </h1>
          <p className="text-sm text-on-surface-variant">
            Tautan artikel mungkin sudah dipindahkan atau diarsipkan.
          </p>
          <Link
            to="/urban"
            className="h-11 px-6 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider inline-flex items-center"
          >
            Kembali ke Urban Hub
          </Link>
        </div>
      </section>
    );
  }

  if (!article) {
    return (
      <section className="w-full px-4 sm:px-6 lg:px-10 py-14 bg-surface">
        <div className="max-w-3xl mx-auto h-96 rounded-2xl bg-surface-white animate-pulse" />
      </section>
    );
  }

  const pillarMeta = URBAN_PILLAR_META[article.pillar];
  const formatMeta = URBAN_FORMAT_META[article.contentFormat];
  const safeEmbedUrl = toSafeYouTubeEmbedUrl(article.videoEmbedUrl);
  const seoTitle =
    article.title.length > 50
      ? `${article.title.slice(0, 49).replace(/\s+\S*$/, '').trim()}… | Urban`
      : `${article.title} | Urban`;
  const canonicalUrl = `https://www.oerbanstore.my.id/urban/${article.pillar}/${article.slug}`;
  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: article.title,
        description: article.tldrPoints[0] || article.actionToday,
        inLanguage: 'id-ID',
        datePublished: article.publishedAt,
        mainEntityOfPage: canonicalUrl,
        articleSection: pillarMeta.label,
        author: {
          '@type': 'Organization',
          name: article.primarySourceLabel || 'Tim Kurasi OerbanStore',
        },
        publisher: {
          '@type': 'Organization',
          name: 'OerbanStore',
          url: 'https://www.oerbanstore.my.id',
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Urban',
            item: 'https://www.oerbanstore.my.id/urban',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: pillarMeta.label,
            item: `https://www.oerbanstore.my.id/urban/${article.pillar}`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: article.title,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead
        title={seoTitle}
        description={article.tldrPoints[0] || article.actionToday}
        canonicalPath={`/urban/${article.pillar}/${article.slug}`}
        ogType="article"
        jsonLd={articleJsonLd}
      />

      <div className="max-w-3xl mx-auto flex flex-col gap-6">
        {/* Top Breadcrumb */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate(`/urban/${article.pillar}`)}
              aria-label={`Kembali ke Urban ${pillarMeta.label}`}
              className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="text-xs text-text-muted flex items-center gap-1.5 truncate">
              <Link to="/urban" className="hover:text-primary font-semibold">
                Urban
              </Link>
              <span aria-hidden="true">/</span>
              <Link to={`/urban/${article.pillar}`} className="hover:text-primary font-semibold">
                {pillarMeta.label}
              </Link>
            </nav>
          </div>

          <span className="font-mono text-[11px] font-bold text-secondary shrink-0">
            Quality Gate {article.qualityScore}/100
          </span>
        </div>

        {/* Main Article Card */}
        <article className="bg-surface-white rounded-3xl p-5 sm:p-8 border border-border-subtle/70 shadow-xs flex flex-col gap-6">
          <header className="flex flex-col gap-3 border-b border-border-subtle pb-5">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-2.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase tracking-wider ${pillarMeta.accentClass}`}
              >
                {pillarMeta.label}
              </span>
              <span className="px-2.5 py-0.5 rounded bg-surface-container font-mono text-[10px] font-bold uppercase text-on-surface-variant">
                {formatMeta.label}
              </span>
              {article.verdictBadge && (
                <span
                  className={`px-2.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${VERDICT_STYLE[article.verdictBadge]}`}
                >
                  PUTUSAN: {article.verdictBadge}
                </span>
              )}
              <span className="font-mono text-[11px] text-text-muted inline-flex items-center gap-1 ml-auto">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {article.readTimeMinutes} menit baca
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight leading-tight">
              {article.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
              <span className="inline-flex items-center gap-1 font-semibold text-secondary">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Sumber Tier {article.sourceTier}:
              </span>
              <a
                href={article.primarySourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-primary underline inline-flex items-center gap-1"
              >
                <span>{article.primarySourceLabel}</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          </header>

          {/* 15-Second TL;DR Block */}
          <section
            aria-label="Ringkasan 15 Detik"
            className="p-4 sm:p-5 rounded-2xl bg-surface-container-low border border-border-subtle/80 flex flex-col gap-2.5"
          >
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-primary">
              Ringkasan 15 Detik (TL;DR)
            </span>
            <ul className="flex flex-col gap-2 text-xs sm:text-sm text-on-surface leading-relaxed">
              {article.tldrPoints.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="w-4 h-4 text-secondary shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Video Companion Embed & Timestamps */}
          {article.contentFormat === 'video_companion' && (
            <section
              aria-label="Video Companion & Timestamp"
              className="flex flex-col gap-3 p-4 rounded-2xl bg-surface-container-low/70 border border-border-subtle/70"
            >
              {safeEmbedUrl ? (
                <div className="w-full aspect-video rounded-xl overflow-hidden bg-black">
                  <iframe
                    src={safeEmbedUrl}
                    title={article.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    loading="lazy"
                  />
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-on-surface">
                    <PlayCircle className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                    <span>Tonton materi video asli langsung di kanal terverifikasi:</span>
                  </div>
                  <a
                    href={article.primarySourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3.5 rounded-xl bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Buka Kanal Video</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              )}

              {article.videoTimestamps && article.videoTimestamps.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Poin &amp; Timestamp Penting
                  </span>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {article.videoTimestamps.map((ts) => (
                      <li
                        key={`${ts.time}-${ts.label}`}
                        className="px-3 py-2 rounded-xl bg-surface-white border border-border-subtle/60 text-xs flex items-start gap-2"
                      >
                        <span className="font-mono font-bold text-primary shrink-0">
                          {ts.time}
                        </span>
                        <span className="text-on-surface-variant">{ts.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* Editorial Markdown Body */}
          <EditorialMarkdownBody markdown={article.bodyMarkdown} />

          {/* Action Today Highlight Box */}
          <section
            aria-label="Aksi Hari Ini"
            className="p-5 rounded-2xl bg-primary text-on-primary flex flex-col gap-2"
          >
            <div className="flex items-center gap-2 text-volt-accent">
              <Target className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider">
                Aksi Hari Ini (Simple · Produktif)
              </span>
            </div>
            <p className="text-sm sm:text-base font-medium text-surface-white leading-relaxed">
              {article.actionToday}
            </p>
          </section>

          {/* Closed-Dictionary Tags */}
          {article.tagSlugs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border-subtle/60">
              {article.tagSlugs.map((tagSlug) => (
                <Link
                  key={tagSlug}
                  to={`/urban/${article.pillar}?tag=${encodeURIComponent(tagSlug)}`}
                  className="px-2.5 py-1 rounded-full bg-surface-container-low hover:bg-surface-container text-[11px] font-semibold text-on-surface-variant hover:text-primary transition-colors"
                >
                  #{tagBySlug.get(tagSlug)?.labelId || tagSlug}
                </Link>
              ))}
            </div>
          )}
        </article>

        {/* Loose-Coupled Store Bridge (Strictly hidden when 0 active linked products exist) */}
        {linkedProducts.length > 0 && (
          <section
            aria-label="Produk Pendukung OerbanStore"
            className="bg-surface-white rounded-3xl p-5 sm:p-6 border border-border-subtle/70 shadow-xs flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-volt-accent text-primary flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-on-surface">
                    Produk Pendukung di OerbanStore
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Rekomendasi opsional yang memenuhi kriteria objektif panduan di atas.
                  </p>
                </div>
              </div>
              <Link
                to="/store"
                className="font-display text-xs font-bold text-primary hover:underline inline-flex items-center gap-1"
              >
                <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lihat Store</span>
              </Link>
            </div>

            <div className="flex flex-col gap-3">
              {linkedProducts.map(({ product, matchReason }) => (
                <Link
                  key={product.id}
                  to={`/produk/${product.slug}`}
                  className="p-3 rounded-2xl bg-surface-container-low/70 hover:bg-surface-container border border-border-subtle/60 flex items-center gap-3.5 transition-colors group"
                >
                  <div className="w-16 h-20 rounded-xl overflow-hidden bg-surface-container shrink-0">
                    <ResilientImage
                      src={product.image}
                      alt={product.imageAlt}
                      className="w-full h-full object-cover"
                      fallbackLabel={product.name}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-display text-sm font-bold text-on-surface group-hover:underline truncate">
                      {product.name}
                    </h3>
                    <p className="text-xs text-on-surface-variant mt-0.5 line-clamp-2">
                      {matchReason}
                    </p>
                    <span className="font-mono text-xs font-bold text-primary mt-1 inline-block">
                      {formatIDR(product.price)}
                    </span>
                  </div>
                  <ArrowRight
                    className="w-4 h-4 text-text-muted group-hover:text-primary shrink-0"
                    aria-hidden="true"
                  />
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Related Articles */}
        {relatedArticles.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-base font-bold text-on-surface">
              Panduan Lain di Pilar {pillarMeta.label}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {relatedArticles.map((rel) => (
                <Link
                  key={rel.id}
                  to={`/urban/${rel.pillar}/${rel.slug}`}
                  className="p-4 rounded-2xl bg-surface-white border border-border-subtle/70 hover:border-border-strong transition-colors flex flex-col gap-1.5"
                >
                  <span className="font-mono text-[10px] font-bold uppercase text-secondary">
                    {URBAN_FORMAT_META[rel.contentFormat].shortLabel} · Skor {rel.qualityScore}
                  </span>
                  <span className="font-display text-sm font-bold text-on-surface leading-snug">
                    {rel.title}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </section>
  );
}
