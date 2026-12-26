import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Clock,
  Flame,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { EditorialCard, getContentTypeIcon } from '../components/EditorialCard';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { CONTENT_TOPIC_META, CONTENT_TYPE_META } from '../data/editorialContent';
import { useEditorialFeed } from '../hooks/useEditorialFeed';
import { formatEditionDateLabel, formatRelativeEditorialTime } from '../services/contentApi';
import type { ContentTopic, ContentType } from '../types';

const TYPE_FILTERS: Array<{ id: 'all' | ContentType; label: string }> = [
  { id: 'all', label: 'Semua Konten' },
  { id: 'news', label: 'News' },
  { id: 'video', label: 'Video' },
  { id: 'research', label: 'Penelitian' },
  { id: 'education', label: 'Edukasi' },
];

const TOPIC_FILTERS: Array<{ id: 'all' | ContentTopic; label: string }> = [
  { id: 'all', label: 'Semua Topik' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'trends', label: 'Trends' },
  { id: 'habit', label: 'Habit' },
];

export function ContentHubPage() {
  const { isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { items, editionDate, lastUpdatedAt, latestRun, isLoading, refresh } = useEditorialFeed();
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');

  const rawType = searchParams.get('tipe') as 'all' | ContentType | null;
  const activeType: 'all' | ContentType =
    rawType && TYPE_FILTERS.some((f) => f.id === rawType) ? rawType : 'all';

  const rawTopic = searchParams.get('topik') as 'all' | ContentTopic | null;
  const activeTopic: 'all' | ContentTopic =
    rawTopic && TOPIC_FILTERS.some((f) => f.id === rawTopic) ? rawTopic : 'all';

  const updateFilters = (nextType: 'all' | ContentType, nextTopic: 'all' | ContentTopic) => {
    const params = new URLSearchParams();
    if (nextType !== 'all') params.set('tipe', nextType);
    if (nextTopic !== 'all') params.set('topik', nextTopic);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    setSearchParams(params, { replace: true });
  };

  const countByType = useMemo(() => {
    const counts: Record<string, number> = { all: items.length, news: 0, video: 0, research: 0, education: 0 };
    for (const item of items) {
      counts[item.contentType] = (counts[item.contentType] || 0) + 1;
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (activeType !== 'all' && item.contentType !== activeType) return false;
      if (activeTopic !== 'all' && item.topic !== activeTopic) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.excerpt.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.sourceName.toLowerCase().includes(q)
      );
    });
  }, [items, activeType, activeTopic, searchQuery]);

  const showEditorialSpotlight =
    activeType === 'all' && activeTopic === 'all' && !searchQuery.trim() && filteredItems.length >= 4;

  const spotlightItem = useMemo(() => {
    if (!showEditorialSpotlight) return null;
    return filteredItems.find((i) => i.isTrending) || filteredItems[0];
  }, [showEditorialSpotlight, filteredItems]);

  const breakingSidebarItems = useMemo(() => {
    if (!spotlightItem) return [];
    const newsFirst = filteredItems.filter(
      (i) => i.id !== spotlightItem.id && (i.contentType === 'news' || i.isBreakingNews)
    );
    const others = filteredItems.filter(
      (i) => i.id !== spotlightItem.id && !newsFirst.some((n) => n.id === i.id)
    );
    return [...newsFirst, ...others].slice(0, 4);
  }, [filteredItems, spotlightItem]);

  const remainingGridItems = useMemo(() => {
    if (!showEditorialSpotlight || !spotlightItem) return filteredItems;
    return filteredItems.filter((i) => i.id !== spotlightItem.id);
  }, [filteredItems, showEditorialSpotlight, spotlightItem]);

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead
        title="Konten Edukatif, News, Video & Penelitian — Lifestyle, Trends & Habit | OerbanStore"
        description="Berita terkini, video kurasi, ringkasan penelitian ilmiah, dan panduan edukatif tentang lifestyle, trends, dan habit yang update otomatis setiap hari oleh AI Agent."
        canonicalPath="/konten"
      />

      <div className="max-w-6xl mx-auto flex flex-col gap-7">
        {/* Editorial Hub Hero Banner */}
        <div className="bg-primary text-on-primary rounded-2xl p-6 sm:p-8 lg:p-10 overflow-hidden relative shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="flex flex-col gap-3 max-w-2xl">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-volt-accent text-primary font-mono text-[10px] font-bold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse" />
                  <span>DAILY AI AGENT · AUTO-UPDATE</span>
                </span>
                <span className="font-mono text-[11px] text-surface-container-highest/80">
                  Edisi {formatEditionDateLabel(editionDate)}
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-surface-white leading-[1.05] text-balance">
                Konten Edukatif, News &amp; Riset <span className="italic font-normal text-volt-accent">Harian.</span>
              </h1>

              <p className="text-sm sm:text-base text-surface-container-highest/85 leading-relaxed">
                News terkini, video breakdown, ringkasan penelitian, dan edukasi praktis seputar{' '}
                <strong className="text-surface-white font-semibold">Lifestyle</strong>,{' '}
                <strong className="text-surface-white font-semibold">Trends</strong>, dan{' '}
                <strong className="text-surface-white font-semibold">Habit</strong> — dikurasi dan diperbarui otomatis tiap hari.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={refresh}
                  disabled={isLoading}
                  className="h-10 px-4 rounded-xl bg-surface-white/12 hover:bg-surface-white/20 text-surface-white font-display text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>Sinkron Edisi</span>
                </button>
                <Link
                  to="/produk"
                  className="h-10 px-4 rounded-xl bg-volt-accent text-primary hover:brightness-95 font-display text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all"
                >
                  <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Toko Produk</span>
                </Link>
              </div>

              <span className="font-mono text-[10px] text-surface-container-highest/70">
                Terakhir diperbarui: {formatRelativeEditorialTime(lastUpdatedAt)}
                {latestRun ? ` · ${latestRun.modelUsed}` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Search & Multi-Dimensional Filter Controls */}
        <div className="bg-surface-white rounded-2xl p-4 sm:p-5 border border-border-subtle/70 shadow-xs flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Format Tabs */}
            <div
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 md:pb-0"
              role="group"
              aria-label="Filter Format Konten"
            >
              {TYPE_FILTERS.map((tab) => {
                const isSelected = activeType === tab.id;
                const Icon = tab.id === 'all' ? Sparkles : getContentTypeIcon(tab.id);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => updateFilters(tab.id, activeTopic)}
                    className={`h-10 px-3.5 rounded-lg font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-primary text-on-primary shadow-xs'
                        : 'bg-surface-container-low text-on-surface hover:bg-surface-container border border-border-subtle/60'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                        isSelected ? 'bg-surface-white/15 text-volt-accent' : 'bg-surface-white text-text-muted'
                      }`}
                    >
                      {countByType[tab.id] || 0}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-72 shrink-0">
              <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari news, riset, habit..."
                aria-label="Cari konten edukatif"
                className="w-full h-10 pl-10 pr-8 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface placeholder:text-text-muted focus:outline-2 focus:outline-primary"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian konten"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded flex items-center justify-center text-text-muted hover:text-on-surface"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Topic Pills */}
          <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-border-subtle/50">
            <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Filter Topik">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted mr-1">
                Topik:
              </span>
              {TOPIC_FILTERS.map((topic) => {
                const isSelected = activeTopic === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => updateFilters(activeType, topic.id)}
                    className={`h-8 px-3 rounded-full font-display text-xs font-bold transition-colors ${
                      isSelected
                        ? 'bg-volt-accent text-primary ring-1 ring-primary/20'
                        : 'bg-surface-container-low text-on-surface-variant hover:text-primary hover:bg-surface-container'
                    }`}
                  >
                    {topic.label}
                  </button>
                );
              })}
            </div>

            <span className="font-mono text-xs text-text-muted tabular-nums">
              {filteredItems.length} konten ditampilkan
            </span>
          </div>
        </div>

        {/* Active Topic Description Strip */}
        {activeTopic !== 'all' && (
          <div className="px-4 py-3 rounded-xl bg-surface-container-low border border-border-subtle/60 flex items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-on-surface-variant">
              <strong className="font-display text-on-surface">
                {CONTENT_TOPIC_META[activeTopic].label}:
              </strong>{' '}
              {CONTENT_TOPIC_META[activeTopic].tagline}
            </p>
            <button
              type="button"
              onClick={() => updateFilters(activeType, 'all')}
              className="font-mono text-[11px] font-bold text-primary shrink-0 hover:underline"
            >
              Reset Topik
            </button>
          </div>
        )}

        {/* Editorial Spotlight + News Feed Sidebar */}
        {spotlightItem && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7">
              <EditorialCard item={spotlightItem} variant="featured" />
            </div>

            <aside className="lg:col-span-5 bg-surface-white rounded-2xl border border-border-subtle/70 p-5 flex flex-col justify-between gap-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-border-subtle/60">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-crimson-danger animate-pulse" />
                  <h2 className="font-display text-base font-bold text-on-surface">
                    News &amp; Upload Terbaru
                  </h2>
                </div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-secondary">
                  LIVE FEED
                </span>
              </div>

              <div className="flex flex-col divide-y divide-border-subtle/60 flex-1">
                {breakingSidebarItems.map((newsItem, idx) => {
                  const meta = CONTENT_TYPE_META[newsItem.contentType];
                  return (
                    <Link
                      key={newsItem.id}
                      to={`/konten/${newsItem.slug}`}
                      className="group py-3 first:pt-0 last:pb-0 flex items-start gap-3 transition-colors"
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
                          <span className="font-mono text-[10px] text-text-muted inline-flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                            {formatRelativeEditorialTime(newsItem.publishedAt)}
                          </span>
                        </div>
                        <h3 className="font-display text-sm font-bold text-on-surface leading-snug line-clamp-2 group-hover:underline">
                          {newsItem.title}
                        </h3>
                      </div>
                    </Link>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-border-subtle/60 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-text-muted">
                  <Flame className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  <span>Diperbarui otomatis tiap 07:00 WIB</span>
                </span>
                <button
                  type="button"
                  onClick={() => updateFilters('news', activeTopic)}
                  className="font-display text-xs font-bold text-primary inline-flex items-center gap-1 hover:underline"
                >
                  <span>Semua News</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content Grid */}
        {remainingGridItems.length === 0 ? (
          <div
            aria-live="polite"
            className="py-16 text-center bg-surface-white rounded-2xl border border-border-subtle/60 flex flex-col items-center gap-3 px-4"
          >
            <p className="font-display text-base font-semibold text-on-surface">
              Konten belum ditemukan
            </p>
            <p className="text-sm text-on-surface-variant">
              Coba kata kunci lain atau tampilkan semua kategori dan topik.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                updateFilters('all', 'all');
              }}
              className="h-10 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {remainingGridItems.map((item) => (
              <EditorialCard key={item.id} item={item} />
            ))}
          </div>
        )}

        {/* Automated Daily AI Agent Info Strip */}
        <div className="p-5 sm:p-6 rounded-2xl bg-surface-container-low border border-border-subtle/70 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-primary text-volt-accent flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-on-surface">
                Didukung Oerban Daily Editorial AI Agent
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5 max-w-2xl leading-relaxed">
                Setiap hari pukul 07:00 WIB, AI Agent kami secara otomatis menyusun edisi terbaru berisi News, Video Kurasi, Ringkasan Penelitian, dan Edukasi seputar Lifestyle, Trends, dan Habit.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isAdmin && (
              <Link
                to="/admin/konten"
                className="h-10 px-4 rounded-xl bg-surface-white border border-border-subtle hover:bg-surface-container font-display text-xs font-bold text-on-surface inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
                <span>Kelola Agent</span>
              </Link>
            )}
            <Link
              to="/produk"
              className="h-10 px-4 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold inline-flex items-center gap-1.5"
            >
              <span>Jelajahi Produk</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
