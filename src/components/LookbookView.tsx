import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Flame,
  Newspaper,
  Ruler,
  Shirt,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { HERO_LOOKBOOK_IMAGE } from '../data/catalog';
import { CONTENT_TOPIC_META, CONTENT_TYPE_META } from '../data/editorialContent';
import { formatEditionDateLabel, formatRelativeEditorialTime } from '../services/contentApi';
import type { ContentTopic, ContentType, EditorialContent, GarmentSize, Product } from '../types';
import { EditorialCard, getContentTypeIcon } from './EditorialCard';
import { ProductCard } from './ProductCard';
import { ResilientImage } from './ResilientImage';
import { SizeSpotlight } from './SizeSpotlight';

interface LookbookViewProps {
  products: Product[];
  editorialItems: EditorialContent[];
  editionDate: string;
  editorialLastUpdatedAt: string;
  selectedSize: GarmentSize;
  onSelectSize: (size: GarmentSize) => void;
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  restockAlertIds: string[];
  onToggleRestockAlert: (productId: string) => void;
  onInspectProduct: (product: Product, preferredSize?: GarmentSize) => void;
  onQuickAdd: (product: Product, size: GarmentSize) => void;
  onNotify: (message: string) => void;
}

type DashboardContentFilter = 'all' | 'trending' | 'latest' | ContentType;

const DASHBOARD_CONTENT_TABS: Array<{ id: DashboardContentFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'trending', label: 'Trending' },
  { id: 'latest', label: 'Baru Diupload' },
  { id: 'news', label: 'News' },
  { id: 'video', label: 'Video' },
  { id: 'research', label: 'Penelitian' },
  { id: 'education', label: 'Edukasi' },
];

const DASHBOARD_TOPIC_FILTERS: Array<{ id: 'all' | ContentTopic; label: string }> = [
  { id: 'all', label: 'Semua Topik' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'trends', label: 'Trends' },
  { id: 'habit', label: 'Habit' },
];

