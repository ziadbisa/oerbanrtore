import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  Play,
  Share2,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { EditorialCard, getContentTypeIcon } from '../components/EditorialCard';
import { ProductCard } from '../components/ProductCard';
import { ResilientImage } from '../components/ResilientImage';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { CONTENT_TOPIC_META, CONTENT_TYPE_META } from '../data/editorialContent';
import { useEditorialFeed } from '../hooks/useEditorialFeed';
import {
  formatEditionDateLabel,
  formatRelativeEditorialTime,
  trackEditorialView,
} from '../services/contentApi';

export function ContentDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { items } = useEditorialFeed();
  const {
    products,
    selectedSize,
    setSelectedSize,
    wishlistIds,
    toggleWishlist,
    restockAlertIds,
    toggleRestockAlert,
    addToCart,
    showToast,
  } = useStore();

  const item = useMemo(
    () => items.find((entry) => entry.slug === slug) || null,
    [items, slug]
  );

  const [liveViews, setLiveViews] = useState<number | null>(null);
  const [videoBriefExpanded, setVideoBriefExpanded] = useState(false);

  useEffect(() => {
    setLiveViews(null);
    setVideoBriefExpanded(false);
    if (!slug) return;
    trackEditorialView(slug).then((count) => {
      if (typeof count === 'number' && count > 0) {
        setLiveViews(count);
      }
    });
  }, [slug]);

  const relatedProducts = useMemo(() => {
    if (!item?.relatedProductSlugs || item.relatedProductSlugs.length === 0) return [];
    const slugSet = new Set(item.relatedProductSlugs);
    return products.filter((p) => slugSet.has(p.slug)).slice(0, 3);
  }, [item, products]);

  const relatedContents = useMemo(() => {
    if (!item) return [];
    return items
      .filter((entry) => entry.id !== item.id)
      .sort((a, b) => {
        const aScore = (a.topic === item.topic ? 2 : 0) + (a.contentType === item.contentType ? 1 : 0);
        const bScore = (b.topic === item.topic ? 2 : 0) + (b.contentType === item.contentType ? 1 : 0);
        return bScore - aScore;
      })
      .slice(0, 3);
  }, [items, item]);

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);
  const restockSet = useMemo(() => new Set(restockAlertIds), [restockAlertIds]);

  const handleShare = async () => {
    if (!item) return;
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, text: item.excerpt, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      showToast('Tautan konten berhasil disalin.');
    } catch {
      showToast('Salin URL dari address bar browser Anda.');
    }
  };

  if (!item) {
    return (
      <section className="w-full px-4 sm:px-6 lg:px-10 py-16 bg-surface">
        <div className="max-w-2xl mx-auto bg-surface-white rounded-2xl border border-border-subtle/70 p-8 text-center flex flex-col items-center gap-4">
          <h1 className="font-display text-2xl font-bold text-on-surface">
            Konten tidak ditemukan
          </h1>
          <p className="text-sm text-on-surface-variant">
            Artikel atau video yang Anda cari mungkin telah diarsipkan atau tautannya berubah.
          </p>
          <Link
            to="/konten"
            className="h-11 px-5 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Halaman Konten</span>
          </Link>
        </div>
      </section>
    );
  }

  const typeMeta = CONTENT_TYPE_META[item.contentType];
  const topicMeta = CONTENT_TOPIC_META[item.topic];
  const TypeIcon = getContentTypeIcon(item.contentType);
  const paragraphs = item.body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <article className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead
        title={`${item.title} | Konten OerbanStore`}
        description={item.excerpt}
        canonicalPath={`/konten/${item.slug}`}
      />

      <div className="max-w-4xl mx-auto flex flex-col gap-7">
        {/* Top Navigation Bar */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/konten')}
            className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle/80 text-xs font-display font-bold text-on-surface hover:bg-surface-container transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Semua Konten</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle/80 text-xs font-display font-bold text-on-surface hover:bg-surface-container transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Bagikan</span>
          </button>
        </div>

        {/* Header Meta & Title */}
        <header className="flex flex-col gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-display text-[11px] font-bold uppercase tracking-wider ${typeMeta.badgeClass}`}
            >
              <TypeIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{typeMeta.label}</span>
            </span>
            <Link
              to={`/konten?topik=${item.topic}`}
              className="px-3 py-1 rounded-md bg-surface-container font-mono text-[11px] font-bold uppercase tracking-wider text-on-surface hover:bg-volt-accent transition-colors"
            >
              #{topicMeta.label}
            </Link>
            {item.generatedByAgent && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-white border border-border-subtle font-mono text-[10px] font-semibold text-on-surface-variant">
                <Sparkles className="w-3 h-3 text-secondary" aria-hidden="true" />
                <span>Edisi Harian AI Agent</span>
              </span>
            )}
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold text-on-surface tracking-tight leading-[1.12] text-balance">
            {item.title}
          </h1>

          <p className="text-base sm:text-lg text-on-surface-variant leading-relaxed">
            {item.excerpt}
          </p>

          <div className="flex items-center justify-between gap-4 flex-wrap pt-3 border-t border-border-subtle/70 text-xs font-mono text-text-muted">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-on-surface">{item.authorName}</span>
              <span>·</span>
              <span>{item.sourceName}</span>
              <span>·</span>
              <span>{formatEditionDateLabel(item.editionDate)}</span>
            </div>

            <div className="flex items-center gap-3 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {formatRelativeEditorialTime(item.publishedAt)} · {item.readTimeMinutes} mnt
                </span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{(liveViews ?? item.viewCount).toLocaleString('id-ID')}</span>
              </span>
            </div>
          </div>
        </header>

        {/* Cover Media / Interactive Video Brief Panel */}
        <div className="relative w-full aspect-[16/9] rounded-2xl overflow-hidden bg-primary border border-border-subtle/70 shadow-sm">
          <ResilientImage
            src={item.thumbnailUrl}
            alt={item.thumbnailAlt}
            width={1200}
            height={675}
            fetchPriority="high"
            className="w-full h-full object-cover object-center"
            fallbackLabel={item.title}
          />
          {item.contentType === 'video' && (
            <div className="absolute inset-0 bg-primary/45 flex flex-col items-center justify-center p-6 text-center gap-3">
              {!videoBriefExpanded ? (
                <>
                  <button
                    type="button"
                    onClick={() => setVideoBriefExpanded(true)}
                    className="w-16 h-16 rounded-full bg-volt-accent text-primary flex items-center justify-center shadow-xl hover:scale-105 active:scale-95 transition-transform"
                    aria-label="Putar ringkasan visual video"
                  >
                    <Play className="w-7 h-7 fill-primary ml-1" aria-hidden="true" />
                  </button>
                  <div className="px-3 py-1 rounded-full bg-primary/80 text-surface-white font-mono text-xs font-bold">
                    VIDEO BREAKDOWN · {item.videoDuration || '06:00'}
                  </div>
                </>
              ) : (
                <div className="max-w-lg bg-primary/92 backdrop-blur-md text-surface-white rounded-2xl p-5 border border-white/15 text-left flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-volt-accent">
                      MODE RINGKASAN VIDEO INTERAKTIF
                    </span>
                    <button
                      type="button"
                      onClick={() => setVideoBriefExpanded(false)}
                      className="font-mono text-[11px] text-surface-white/75 hover:text-surface-white"
                    >
                      Tutup
                    </button>
                  </div>
                  <ol className="flex flex-col gap-2 text-xs sm:text-sm leading-relaxed list-decimal list-inside">
                    {item.keyTakeaways.map((point, idx) => (
                      <li key={idx}>{point}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Key Takeaways Box */}
        {item.keyTakeaways.length > 0 && (
          <section
            aria-label="Intisari Utama"
            className="p-5 sm:p-6 rounded-2xl bg-surface-white border border-border-subtle/80 shadow-xs flex flex-col gap-3"
          >
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded bg-volt-accent text-primary font-mono text-[10px] font-bold uppercase tracking-wider">
                INTISARI CEPAT
              </span>
              <span className="text-xs text-text-muted">Poin kunci yang bisa langsung diterapkan</span>
            </div>
            <ul className="flex flex-col gap-2.5">
              {item.keyTakeaways.map((point, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-sm text-on-surface leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-secondary shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Full Article Body */}
        <div className="bg-surface-white rounded-2xl p-6 sm:p-8 border border-border-subtle/70 flex flex-col gap-5">
          {paragraphs.map((para, idx) => (
            <p
              key={idx}
              className="text-[15px] sm:text-base text-on-surface leading-[1.8] whitespace-pre-line"
            >
              {para}
            </p>
          ))}

          {item.tags.length > 0 && (
            <div className="pt-5 border-t border-border-subtle/60 flex items-center gap-2 flex-wrap">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 rounded-lg bg-surface-container-low font-mono text-[11px] text-on-surface-variant"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Related Store Products */}
        {relatedProducts.length > 0 && (
          <section className="flex flex-col gap-4 pt-2">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="font-display text-lg sm:text-xl font-bold text-on-surface">
                  Produk Terkait dari Toko Kami
                </h2>
              </div>
              <Link
                to="/produk"
                className="font-display text-xs font-bold uppercase tracking-wider text-primary inline-flex items-center gap-1 hover:underline"
              >
                <span>Lihat Semua Produk</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {relatedProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  selectedSize={selectedSize}
                  isFavorite={wishlistSet.has(product.id)}
                  hasRestockAlert={restockSet.has(product.id)}
                  onInspect={(p, sz) => {
                    setSelectedSize(sz);
                    navigate(`/produk/${p.slug}?size=${sz}`);
                  }}
                  onToggleWishlist={toggleWishlist}
                  onQuickAdd={(p, sz) => addToCart(p, sz, 1, p.colorway)}
                  onToggleRestockAlert={toggleRestockAlert}
                />
              ))}
            </div>
          </section>
        )}

        {/* Related Editorial Content */}
        {relatedContents.length > 0 && (
          <section className="flex flex-col gap-4 pt-4 border-t border-border-subtle">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg sm:text-xl font-bold text-on-surface">
                Konten Terkait Lainnya
              </h2>
              <Link
                to="/konten"
                className="font-display text-xs font-bold uppercase tracking-wider text-primary inline-flex items-center gap-1 hover:underline"
              >
                <span>Semua Konten</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {relatedContents.map((entry) => (
                <EditorialCard key={entry.id} item={entry} />
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}
