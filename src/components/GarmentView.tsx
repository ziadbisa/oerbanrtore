import { Suspense, lazy, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  Heart,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatIDR } from '../data/catalog';
import { GarmentSize, Product } from '../types';
import {
  getProductSizingMode,
  getShoeEuSize,
  resolveVariantSizeForProduct,
} from '../utils/productVariants';
import { ResilientImage } from './ResilientImage';

const StyleMixMatchModal = lazy(() =>
  import('./StyleMixMatchModal').then((m) => ({ default: m.StyleMixMatchModal }))
);

interface GarmentViewProps {
  products: Product[];
  product: Product;
  selectedSize: GarmentSize;
  onSelectProduct: (product: Product) => void;
  onSelectSize: (size: GarmentSize) => void;
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  restockAlertIds: string[];
  onToggleRestockAlert: (productId: string) => void;
  onAddToCart: (product: Product, size: GarmentSize, quantity: number, selectedColor?: string) => void;
  onBuyNow: (product: Product, size: GarmentSize, quantity: number, selectedColor?: string) => void;
  onBackToLookbook: () => void;
}

const SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL'];

export function GarmentView({
  products,
  product,
  selectedSize,
  onSelectProduct,
  onSelectSize,
  wishlistIds,
  onToggleWishlist,
  restockAlertIds,
  onToggleRestockAlert,
  onAddToCart,
  onBuyNow,
  onBackToLookbook,
}: GarmentViewProps) {
  const colorChoices =
    product.colorOptions && product.colorOptions.length > 0
      ? product.colorOptions
      : [product.colorway];
  const [selectedColor, setSelectedColor] = useState<string>(colorChoices[0]);
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [styleMixOpen, setStyleMixOpen] = useState(false);

  const filteredProducts = products.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.colorway.toLowerCase().includes(q) ||
      item.fitSilhouette.toLowerCase().includes(q)
    );
  });

  const isFav = wishlistIds.includes(product.id);
  const hasRestockAlert = restockAlertIds.includes(product.id);
  const sizingMode = getProductSizingMode(product);
  const isOneSize = sizingMode === 'one_size';
  const isShoes = sizingMode === 'shoes';
  const effectiveSize = resolveVariantSizeForProduct(product, selectedSize);
  const activeSpecs = product.measurements[effectiveSize];
  const isBottoms = product.filterTags.includes('Bottoms') || product.filterTags.includes('Celana');
  const { storeSettings } = useStore();
  const maxQtyPerItem = Math.min(10, Math.max(1, storeSettings.products.maxQtyPerItem || 10));
  const selectedSizeStock = product.stockBySize
    ? product.stockBySize[effectiveSize]
    : product.soldOut
      ? 0
      : maxQtyPerItem;
  const maxQty = Math.max(1, Math.min(maxQtyPerItem, selectedSizeStock));

  useEffect(() => {
    const nextColors =
      product.colorOptions && product.colorOptions.length > 0
        ? product.colorOptions
        : [product.colorway];
    setSelectedColor(nextColors[0]);
    setQuantity(1);
    setJustAdded(false);
  }, [product.id, product.colorway, product.colorOptions]);

  useEffect(() => {
    setQuantity((q) => Math.min(q, maxQty));
  }, [maxQty]);

  const handleAdd = () => {
    onAddToCart(product, effectiveSize, quantity, selectedColor);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* Top Breadcrumb + Inline Search + Garment Switcher */}
        <div className="flex flex-col gap-3 border-b border-border-subtle pb-4">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBackToLookbook}
              aria-label="Kembali"
              className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0 active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {/* Search bar inside Koleksi */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari item di koleksi..."
                aria-label="Cari item di koleksi"
                className="w-full h-10 pl-9 pr-8 rounded-xl bg-surface-white border border-border-subtle/80 text-xs text-on-surface placeholder:text-text-muted focus:outline-2 focus:outline-primary"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-text-muted hover:text-on-surface"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {filteredProducts.length === 0 ? (
              <span className="text-xs text-text-muted py-1.5">
                Tidak ada item yang cocok dengan &ldquo;{searchQuery}&rdquo;.
              </span>
            ) : (
              filteredProducts.map((item) => {
                const active = item.id === product.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectProduct(item);
                      setQuantity(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-white text-on-surface-variant hover:text-primary border border-border-subtle/70'
                    }`}
                  >
                    {item.name.split(' - ')[0]}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Main 2-Column Contiguous PDP Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Sticky Garment Gallery */}
          <div className="lg:col-span-6 lg:sticky lg:top-24">
            <div className="relative w-full aspect-[3/4] rounded-2xl overflow-hidden bg-surface-container shadow-sm border border-border-subtle/50">
              <ResilientImage
                src={product.image}
                alt={product.imageAlt}
                width={900}
                height={1200}
                loading="eager"
                fetchPriority="high"
                className={`w-full h-full object-cover object-center ${
                  product.soldOut ? 'grayscale opacity-70' : ''
                }`}
                fallbackLabel={product.name}
              />
              {product.shortTag && (
                <span
                  className={`absolute top-4 left-4 px-2.5 py-1 rounded font-display text-xs font-bold uppercase tracking-wider ${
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
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label={isFav ? 'Hapus dari favorit' : 'Simpan ke favorit'}
                className="absolute top-4 right-4 w-11 h-11 rounded-full bg-surface-white/90 backdrop-blur-sm flex items-center justify-center shadow-sm hover:bg-surface-white transition-colors"
              >
                <Heart
                  className={`w-5 h-5 ${isFav ? 'fill-crimson-danger text-crimson-danger' : 'text-on-surface'}`}
                />
              </button>
            </div>
          </div>

          {/* Right: Contiguous Purchase Module + 1:1 Size Precision Table */}
          <div className="lg:col-span-6 flex flex-col gap-6 bg-surface-white p-5 sm:p-7 rounded-2xl shadow-sm border border-border-subtle/50">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 font-mono text-xs text-text-muted">
                <span className="uppercase">{product.category}</span>
                <span aria-hidden="true">·</span>
                <span>{product.fitSilhouette}</span>
                <span aria-hidden="true">·</span>
                {product.rating !== null ? (
                  <span className="inline-flex items-center gap-1 text-on-surface tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-volt-accent text-primary" />
                    {product.rating.toFixed(1)} ({product.soldCount} terjual)
                  </span>
                ) : (
                  <span className="text-crimson-danger font-semibold">Stok Habis</span>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight text-balance">
                {product.name}
              </h1>

              <div className="flex items-baseline gap-3 mt-1">
                <span
                  className={`font-mono text-2xl font-bold tabular-nums ${
                    product.soldOut ? 'text-text-muted line-through' : 'text-primary'
                  }`}
                >
                  {formatIDR(product.price)}
                </span>
                <span className="font-mono text-xs text-on-surface-variant">
                  {product.colorway}
                </span>
              </div>
            </div>

            <p className="text-sm text-on-surface-variant leading-relaxed">
              {product.description}
            </p>

            {/* Fabric & Silhouette Meta Strip */}
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-surface-container-low text-xs">
              <div>
                <span className="block font-mono text-[10px] uppercase text-text-muted">
                  {isOneSize ? 'Kandungan / Material' : 'Material'}
                </span>
                <span className="font-semibold text-on-surface mt-0.5 block">
                  {product.fabricSpec}
                </span>
              </div>
              <div>
                <span className="block font-mono text-[10px] uppercase text-text-muted">
                  {isOneSize ? 'Spesifikasi / Volume' : 'Potongan'}
                </span>
                <span className="font-semibold text-on-surface mt-0.5 block">
                  {product.fitSilhouette}
                </span>
              </div>
            </div>

            {/* Color Variant Selector */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-on-surface">
                  Pilih Varian Warna
                </span>
                <span className="font-mono text-xs text-on-surface-variant">{selectedColor}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {colorChoices.map((color) => {
                  const active = selectedColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setSelectedColor(color)}
                      aria-pressed={active}
                      className={`h-9 px-3.5 rounded-xl font-display text-xs font-semibold transition-all ${
                        active
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                      }`}
                    >
                      {color}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Size / Variant Selector */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-on-surface">
                  {isOneSize ? 'Varian & Ketersediaan' : isShoes ? 'Pilih Ukuran Sepatu' : 'Pilih Ukuran'}
                </span>
                <button
                  type="button"
                  onClick={() => setStyleMixOpen(true)}
                  title="AI Look Stylist"
                  aria-label="AI Look Stylist — Cocokkan produk ini menjadi satu penampilan lengkap"
                  className="h-8 px-3 rounded-full bg-volt-accent text-primary font-display text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs hover:brightness-95 active:scale-95 transition-all cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>AI Look Stylist</span>
                </button>
              </div>

              {isOneSize ? (
                <div className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle/70 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-display text-sm font-bold text-on-surface block">
                      One Size · {product.fitSilhouette}
                    </span>
                    <span className="text-xs text-on-surface-variant">
                      {product.colorway}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-xs font-bold shrink-0 px-2.5 py-1 rounded-lg ${
                      selectedSizeStock > 0
                        ? 'bg-emerald-primary/10 text-emerald-primary'
                        : 'bg-crimson-danger/10 text-crimson-danger'
                    }`}
                  >
                    {selectedSizeStock > 0 ? `Stok: ${selectedSizeStock} pcs` : 'Habis'}
                  </span>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-4 gap-2.5">
                    {SIZES.map((size) => {
                      const active = selectedSize === size;
                      const szStock = product.stockBySize ? product.stockBySize[size] : undefined;
                      const szOut = szStock === 0;
                      const sizeLabel = isShoes ? `EU ${getShoeEuSize(product, size)}` : size;
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => onSelectSize(size)}
                          aria-pressed={active}
                          className={`h-12 rounded-xl font-display text-sm font-bold flex flex-col items-center justify-center transition-all ${
                            active
                              ? 'bg-primary text-on-primary shadow-md'
                              : szOut
                                ? 'bg-surface-container/60 text-text-muted line-through'
                                : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                          }`}
                        >
                          <span>{sizeLabel}</span>
                          {szStock !== undefined && (
                            <span
                              className={`font-mono text-[9px] font-normal leading-none mt-0.5 ${
                                active ? 'text-volt-accent' : 'text-text-muted'
                              }`}
                            >
                              {szStock === 0 ? 'Habis' : `${szStock} pcs`}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Live 1:1 Size Dimensions for Selected Apparel / Shoes Size */}
                  <div className="grid grid-cols-4 gap-2 p-3 rounded-xl bg-surface-container text-center">
                    <div>
                      <span className="block font-mono text-[10px] text-text-muted uppercase">
                        {isShoes ? 'Lebar Sol' : isBottoms ? 'Pinggang' : 'Lebar'}
                      </span>
                      <span className="font-mono text-sm font-bold text-on-surface tabular-nums">
                        {activeSpecs.chest} cm
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[10px] text-text-muted uppercase">
                        {isShoes ? 'Insole' : 'Panjang'}
                      </span>
                      <span className="font-mono text-sm font-bold text-on-surface tabular-nums">
                        {activeSpecs.length} cm
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[10px] text-text-muted uppercase">
                        {isShoes ? 'Outsole' : isBottoms ? 'Paha' : 'Bahu'}
                      </span>
                      <span className="font-mono text-sm font-bold text-on-surface tabular-nums">
                        {activeSpecs.shoulder} cm
                      </span>
                    </div>
                    <div>
                      <span className="block font-mono text-[10px] text-text-muted uppercase">
                        {isShoes ? 'Setara EU' : isBottoms ? 'Open Leg' : 'Lengan'}
                      </span>
                      <span className="font-mono text-sm font-bold text-on-surface tabular-nums">
                        {isShoes ? getShoeEuSize(product, effectiveSize) : `${activeSpecs.sleeve} cm`}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Quantity & Purchase Controls */}
            {!product.soldOut && selectedSizeStock > 0 ? (
              <div className="flex flex-col gap-3 pt-2 border-t border-border-subtle">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs uppercase text-text-muted">
                    Jumlah{' '}
                    {product.stockBySize
                      ? isOneSize
                        ? `(Stok: ${selectedSizeStock})`
                        : `(Stok ${isShoes ? `EU ${getShoeEuSize(product, effectiveSize)}` : effectiveSize}: ${selectedSizeStock})`
                      : ''}
                  </span>
                  <div className="flex items-center gap-1 bg-surface-container rounded-lg p-1">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Kurangi jumlah"
                      className="w-9 h-9 rounded-md bg-surface-white flex items-center justify-center text-on-surface hover:bg-surface-container-low active:scale-95"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-10 text-center font-mono text-sm font-bold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                      disabled={quantity >= maxQty}
                      aria-label="Tambah jumlah"
                      className="w-9 h-9 rounded-md bg-surface-white flex items-center justify-center text-on-surface hover:bg-surface-container-low active:scale-95 disabled:opacity-40"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleAdd}
                    className={`h-12 px-5 rounded-xl font-display text-sm font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
                      justAdded
                        ? 'bg-secondary text-on-primary'
                        : 'bg-primary text-on-primary hover:bg-primary-container'
                    }`}
                  >
                    {justAdded ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Masuk Keranjang</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-4 h-4" />
                        <span>+ Keranjang</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onBuyNow(product, effectiveSize, quantity, selectedColor)}
                    className="h-12 px-5 rounded-xl bg-volt-accent text-primary font-display text-sm font-bold flex items-center justify-center gap-2 hover:brightness-95 transition-all active:scale-[0.98]"
                  >
                    <span>Beli Langsung</span>
                  </button>
                </div>
              </div>
            ) : product.soldOut ? (
              <div className="pt-2 border-t border-border-subtle flex flex-col gap-3">
                <p className="text-xs text-crimson-danger font-medium">
                  Stok sedang habis. Aktifkan pengingat agar langsung dapat info saat tersedia lagi.
                </p>
                <button
                  type="button"
                  onClick={() => onToggleRestockAlert(product.id)}
                  className={`h-12 px-5 rounded-xl font-display text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                    hasRestockAlert
                      ? 'bg-volt-accent text-primary'
                      : 'bg-primary text-on-primary hover:bg-primary-container'
                  }`}
                >
                  {hasRestockAlert ? (
                    <>
                      <BellRing className="w-4 h-4" />
                      <span>Pengingat Restock Aktif</span>
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4" />
                      <span>Ingatkan Saya Saat Restock</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="pt-2 border-t border-border-subtle flex flex-col gap-2">
                <p className="text-xs text-crimson-danger font-medium">
                  Stok untuk ukuran {selectedSize} sedang habis. Pilih ukuran lain yang masih tersedia.
                </p>
              </div>
            )}

            {/* Trust Guarantees */}
            <div className="flex flex-col gap-2 pt-2 text-xs text-on-surface-variant">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-secondary shrink-0" />
                <span>
                  {isOneSize
                    ? 'Garansi produk 100% original & pengemasan aman.'
                    : 'Gratis tukar ukuran dalam 7 hari.'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-on-surface shrink-0" />
                <span>Kirim hari yang sama untuk order sebelum 15:00 WIB.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Suspense fallback={null}>
        {styleMixOpen && (
          <StyleMixMatchModal
            isOpen={styleMixOpen}
            onClose={() => setStyleMixOpen(false)}
            product={product}
            products={products}
            selectedSize={selectedSize}
          />
        )}
      </Suspense>
    </section>
  );
}
