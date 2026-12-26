import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Ruler, Search, X } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { CatalogCategory } from '../types';

interface DepartmentPageProps {
  segment: 'PRIA' | 'WANITA';
}

const DEPARTMENT_MENU_CATEGORIES: CatalogCategory[] = [
  'Baju',
  'Celana',
  'Sepatu',
  'Aksesori',
  'Skincare',
  'Parfum',
  'Tools',
];

export function DepartmentPage({ segment }: DepartmentPageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState('');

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
  const activeFilter: CatalogCategory | null =
    rawCategory && DEPARTMENT_MENU_CATEGORIES.includes(rawCategory) ? rawCategory : null;

  useEffect(() => {
    setSearchQuery('');
  }, [segment]);

  const isPria = segment === 'PRIA';
  const segmentLabel = isPria ? 'Pria' : 'Wanita';
  const altPath = isPria ? '/wanita' : '/pria';
  const altLabel = isPria ? 'Wanita' : 'Pria';

  const setCategoryFilter = (category: CatalogCategory | null) => {
    const nextParams = new URLSearchParams();
    if (category) {
      nextParams.set('kategori', category);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const bestSellerSegmentProducts = useMemo(() => {
    return [...products]
      .filter((p) => p.category === segment || p.category === 'UNISEX')
      .sort((a, b) => {
        const aBest = a.shortTag === 'Best Seller' ? 1 : 0;
        const bBest = b.shortTag === 'Best Seller' ? 1 : 0;
        if (aBest !== bBest) return bBest - aBest;
        const aSold = a.soldOut ? 1 : 0;
        const bSold = b.soldOut ? 1 : 0;
        if (aSold !== bSold) return aSold - bSold;
        return b.soldCount - a.soldCount;
      });
  }, [products, segment]);

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);
  const restockSet = useMemo(() => new Set(restockAlertIds), [restockAlertIds]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bestSellerSegmentProducts.filter((product) => {
      if (activeFilter && !product.filterTags.includes(activeFilter)) return false;
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.colorway.toLowerCase().includes(q) ||
        product.fabricSpec.toLowerCase().includes(q) ||
        product.fitSilhouette.toLowerCase().includes(q)
      );
    });
  }, [bestSellerSegmentProducts, activeFilter, searchQuery]);

  const canonicalPath = isPria ? '/pria' : '/wanita';
  const seoTitle = isPria
    ? 'Koleksi Pria Best Seller — Baju, Celana, Sepatu, Aksesori, Skincare, Parfum & Tools | OerbanStore'
    : 'Koleksi Wanita Best Seller — Baju, Celana, Sepatu, Aksesori, Skincare, Parfum & Tools | OerbanStore';
  const seoDescription = isPria
    ? 'Kurasi Best Seller Pria OerbanStore: baju, celana, sepatu, aksesori, skincare, parfum & grooming tools dengan ukuran presisi 1:1 dan garansi tukar size 7 hari.'
    : 'Kurasi Best Seller Wanita OerbanStore: baju, celana, sepatu, aksesori & perhiasan, skincare, parfum & beauty tools dengan garansi tukar size gratis 7 hari.';

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead title={seoTitle} description={seoDescription} canonicalPath={canonicalPath} />

      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* Dedicated Department Header */}
        <div className="bg-surface-white rounded-2xl p-5 sm:p-7 border border-border-subtle/70 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-3.5">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Kembali ke Dashboard Utama"
              title="Dashboard Utama"
              className="w-10 h-10 rounded-xl bg-surface-container hover:bg-surface-container-high border border-border-subtle/70 flex items-center justify-center text-on-surface transition-colors shrink-0 active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-primary text-volt-accent font-mono text-[10px] font-bold uppercase tracking-wider">
                  HALAMAN KHUSUS {segmentLabel.toUpperCase()}
                </span>
                <Link
                  to={altPath}
                  className="font-mono text-[11px] font-semibold text-on-surface-variant hover:text-primary inline-flex items-center gap-1 transition-colors"
                >
                  <span>Pindah ke {altLabel}</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </Link>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                {activeFilter ? `${activeFilter} ${segmentLabel}` : `Best Seller ${segmentLabel}`}
              </h1>
              <p className="text-xs sm:text-sm text-on-surface-variant max-w-xl">
                {activeFilter
                  ? `Menampilkan kurasi ${activeFilter.toLowerCase()} paling diminati untuk ${segmentLabel.toLowerCase()}.`
                  : `Menampilkan produk Best Seller ${segmentLabel.toLowerCase()} dari Baju, Celana, Sepatu, Aksesori, Skincare, Parfum hingga Tools.`}
              </p>
            </div>
          </div>

          {/* Search inside Department */}
          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Cari produk ${segmentLabel.toLowerCase()}...`}
              aria-label={`Cari produk di halaman ${segmentLabel}`}
              className="w-full h-11 pl-10 pr-9 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface placeholder:text-text-muted focus:outline-2 focus:outline-primary"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-text-muted hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Category Buttons Above Product Photos */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            role="group"
            aria-label={`Menu Kategori ${segmentLabel}`}
          >
            {DEPARTMENT_MENU_CATEGORIES.map((category) => {
              const isSelected = activeFilter === category;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setCategoryFilter(isSelected ? null : category)}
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
            {activeFilter && (
              <button
                type="button"
                onClick={() => setCategoryFilter(null)}
                className="px-3 h-9 rounded-lg bg-surface-white border border-border-subtle text-[11px] font-display font-bold uppercase tracking-wider text-on-surface-variant hover:text-primary hover:border-primary/40 transition-colors whitespace-nowrap"
              >
                ← Best Seller {segmentLabel}
              </button>
            )}
            <span className="font-mono text-xs text-text-muted tabular-nums">
              {filteredProducts.length} produk
            </span>
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div
            aria-live="polite"
            className="py-16 text-center bg-surface-white rounded-2xl border border-border-subtle/60 flex flex-col items-center gap-3 px-4"
          >
            <p className="font-display text-base font-semibold text-on-surface">
              Produk tidak ditemukan
            </p>
            <p className="text-sm text-on-surface-variant">
              Coba kata kunci lain atau lihat seluruh produk Best Seller {segmentLabel}.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter(null);
              }}
              className="h-10 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider"
            >
              Tampilkan Best Seller {segmentLabel}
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
                onInspect={(p, sz) => {
                  setSelectedSize(sz);
                  navigate(`/produk/${p.slug}?size=${sz}`);
                }}
                onToggleWishlist={toggleWishlist}
                onQuickAdd={(p, sz) => addToCart(p, sz, 1, p.colorway)}
                onToggleRestockAlert={toggleRestockAlert}
                showBatchLabel
              />
            ))}
          </div>
        )}

        {/* Helpful Footer Strip for Standalone Department Page */}
        <div className="mt-2 p-5 rounded-2xl bg-surface-white border border-border-subtle/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary text-volt-accent flex items-center justify-center shrink-0">
              <Ruler className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-on-surface">
                Butuh panduan ukuran atau melihat semua koleksi?
              </h2>
              <p className="text-xs text-on-surface-variant">
                Gunakan kalkulator fit BB/TB 1:1 atau jelajahi seluruh katalog lintas segmen.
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
              to="/koleksi"
              className="h-10 px-4 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold inline-flex items-center gap-1"
            >
              <span>Semua Koleksi</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
