import { memo } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellRing, Heart, Plus, Star } from 'lucide-react';
import { formatIDR } from '../utils/formatters';
import {
  getQuickAddButtonLabel,
  isOneSizeProduct,
  resolveVariantSizeForProduct,
} from '../utils/productVariants';
import { GarmentSize, Product } from '../types';
import { ResilientImage } from './ResilientImage';

interface ProductCardProps {
  product: Product;
  selectedSize: GarmentSize;
  isFavorite: boolean;
  hasRestockAlert: boolean;
  onInspect?: (product: Product, preferredSize: GarmentSize) => void;
  onToggleWishlist: (productId: string) => void;
  onQuickAdd: (product: Product, size: GarmentSize) => void;
  onToggleRestockAlert: (productId: string) => void;
  showBatchLabel?: boolean;
}

const PRODUCT_TYPE_TAGS = new Set([
  'Baju',
  'Celana',
  'Sepatu',
  'Aksesori',
  'Skincare',
  'Parfum',
  'Tools',
  'Outerwear',
  'Tees',
  'Bottoms',
]);

function getNeutralProductLabel(product: Product): string {
  const matched = product.filterTags.find((tag) => PRODUCT_TYPE_TAGS.has(tag));
  return (matched || 'ESSENTIAL').toUpperCase();
}

export const ProductCard = memo(function ProductCard({
  product,
  selectedSize,
  isFavorite,
  hasRestockAlert,
  onInspect,
  onToggleWishlist,
  onQuickAdd,
  onToggleRestockAlert,
  showBatchLabel = false,
}: ProductCardProps) {
  const isOneSize = isOneSizeProduct(product);
  const effectiveSize = resolveVariantSizeForProduct(product, selectedSize);
  const quickAddLabel = getQuickAddButtonLabel(product, effectiveSize);
  const productHref = isOneSize ? `/produk/${product.slug}` : `/produk/${product.slug}?size=${effectiveSize}`;

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      onInspect &&
      e.button === 0 &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey
    ) {
      e.preventDefault();
      onInspect(product, effectiveSize);
    }
  };

  return (
    <article
      className={`cv-auto group flex flex-col bg-surface-white rounded-xl overflow-hidden shadow-sm border border-border-subtle/50 transition-transform duration-150 hover:-translate-y-0.5 ${
        product.soldOut ? 'opacity-95' : ''
      }`}
    >
      {/* Product Media Container */}
      <div className="relative w-full aspect-[3/4] bg-surface-container overflow-hidden">
        <Link
          to={productHref}
          onClick={handleLinkClick}
          className="w-full h-full block text-left focus-visible:outline-2 focus-visible:outline-primary"
          aria-label={`Lihat detail ${product.name}`}
        >
          <ResilientImage
            src={product.image}
            alt={product.imageAlt}
            width={600}
            height={800}
            loading="lazy"
            className={`w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03] ${
              product.soldOut ? 'grayscale opacity-65' : ''
            }`}
            fallbackLabel={product.name}
          />
        </Link>

        {/* Single Restrained Corner Tag */}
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

        {/* Favorite Button or Sold-Out Overlay */}
        {!product.soldOut ? (
          <button
            type="button"
            onClick={() => onToggleWishlist(product.id)}
            aria-label={
              isFavorite ? `Hapus ${product.name} dari favorit` : `Simpan ${product.name} ke favorit`
            }
            aria-pressed={isFavorite}
            className="absolute top-2 right-2 w-9 h-9 rounded-full bg-surface-white/90 backdrop-blur-sm flex items-center justify-center text-on-surface shadow-sm hover:bg-surface-white active:scale-90 transition-all"
          >
            <Heart
              aria-hidden="true"
              className={`w-4 h-4 ${
                isFavorite ? 'fill-crimson-danger text-crimson-danger' : 'text-on-surface'
              }`}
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

      {/* Card Body */}
      <div className="p-3 sm:p-4 flex flex-col flex-1 justify-between gap-2">
        <div>
          <div className="flex items-center justify-between text-[11px] font-mono text-text-muted">
            <span className="uppercase">{getNeutralProductLabel(product)}</span>
            {product.rating !== null ? (
              <span className="flex items-center gap-1 text-on-surface tabular-nums">
                <Star className="w-3 h-3 fill-volt-accent text-primary" aria-hidden="true" />
                {product.rating.toFixed(1)}
              </span>
            ) : (
              <span>{showBatchLabel && product.batchLabel ? product.batchLabel : 'Stok Habis'}</span>
            )}
          </div>

          <Link
            to={productHref}
            onClick={handleLinkClick}
            className="text-left w-full mt-1 block"
          >
            <h3
              className={`font-display text-sm leading-snug font-semibold line-clamp-2 hover:underline ${
                product.soldOut ? 'text-text-muted' : 'text-on-surface'
              }`}
            >
              {product.name}
            </h3>
          </Link>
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
              onClick={() => onQuickAdd(product, effectiveSize)}
              aria-label={
                isOneSize
                  ? `Tambah ${product.name} ke keranjang`
                  : `Tambah ${product.name} ${quickAddLabel} ke keranjang`
              }
              className="h-9 px-2.5 rounded-lg bg-surface-container hover:bg-primary hover:text-on-primary text-on-surface font-display text-[11px] font-bold flex items-center gap-1 transition-colors active:scale-95 shrink-0 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{quickAddLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onToggleRestockAlert(product.id)}
              aria-pressed={hasRestockAlert}
              aria-label={
                hasRestockAlert
                  ? `Batalkan pengingat stok ${product.name}`
                  : `Ingatkan saat ${product.name} tersedia kembali`
              }
              className={`h-9 px-2.5 rounded-lg font-display text-[11px] font-bold flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap ${
                hasRestockAlert
                  ? 'bg-volt-accent text-primary'
                  : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
              }`}
            >
              {hasRestockAlert ? (
                <>
                  <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Terdaftar</span>
                </>
              ) : (
                <>
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ingatkan</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
});
