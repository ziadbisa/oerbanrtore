import { useCallback, useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Compass, Ruler, Search, X } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { CatalogCategory, GarmentSize, Product } from '../types';

const STORE_CATEGORY_FILTERS: CatalogCategory[] = [
  'Semua',
  'Baju',
  'Celana',
  'Sepatu',
  'Aksesori',
  'Skincare',
  'Parfum',
  'Tools',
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
    storeSettings,
  } = useStore();

  const rawCategory = searchParams.get('kategori') as CatalogCategory | null;
  const activeFilter: CatalogCategory =
    rawCategory && STORE_CATEGORY_FILTERS.includes(rawCategory) ? rawCategory : 'Semua';
  const searchQuery = searchParams.get('q') || '';
  const deferredSearchQuery = useDeferredValue(searchQuery);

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

  const hideOutOfStock = storeSettings.products.hideOutOfStock;

  const sortedProducts = useMemo(
    () =>
      [...products]
        .filter((p) => !hideOutOfStock || !p.soldOut)
        .sort((a, b) => {
          const aBest = a.shortTag === 'Best Seller' ? 1 : 0;
          const bBest = b.shortTag === 'Best Seller' ? 1 : 0;
          if (aBest !== bBest) return bBest - aBest;
          const aSold = a.soldOut ? 1 : 0;
          const bSold = b.soldOut ? 1 : 0;
          if (aSold !== bSold) return aSold - bSold;
          return b.soldCount - a.soldCount;
        }),
    [products, hideOutOfStock]
  );

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);
  const restockSet = useMemo(() => new Set(restockAlertIds), [restockAlertIds]);

  const filteredProducts = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    return sortedProducts.filter((product) => {
      if (!product.filterTags.includes(activeFilter)) return false;
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.colorway.toLowerCase().includes(q) ||
        product.fabricSpec.toLowerCase().includes(q) ||
        product.fitSilhouette.toLowerCase().includes(q) ||
        product.filterTags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [sortedProducts, activeFilter, deferredSearchQuery]);

  const handleInspectProduct = useCallback(
    (p: Product, sz: GarmentSize) => {
      setSelectedSize(sz);
      navigate(`/produk/${p.slug}?size=${sz}`);
    },
    [navigate, setSelectedSize]
  );

  const handleQuickAdd = useCallback(
    (p: Product, sz: GarmentSize) => {
      addToCart(p, sz, 1, p.colorway);
    },
    [addToCart]
  );

  const pageTitle =
    activeFilter !== 'Semua'
      ? `Store ${activeFilter} — Koleksi Pilihan | OerbanStore`
      : 'Store — Baju, Sepatu, Skincare & Parfum | OerbanStore';

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead
        title={pageTitle}
        description="Kurasi Store OerbanStore: baju, celana, sepatu, aksesori, skincare, parfum & tools dengan ukuran presisi 1:1 dan garansi tukar size gratis 7 hari."
        canonicalPath="/store"
        robots={searchQuery.trim() ? 'noindex, follow' : 'index, follow'}
      />

      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* Dedicated Store Header */}
        <div className="bg-surface-white rounded-2xl p-5 sm:p-7 border border-border-subtle/70 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-3.5">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Kembali ke Beranda"
              title="Beranda"
              className="w-10 h-10 rounded-xl bg-surface-container hover:bg-surface-container-high border border-border-subtle/70 flex items-center justify-center text-on-surface transition-colors shrink-0 active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-primary text-volt-accent font-mono text-[10px] font-bold uppercase tracking-wider">
                  OERBAN STORE
                </span>
                <Link
                  to="/urban"
                  className="font-mono text-[11px] font-semibold text-on-surface-variant hover:text-primary inline-flex items-center gap-1 transition-colors"
                >
                  <Compass className="w-3 h-3" aria-hidden="true" />
                  <span>Pindah ke Urban</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </Link>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                {activeFilter !== 'Semua' ? `Store · ${activeFilter}` : 'Store Pilihan'}
              </h1>
              <p className="text-xs sm:text-sm text-on-surface-variant max-w-xl">
                {activeFilter !== 'Semua'
                  ? `Menampilkan kurasi ${activeFilter.toLowerCase()} paling diminati dari OerbanStore.`
                  : 'Menampilkan seluruh produk pilihan dari Baju, Celana, Sepatu, Aksesori, Skincare, Parfum hingga Tools.'}
              </p>
            </div>
          </div>

          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => updateParams(activeFilter, e.target.value)}
              placeholder="Cari baju, celana, skincare, parfum..."
              aria-label="Cari produk di Store"
              className="w-full h-11 pl-10 pr-9 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface placeholder:text-text-muted focus:outline-2 focus:outline-primary"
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

        {/* Category Menu Strip Above Products */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            role="group"
            aria-label="Menu Kategori Store"
          >
            {STORE_CATEGORY_FILTERS.map((category) => {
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

          <div className="flex items-center gap-3 shrink-0">
            {activeFilter !== 'Semua' && (
              <button
                type="button"
                onClick={() => updateParams('Semua', searchQuery)}
                className="px-3 h-9 rounded-lg bg-surface-white border border-border-subtle text-[11px] font-display font-bold uppercase tracking-wider text-on-surface-variant hover:text-primary hover:border-primary/40 transition-colors whitespace-nowrap"
              >
                ← Semua Produk
              </button>
            )}
            <span className="font-mono text-xs text-text-muted tabular-nums">
              {filteredProducts.length} produk
            </span>
          </div>
        </div>

        <h2 className="sr-only">Daftar Produk Store</h2>

        {filteredProducts.length === 0 ? (
          <div
            aria-live="polite"
            className="py-16 text-center bg-surface-white rounded-2xl border border-border-subtle/60 flex flex-col items-center gap-3 px-4"
          >
            <p className="font-display text-base font-semibold text-on-surface">
              Produk tidak ditemukan
            </p>
            <p className="text-sm text-on-surface-variant">
              Coba kata kunci lain atau pilih kategori Semua.
            </p>
            <button
              type="button"
              onClick={() => updateParams('Semua', '')}
              className="h-10 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider"
            >
              Reset Filter
            </button>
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
                onInspect={handleInspectProduct}
                onToggleWishlist={toggleWishlist}
                onQuickAdd={handleQuickAdd}
                onToggleRestockAlert={toggleRestockAlert}
                showBatchLabel
              />
            ))}
          </div>
        )}

        {/* Helpful Footer Strip */}
        <div className="mt-2 p-5 rounded-2xl bg-surface-white border border-border-subtle/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary text-volt-accent flex items-center justify-center shrink-0">
              <Ruler className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-on-surface">
                Butuh panduan ukuran sebelum checkout?
              </h2>
              <p className="text-xs text-on-surface-variant">
                Gunakan kalkulator fit BB/TB 1:1 untuk rekomendasi ukuran paling pas di badan.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/panduan-ukuran"
              className="h-10 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high font-display text-xs font-bold text-on-surface inline-flex items-center"
            >
              Panduan Ukuran
            </Link>
            <Link
              to="/urban"
              className="h-10 px-4 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold inline-flex items-center gap-1"
            >
              <span>Buka Urban</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
