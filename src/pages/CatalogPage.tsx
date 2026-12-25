import { useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Search, X } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { CatalogCategory } from '../types';

const FILTER_OPTIONS: CatalogCategory[] = [
  'Semua',
  'Pria',
  'Wanita',
  'Tees',
  'Outerwear',
  'Bottoms',
  'Topi & Aksesoris',
  'Skincare',
];

export function CatalogPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const {
    products,
    selectedSize,
    setSelectedSize,
    wishlistIds,
    toggleWishlist,
    restockAlertIds,
    toggleRestockAlert,
    addToCart,
  } = useStore();

  const rawCategory = searchParams.get('kategori') as CatalogCategory | null;
  const activeFilter: CatalogCategory =
    rawCategory && FILTER_OPTIONS.includes(rawCategory) ? rawCategory : 'Semua';
  const searchQuery = searchParams.get('q') || '';

  useEffect(() => {
    if (searchParams.get('focus') === 'search') {
      searchInputRef.current?.focus();
    }
  }, [searchParams]);

  const updateParams = (nextFilter: CatalogCategory, nextQuery: string) => {
    const params = new URLSearchParams();
    if (nextFilter !== 'Semua') params.set('kategori', nextFilter);
    if (nextQuery.trim()) params.set('q', nextQuery);
    setSearchParams(params, { replace: true });
  };

  const sortedProducts = useMemo(
    () =>
      [...products].sort((a, b) => {
        const aBest = a.shortTag === 'Best Seller' ? 1 : 0;
        const bBest = b.shortTag === 'Best Seller' ? 1 : 0;
        if (aBest !== bBest) return bBest - aBest;
        const aSold = a.soldOut ? 1 : 0;
        const bSold = b.soldOut ? 1 : 0;
        if (aSold !== bSold) return aSold - bSold;
        return b.soldCount - a.soldCount;
      }),
    [products]
  );

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);
  const restockSet = useMemo(() => new Set(restockAlertIds), [restockAlertIds]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedProducts.filter((product) => {
      if (!product.filterTags.includes(activeFilter)) return false;
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q) ||
        product.colorway.toLowerCase().includes(q) ||
        product.fabricSpec.toLowerCase().includes(q) ||
        product.fitSilhouette.toLowerCase().includes(q)
      );
    });
  }, [sortedProducts, activeFilter, searchQuery]);

  const pageTitle =
    activeFilter !== 'Semua'
      ? `Kurasi ${activeFilter} Simple Life | OerbanStore`
      : 'Katalog Multi-Kategori Terkurasi Riset & Sentimen | OerbanStore';

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead
        title={pageTitle}
        description="Banyak kategori gaya hidup, hanya sedikit produk terbaik yang lolos saringan riset & sentimen positif pengguna di OerbanStore. Lengkap ukuran presisi 1:1."
        canonicalPath="/koleksi"
        robots={searchQuery.trim() ? 'noindex, follow' : 'index, follow'}
      />
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Kembali ke Home"
              className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0 active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-secondary block">
                KURASI KETAT · RISET &amp; SENTIMEN POSITIF
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                Katalog Pilihan Simple Life
              </h1>
              <p className="text-sm text-on-surface-variant mt-1">
                Banyak kategori, hanya sedikit produk berkinerja terbaik dan bersentimen positif nyata yang lolos di sini.
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => updateParams(activeFilter, e.target.value)}
              placeholder="Cari atasan, celana, aksesoris, skincare..."
              aria-label="Cari item di koleksi"
              className="w-full h-11 pl-10 pr-9 rounded-xl bg-surface-white border border-border-subtle text-sm text-on-surface placeholder:text-text-muted focus:outline-2 focus:outline-primary"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => updateParams(activeFilter, '')}
                aria-label="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-text-muted hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
          role="group"
          aria-label="Filter Kategori Koleksi"
        >
          {FILTER_OPTIONS.map((category) => {
            const isSelected = activeFilter === category;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updateParams(category, searchQuery)}
                className={`px-4 h-10 rounded-lg font-display text-xs font-bold uppercase tracking-wider shrink-0 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-primary ${
                  isSelected
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-white text-on-surface hover:bg-surface-container border border-border-subtle/70'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        <h2 className="sr-only">Daftar Produk Koleksi</h2>

        {filteredProducts.length === 0 ? (
          <div
            aria-live="polite"
            className="py-16 text-center bg-surface-white rounded-2xl border border-border-subtle/60 flex flex-col items-center gap-3 px-4"
          >
            <p className="font-display text-base font-semibold text-on-surface">
              {activeFilter === 'Topi & Aksesoris' || activeFilter === 'Skincare'
                ? `Kandidat ${activeFilter} Sedang Melewati Saringan Riset & Sentimen`
                : 'Item tidak ditemukan'}
            </p>
            <p className="text-sm text-on-surface-variant max-w-md">
              {activeFilter === 'Topi & Aksesoris' || activeFilter === 'Skincare'
                ? 'OerbanStore hanya merilis sedikit produk terbaik yang telah lulus uji kualitas dan ulasan positif pengguna. Gunakan Orkestra Gaya AI untuk panduan kategori ini sekarang.'
                : 'Coba kata kunci lain atau pilih kategori Semua.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => updateParams('Semua', '')}
                className="h-10 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider"
              >
                Lihat Produk Lolos Kurasi
              </button>
              {(activeFilter === 'Topi & Aksesoris' || activeFilter === 'Skincare') && (
                <button
                  type="button"
                  onClick={() => navigate('/orkestra-gaya')}
                  className="h-10 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-display text-xs font-bold uppercase tracking-wider"
                >
                  Buka Orkestra Gaya AI
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {filteredProducts.map((product) => (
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
                onQuickAdd={(p, sz) => addToCart(p, sz, 1)}
                onToggleRestockAlert={toggleRestockAlert}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
