import { useState } from 'react';
import { ArrowLeft, Bell, BellRing, Heart, Plus, Search, Star, X } from 'lucide-react';
import { BEST_SELLER_SORTED_PRODUCTS, formatIDR } from '../data/catalog';
import { CatalogCategory, GarmentSize, Product } from '../types';
import { ResilientImage } from './ResilientImage';

interface KoleksiViewProps {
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

  const filteredProducts = BEST_SELLER_SORTED_PRODUCTS.filter((product) => {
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
            {filteredProducts.map((product) => {
              const isFav = wishlistIds.includes(product.id);
              const hasRestockAlert = restockAlertIds.includes(product.id);

              return (
                <article
                  key={product.id}
                  className={`group flex flex-col bg-surface-white rounded-xl overflow-hidden shadow-sm border border-border-subtle/50 transition-transform duration-150 hover:-translate-y-0.5 ${
                    product.soldOut ? 'opacity-95' : ''
                  }`}
                >
                  <div className="relative w-full aspect-[3/4] bg-surface-container overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onInspectProduct(product, selectedSize)}
                      className="w-full h-full block text-left focus-visible:outline-2 focus-visible:outline-primary"
                      aria-label={`Lihat detail ${product.name}`}
                    >
                      <ResilientImage
                        src={product.image}
                        alt={product.imageAlt}
                        className={`w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03] ${
                          product.soldOut ? 'grayscale opacity-65' : ''
                        }`}
                        fallbackLabel={product.name}
                      />
                    </button>

                    {product.shortTag && (
                      <span
                        className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded font-display text-[10px] uppercase font-bold tracking-wider pointer-events-none ${
                          product.tagVariant === 'volt'
                            ? 'bg-volt-accent text-primary'
                            : product.tagVariant === 'secondary'
                              ? 'bg-secondary text-on-primary'
                              : product.tagVariant === 'danger'
                                ? 'bg-crimson-danger text-surface-white'
                                : 'bg-primary text-on-primary'
                        }`}
                      >
                        {product.shortTag}
                      </span>
                    )}

                    {!product.soldOut ? (
                      <button
                        type="button"
                        onClick={() => onToggleWishlist(product.id)}
                        aria-label={isFav ? `Hapus ${product.name} dari favorit` : `Simpan ${product.name} ke favorit`}
                        aria-pressed={isFav}
                        className="absolute top-2 right-2 w-9 h-9 rounded-full bg-surface-white/90 backdrop-blur-sm flex items-center justify-center text-on-surface shadow-sm hover:bg-surface-white active:scale-90 transition-all"
                      >
                        <Heart
                          className={`w-4 h-4 ${isFav ? 'fill-crimson-danger text-crimson-danger' : 'text-on-surface'}`}
                        />
                      </button>
                    ) : (
                      <div className="absolute inset-0 bg-primary/25 flex items-center justify-center p-3 pointer-events-none">
                        <span className="px-3 py-1 rounded bg-primary/85 text-surface-white font-display text-[10px] font-bold uppercase tracking-widest">
                          Restock Segera
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-3 sm:p-4 flex flex-col flex-1 justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-text-muted">
                        <span className="uppercase">{product.category}</span>
                        {product.rating !== null ? (
                          <span className="flex items-center gap-1 text-on-surface tabular-nums">
                            <Star className="w-3 h-3 fill-volt-accent text-primary" />
                            {product.rating.toFixed(1)}
                          </span>
                        ) : (
                          <span>Stok Habis</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspectProduct(product, selectedSize)}
                        className="text-left w-full mt-1"
                      >
                        <h2
                          className={`font-display text-sm leading-snug font-semibold line-clamp-2 hover:underline ${
                            product.soldOut ? 'text-text-muted' : 'text-on-surface'
                          }`}
                        >
                          {product.name}
                        </h2>
                      </button>
                    </div>

                    <div className="pt-2 border-t border-border-subtle/50 flex items-center justify-between gap-2">
                      <div className="flex flex-col">
                        <span
                          className={`font-mono text-sm font-bold tabular-nums ${
                            product.soldOut ? 'text-text-muted line-through' : 'text-on-surface'
                          }`}
                        >
                          {formatIDR(product.price)}
                        </span>
                        <span
                          className={`font-mono text-[10px] ${
                            product.soldOut ? 'text-crimson-danger font-semibold' : 'text-text-muted'
                          }`}
                        >
                          {product.soldOut ? 'Sold Out' : `${product.soldCount} terjual`}
                        </span>
                      </div>

                      {!product.soldOut ? (
                        <button
                          type="button"
                          onClick={() => onQuickAdd(product, selectedSize)}
                          aria-label={`Tambah ${product.name} size ${selectedSize} ke keranjang`}
                          className="h-9 px-2.5 rounded-lg bg-surface-container hover:bg-primary hover:text-on-primary text-on-surface font-display text-[11px] font-bold flex items-center gap-1 transition-colors active:scale-95 shrink-0 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{selectedSize}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleRestockAlert(product.id)}
                          className={`h-9 px-2.5 rounded-lg font-display text-[11px] font-bold flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap ${
                            hasRestockAlert
                              ? 'bg-volt-accent text-primary'
                              : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                          }`}
                        >
                          {hasRestockAlert ? (
                            <>
                              <BellRing className="w-3.5 h-3.5" />
                              <span>Terdaftar</span>
                            </>
                          ) : (
                            <>
                              <Bell className="w-3.5 h-3.5" />
                              <span>Ingatkan</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