export function LookbookView({
  products,
  editorialItems,
  editionDate,
  editorialLastUpdatedAt,
  selectedSize,
  onSelectSize,
  wishlistIds,
  onToggleWishlist,
  restockAlertIds,
  onToggleRestockAlert,
  onInspectProduct,
  onQuickAdd,
  onNotify,
}: LookbookViewProps) {
  const [activeContentTab, setActiveContentTab] = useState<DashboardContentFilter>('all');
  const [activeTopic, setActiveTopic] = useState<'all' | ContentTopic>('all');

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);
  const restockSet = useMemo(() => new Set(restockAlertIds), [restockAlertIds]);

  const topicScopedEditorial = useMemo(() => {
    if (activeTopic === 'all') return editorialItems;
    return editorialItems.filter((item) => item.topic === activeTopic);
  }, [editorialItems, activeTopic]);

  const filteredEditorial = useMemo(() => {
    const base = [...topicScopedEditorial];
    if (activeContentTab === 'trending') {
      return base
        .filter((item) => item.isTrending)
        .sort((a, b) => b.viewCount - a.viewCount);
    }
    if (activeContentTab === 'latest') {
      return base.sort(
        (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      );
    }
    if (activeContentTab !== 'all') {
      return base.filter((item) => item.contentType === activeContentTab);
    }
    return base;
  }, [topicScopedEditorial, activeContentTab]);

  const featuredTrendingItem = useMemo(() => {
    if (activeContentTab !== 'all' || filteredEditorial.length === 0) return null;
    return (
      filteredEditorial.find((item) => item.isTrending) ||
      filteredEditorial[0] ||
      null
    );
  }, [activeContentTab, filteredEditorial]);

  const latestNewsPanelItems = useMemo(() => {
    if (!featuredTrendingItem) return [];
    const newsItems = filteredEditorial.filter(
      (item) =>
        item.id !== featuredTrendingItem.id &&
        (item.contentType === 'news' || item.isBreakingNews)
    );
    const others = filteredEditorial.filter(
      (item) =>
        item.id !== featuredTrendingItem.id && !newsItems.some((n) => n.id === item.id)
    );
    return [...newsItems, ...others].slice(0, 4);
  }, [filteredEditorial, featuredTrendingItem]);

  const newlyUploadedGridItems = useMemo(() => {
    if (activeContentTab !== 'all' || !featuredTrendingItem) {
      return filteredEditorial.slice(0, 6);
    }
    return filteredEditorial
      .filter((item) => item.id !== featuredTrendingItem.id)
      .slice(0, 6);
  }, [activeContentTab, filteredEditorial, featuredTrendingItem]);

  const featuredProducts = useMemo(() => {
    return [...products]
      .sort((a, b) => {
        const aBest = a.shortTag === 'Best Seller' ? 1 : 0;
        const bBest = b.shortTag === 'Best Seller' ? 1 : 0;
        if (aBest !== bBest) return bBest - aBest;
        const aSold = a.soldOut ? 1 : 0;
        const bSold = b.soldOut ? 1 : 0;
        if (aSold !== bSold) return aSold - bSold;
        return b.soldCount - a.soldCount;
      })
      .slice(0, 4);
  }, [products]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="flex flex-col w-full">
      {/* HERO SECTION — EDITORIAL HUB & CURATED ONLINE STORE */}
      <section className="relative w-full bg-primary text-on-primary overflow-hidden">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Desktop Right Visual / Mobile Overlay Content */}
          <div className="relative w-full lg:col-span-7 aspect-[4/5] sm:aspect-[16/10] lg:aspect-auto lg:min-h-[540px] flex flex-col justify-end p-4 sm:p-8 lg:p-12 order-1 lg:order-2 overflow-hidden">
            <ResilientImage
              src={HERO_LOOKBOOK_IMAGE}
              alt="Editorial gaya hidup urban dan koleksi fungsional OerbanStore"
              width={1200}
              height={1500}
              fetchPriority="high"
              className="absolute inset-0 w-full h-full object-cover object-center"
              fallbackLabel="OerbanStore"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/55 to-transparent lg:bg-gradient-to-r lg:from-primary/70 lg:via-transparent lg:to-transparent" />

            {/* Mobile-only Hero Overlay Copy (aria-hidden so DOM has exactly one semantic H1) */}
            <div aria-hidden="true" className="relative z-10 flex flex-col gap-3 lg:hidden">
              <span className="self-start px-2.5 py-1 rounded-full bg-volt-accent text-primary font-mono text-[10px] font-bold uppercase tracking-wider">
                DAILY AI AGENT · KONTEN &amp; PRODUK
              </span>
              <p className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-surface-white leading-[0.95] text-balance">
                INSIGHT HARIAN. GAYA TERKURASI.
              </p>
              <p className="text-sm text-surface-container-highest/90 line-clamp-2 max-w-md">
                News terkini, video, penelitian &amp; edukasi lifestyle, trends, dan habit yang update otomatis tiap hari — plus toko produk fungsional.
              </p>
              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => scrollToSection('trending-news-section')}
                  className="flex-1 h-12 px-4 bg-surface-white text-primary rounded-xl font-display text-sm font-bold flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-transform whitespace-nowrap"
                >
                  <span>Trending &amp; News</span>
                  <ArrowDown className="w-4 h-4" />
                </button>
                <Link
                  to="/produk"
                  tabIndex={-1}
                  className="h-12 px-4 bg-surface-white/15 backdrop-blur-md text-surface-white rounded-xl font-display text-sm font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-transform whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-4 h-4 text-volt-accent" />
                  <span>Toko Produk</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Primary Semantic Hero Copy Panel (single H1 in DOM) */}
          <div className="sr-only lg:not-sr-only lg:flex lg:col-span-5 flex-col justify-between p-12 bg-primary text-on-primary order-1">
            <div className="flex flex-col gap-5 my-auto py-8">
              <span className="self-start px-3 py-1 rounded-full bg-volt-accent text-primary font-mono text-[11px] font-bold uppercase tracking-wider">
                DAILY AI AGENT · KONTEN &amp; PRODUK
              </span>
              <h1 className="font-display text-5xl xl:text-[56px] font-bold uppercase tracking-tight text-surface-white leading-[0.95] text-balance">
                <span className="sr-only">OerbanStore Konten Edukatif Lifestyle, Trends, Habit dan Toko Online — </span>
                INSIGHT HARIAN. GAYA TERKURASI.
              </h1>
              <p className="text-base text-surface-container-highest/85 leading-relaxed max-w-md">
                News terkini, video kurasi, penelitian &amp; edukasi lifestyle, trends, dan habit yang update otomatis setiap hari — terhubung langsung dengan toko produk esensial.
              </p>
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => scrollToSection('trending-news-section')}
                  className="h-12 px-5 bg-surface-white text-primary rounded-xl font-display text-sm font-bold flex items-center justify-center gap-2 shadow-lg hover:bg-volt-accent transition-colors active:scale-95 whitespace-nowrap"
                >
                  <span>Trending &amp; News</span>
                  <ArrowDown className="w-4 h-4" />
                </button>
                <Link
                  to="/produk"
                  className="h-12 px-5 bg-surface-white/10 text-surface-white rounded-xl font-display text-sm font-semibold flex items-center justify-center gap-2 hover:bg-surface-white/20 transition-colors active:scale-95 whitespace-nowrap"
                >
                  <ShoppingBag className="w-4 h-4 text-volt-accent" />
                  <span>Toko Produk</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* STATISTIK EKOSISTEM KONTEN & TOKO */}
      <section className="w-full px-4 sm:px-6 lg:px-10 py-10 lg:py-12 bg-surface">
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-on-surface text-balance">
            Satu ruang untuk <span className="italic font-normal">edukasi harian &amp; produk kurasi.</span>
          </h2>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="p-4 sm:p-5 rounded-xl bg-surface-white shadow-sm border border-border-subtle/40 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-display text-3xl font-bold text-on-surface tabular-nums">
                  24H
                </span>
                <Bot className="w-5 h-5 text-secondary shrink-0" aria-hidden="true" />
              </div>
              <div className="mt-3">
                <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  AI Content Agent
                </span>
                <span className="block text-xs text-on-surface-variant mt-0.5">
                  Update otomatis tiap hari
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-surface-white shadow-sm border border-border-subtle/40 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-display text-3xl font-bold text-on-surface tabular-nums">
                  4×3
                </span>
                <Newspaper className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
              </div>
              <div className="mt-3">
                <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Format &amp; Pilar Topik
                </span>
                <span className="block text-xs text-on-surface-variant mt-0.5">
                  News, Video, Riset, Edukasi
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-surface-white shadow-sm border border-border-subtle/40 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-display text-3xl font-bold text-on-surface tabular-nums">
                  99.2%
                </span>
                <CheckCircle2 className="w-5 h-5 text-secondary shrink-0" aria-hidden="true" />
              </div>
              <div className="mt-3">
                <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Akurasi Ukuran
                </span>
                <span className="block text-xs text-on-surface-variant mt-0.5">
                  Kalkulator fit presisi 1:1
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-surface-white shadow-sm border border-border-subtle/40 flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-on-surface">
                <span className="font-display text-3xl font-bold tabular-nums">4.9</span>
                <Star className="w-5 h-5 fill-volt-accent text-primary shrink-0" aria-hidden="true" />
              </div>
              <div className="mt-3">
                <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Rating Pembeli
                </span>
                <span className="block text-xs text-on-surface-variant mt-0.5">
                  8.4k+ ulasan terverifikasi
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* DASHBOARD UTAMA: KONTEN TRENDING, BARU DIUPLOAD & NEWS TERKINI */}
      <section
        id="trending-news-section"
        className="w-full px-4 sm:px-6 lg:px-10 py-10 lg:py-16 bg-surface-container-low"
      >
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
          {/* Header Row */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary text-volt-accent font-mono text-[10px] font-bold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-volt-accent animate-pulse" />
                  <span>AUTO-UPDATE HARIAN</span>
                </span>
                <span className="font-mono text-[11px] text-text-muted">
                  Edisi {formatEditionDateLabel(editionDate)} · Update{' '}
                  {formatRelativeEditorialTime(editorialLastUpdatedAt)}
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-on-surface">
                Trending &amp; News <span className="italic font-normal">terkini.</span>
              </h2>
            </div>

            <div className="flex items-center gap-4 flex-wrap">
              <Link
                to="/konten"
                className="font-display text-xs font-bold uppercase tracking-wider text-primary inline-flex items-center gap-1 hover:translate-x-0.5 transition-transform whitespace-nowrap"
              >
                <span>Halaman Konten ({editorialItems.length})</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <Link
                to="/produk"
                className="font-display text-xs font-bold uppercase tracking-wider text-on-surface-variant hover:text-primary transition-colors whitespace-nowrap"
              >
                Toko Produk ({products.length}) →
              </Link>
            </div>
          </div>

          {/* Filter Bar (Format & Topic) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0"
              role="group"
              aria-label="Filter Konten Trending dan News"
            >
              {DASHBOARD_CONTENT_TABS.map((tab) => {
                const isSelected = activeContentTab === tab.id;
                const Icon =
                  tab.id === 'all'
                    ? Sparkles
                    : tab.id === 'trending'
                      ? Flame
                      : tab.id === 'latest'
                        ? Clock
                        : getContentTypeIcon(tab.id);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveContentTab(tab.id)}
                    className={`px-3.5 h-10 rounded-lg font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-primary ${
                      isSelected
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'bg-surface-white text-on-surface hover:bg-surface-container border border-border-subtle/70'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
              role="group"
              aria-label="Filter Topik Editorial"
            >
              {DASHBOARD_TOPIC_FILTERS.map((topic) => {
                const isSelected = activeTopic === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveTopic(topic.id)}
                    className={`h-8 px-3 rounded-full font-display text-[11px] font-bold transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-volt-accent text-primary ring-1 ring-primary/20'
                        : 'bg-surface-white text-on-surface-variant hover:text-primary border border-border-subtle/60'
                    }`}
                  >
                    {topic.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bento Spotlight: Trending #1 + News Terkini Live Panel (on 'Semua' tab) */}
          {featuredTrendingItem && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-7">
                <EditorialCard item={featuredTrendingItem} variant="featured" />
              </div>

              <aside
                aria-label="News Terkini Hari Ini"
                className="lg:col-span-5 bg-surface-white rounded-2xl border border-border-subtle/70 p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-border-subtle/60">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-crimson-danger animate-pulse" />
                    <h3 className="font-display text-base font-bold text-on-surface">
                      News Terkini Hari Ini
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-surface-container font-mono text-[10px] font-bold uppercase tracking-wider text-secondary">
                    AI FEED
                  </span>
                </div>

                <div className="flex flex-col divide-y divide-border-subtle/60 flex-1">
                  {latestNewsPanelItems.map((newsItem, idx) => {
                    const meta = CONTENT_TYPE_META[newsItem.contentType];
                    return (
                      <Link
                        key={newsItem.id}
                        to={`/konten/${newsItem.slug}`}
                        className="group py-3.5 first:pt-0 last:pb-0 flex items-start gap-3 transition-colors"
                      >
                        <span className="font-mono text-xs font-bold text-text-muted/70 tabular-nums pt-0.5 shrink-0">
                          0{idx + 1}
                        </span>
                        <div className="flex flex-col gap-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded font-display text-[9px] font-bold uppercase tracking-wider ${meta.badgeClass}`}
                            >
                              {meta.shortLabel}
                            </span>
                            <span className="font-mono text-[10px] uppercase text-text-muted">
                              {CONTENT_TOPIC_META[newsItem.topic].label}
                            </span>
                            <span className="text-text-muted">·</span>
                            <span className="font-mono text-[10px] text-text-muted">
                              {formatRelativeEditorialTime(newsItem.publishedAt)}
                            </span>
                          </div>
                          <h4 className="font-display text-sm font-bold text-on-surface leading-snug line-clamp-2 group-hover:underline">
                            {newsItem.title}
                          </h4>
                          <p className="text-xs text-on-surface-variant line-clamp-1">
                            {newsItem.excerpt}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-border-subtle/60 flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-text-muted">
                    Lifestyle · Trends · Habit
                  </span>
                  <Link
                    to="/konten?tipe=news"
                    className="font-display text-xs font-bold text-primary inline-flex items-center gap-1 hover:translate-x-0.5 transition-transform"
                  >
                    <span>Lihat Semua News</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </aside>
            </div>
          )}

          {/* Newly Uploaded & Trending Grid */}
          <div className="flex flex-col gap-4 pt-1">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded bg-volt-accent text-primary font-mono text-[10px] font-bold uppercase tracking-wider">
                  {activeContentTab === 'all'
                    ? 'BARU DIUPLOAD & KURASI HARIAN'
                    : DASHBOARD_CONTENT_TABS.find((t) => t.id === activeContentTab)?.label.toUpperCase()}
                </span>
                <span className="text-xs text-on-surface-variant hidden sm:inline">
                  News, Video, Penelitian &amp; Edukasi pilihan untuk dibaca hari ini
                </span>
              </div>
              <Link
                to="/konten"
                className="font-display text-xs font-bold text-primary inline-flex items-center gap-1 hover:underline"
              >
                <span>Buka Semua Konten</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {newlyUploadedGridItems.length === 0 ? (
              <div className="py-12 text-center bg-surface-white rounded-2xl border border-border-subtle/60 flex flex-col items-center gap-3 px-4">
                <p className="font-display text-sm font-bold text-on-surface">
                  Belum ada konten untuk kombinasi filter ini
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveContentTab('all');
                    setActiveTopic('all');
                  }}
                  className="h-9 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider"
                >
                  Tampilkan Semua
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {newlyUploadedGridItems.map((item) => (
                  <EditorialCard key={item.id} item={item} />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* TEASER TOKO ONLINE — PRODUK KURASI TERPOPULER */}
      <section
        id="toko-preview-section"
        className="w-full px-4 sm:px-6 lg:px-10 py-10 lg:py-14 bg-surface"
      >
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-secondary">
                TOKO ONLINE OERBANSTORE
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-on-surface">
                Produk esensial <span className="italic font-normal">penunjang gaya hidup.</span>
              </h2>
            </div>

            <Link
              to="/produk"
              className="h-10 px-4 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <span>Semua Produk ({products.length})</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5">
            {featuredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                selectedSize={selectedSize}
                isFavorite={wishlistSet.has(product.id)}
                hasRestockAlert={restockSet.has(product.id)}
                onInspect={onInspectProduct}
                onToggleWishlist={onToggleWishlist}
                onQuickAdd={onQuickAdd}
                onToggleRestockAlert={onToggleRestockAlert}
                showBatchLabel
              />
            ))}
          </div>
        </div>
      </section>

      {/* VISUAL SIZE GUIDE SPOTLIGHT */}
      <SizeSpotlight
        selectedSize={selectedSize}
        onSelectSize={onSelectSize}
        onInspectGarmentWithSize={(size) =>
          onInspectProduct(products[0], size)
        }
      />

      {/* KEUNGGULAN BELANJA */}
      <section className="w-full px-4 sm:px-6 lg:px-10 py-10 lg:py-14 bg-surface-container-high">
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-on-surface text-balance">
            Kualitas yang terasa <span className="italic font-normal">sejak pemakaian pertama.</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 sm:p-6 rounded-xl bg-surface-white shadow-sm flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-on-surface">
                  Material Terkurasi
                </h3>
                <Shirt className="w-5 h-5 text-on-surface shrink-0" strokeWidth={1.7} />
              </div>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Apparel katun tebal, skincare lembut, dan perlengkapan harian pilihan yang awet dipakai.
              </p>
            </div>

            <div className="p-5 sm:p-6 rounded-xl bg-surface-white shadow-sm flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-on-surface">
                  Ukuran Akurat 1:1
                </h3>
                <Ruler className="w-5 h-5 text-on-surface shrink-0" strokeWidth={1.7} />
              </div>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Setiap potongan diukur langsung sehingga pas sesuai ekspektasi saat paket tiba.
              </p>
            </div>

            <div className="p-5 sm:p-6 rounded-xl bg-surface-white shadow-sm flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-on-surface">
                  Kirim Cepat &amp; Tukar Size
                </h3>
                <Truck className="w-5 h-5 text-on-surface shrink-0" strokeWidth={1.7} />
              </div>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Order sebelum 15:00 dikirim hari yang sama, plus garansi tukar size gratis 7 hari.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* BANNER AJAKAN KONTEN & BELANJA */}
      <section className="w-full px-4 sm:px-6 lg:px-10 py-12 lg:py-16 bg-primary text-on-primary">
        <div className="max-w-6xl mx-auto flex flex-col gap-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-7 flex flex-col gap-3">
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold text-surface-white leading-tight text-balance">
                Bangun kebiasaan lebih baik dan tampil percaya diri setiap hari.
              </h2>
              <p className="text-sm sm:text-base text-surface-container-highest/80 max-w-2xl">
                Ikuti update harian Lifestyle, Trends, dan Habit dari AI Agent kami atau lengkapi kebutuhan esensial Anda di toko online.
              </p>
            </div>
            <div className="lg:col-span-5 flex flex-col sm:flex-row lg:justify-end gap-3">
              <Link
                to="/konten"
                className="px-5 h-12 rounded-xl bg-surface-white/12 text-surface-white font-display text-sm font-bold flex items-center justify-center gap-2 hover:bg-surface-white/20 active:scale-95 transition-all whitespace-nowrap"
              >
                <Newspaper className="w-4 h-4 text-volt-accent" />
                <span>Baca Konten</span>
              </Link>
              <Link
                to="/produk"
                className="px-6 h-12 rounded-xl bg-volt-accent text-primary font-display text-sm font-bold flex items-center justify-center gap-2 hover:brightness-95 active:scale-95 transition-all whitespace-nowrap"
              >
                <span>Belanja Produk</span>
                <ShoppingBag className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* TRUST BADGES & FOOTER META */}
      <footer className="w-full px-4 sm:px-6 lg:px-10 pt-10 pb-8 bg-surface-alabaster border-t border-border-subtle">
        <div className="max-w-6xl mx-auto flex flex-col gap-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-6 flex flex-col gap-3">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-text-muted">
                Metode Pembayaran Resmi
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {['QRIS INSTANT', 'BCA VA', 'MANDIRI', 'GOPAY', 'SHOPEEPAY'].map((method) => (
                  <span
                    key={method}
                    className="px-3 py-1.5 rounded-lg bg-surface-white shadow-sm border border-border-subtle/60 font-mono text-[11px] font-bold text-on-surface"
                  >
                    {method}
                  </span>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-3 gap-6">
              <div className="flex flex-col gap-2 items-start">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-primary">
                  Eksplorasi
                </span>
                <Link
                  to="/konten"
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  Halaman Konten
                </Link>
                <Link
                  to="/produk"
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  Toko Produk
                </Link>
                <Link
                  to="/konten?tipe=news"
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  News Terkini
                </Link>
              </div>

              <div className="flex flex-col gap-2 items-start">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-primary">
                  Bantuan
                </span>
                <Link
                  to="/panduan-ukuran"
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  Panduan Ukuran
                </Link>
                <Link
                  to="/kebijakan-retur"
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  Syarat Retur &amp; Size
                </Link>
                <Link
                  to="/lacak-pesanan"
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  Lacak Resi Pengiriman
                </Link>
              </div>

              <div className="flex flex-col gap-2 items-start">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-primary">
                  Komunitas
                </span>
                <button
                  type="button"
                  onClick={() => onNotify('Instagram @oerbanstore — ikuti konten harian & produk terbaru.')}
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  Instagram @oerbanstore
                </button>
                <button
                  type="button"
                  onClick={() => onNotify('TikTok @oerbanstore — inspirasi lifestyle & habit harian.')}
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  TikTok @oerbanstore
                </button>
                <button
                  type="button"
                  onClick={() => onNotify('WhatsApp CS aktif setiap hari 09:00–21:00 WIB.')}
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  WhatsApp CS
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-border-subtle flex items-center justify-center sm:justify-start">
            <span className="font-mono text-[10px] text-text-muted uppercase tracking-widest">
              OERBANSTORE INDONESIA © 2026
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
