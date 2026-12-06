import { useMemo, useState } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import { CatalogCategory, GarmentSize, Product } from '../types';
import { ProductCard } from './ProductCard';

interface KoleksiViewProps {
  products: Product[];
  selectedSize: GarmentSize;
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  restockAlertIds: string[];
  onToggleRestockAlert: (productId: string) => void;
  onInspectProduct: (product: Product, preferredSize?: GarmentSize) => void;
  onQuickAdd: (product: Product, size: GarmentSize) => void;
  onBack: () => void;
}

const FILTER_OPTIONS: CatalogCategory[] = ['Semua', 'Pria', 'Wanita', 'Outerwear', 'Tees', 'Bottoms'];

export function KoleksiView({
  products,
  selectedSize,
  wishlistIds,
  onToggleWishlist,
  restockAlertIds,
  onToggleRestockAlert,
  onInspectProduct,
  onQuickAdd,
  onBack,
}: KoleksiViewProps) {
  const [activeFilter, setActiveFilter] = useState<CatalogCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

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

  const filteredProducts = sortedProducts.filter((product) => {
    const matchesCategory = product.filterTags.includes(activeFilter);
    if (!matchesCategory) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      product.name.toLowerCase().includes(q) ||
      product.category.toLowerCase().includes(q) ||
      product.colorway.toLowerCase().includes(q) ||
      product.fitSilhouette.toLowerCase().includes(q)
    );
  });

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* Top Heading & Inline Search inside Koleksi */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali"
              className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0 active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                Semua Koleksi
              </h1>
              <p className="text-sm text-on-surface-variant mt-1">
                Diurutkan dari produk paling laris hingga pilihan terbaru.
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari item di koleksi..."
              aria-label="Cari item di koleksi"
              className="w-full h-11 pl-10 pr-9 rounded-xl bg-surface-white border border-border-subtle text-sm text-on-surface placeholder:text-text-muted focus:outline-2 focus:outline-primary"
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

        {/* Category Filter Tabs */}
        <div
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
          role="tablist"
          aria-label="Filter Kategori Koleksi"
        >
          {FILTER_OPTIONS.map((category) => {
            const isSelected = activeFilter === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveFilter(category)}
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

        {/* Product Grid: Best Seller First */}
        {filteredProducts.length === 0 ? (
          <div className="py-16 text-center bg-surface-white rounded-2xl border border-border-subtle/60 flex flex-col items-center gap-3 px-4">
            <p className="font-display text-base font-semibold text-on-surface">
              Item tidak ditemukan
            </p>
            <p className="text-sm text-on-surface-variant">
              Coba kata kunci lain atau pilih kategori Semua.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveFilter('Semua');
                setSearchQuery('');
              }}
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
                isFavorite={wishlistIds.includes(product.id)}
                hasRestockAlert={restockAlertIds.includes(product.id)}
                onInspect={onInspectProduct}
                onToggleWishlist={onToggleWishlist}
                onQuickAdd={onQuickAdd}
                onToggleRestockAlert={onToggleRestockAlert}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
