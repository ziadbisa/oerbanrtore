import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Bell,
  BellRing,
  CheckCircle2,
  Heart,
  Plus,
  Ruler,
  Shirt,
  ShoppingBag,
  Star,
  Truck,
} from 'lucide-react';
import { CATALOG_PRODUCTS, HERO_LOOKBOOK_IMAGE, formatIDR } from '../data/catalog';
import { CatalogCategory, GarmentSize, Product, UtilityModalType } from '../types';
import { ResilientImage } from './ResilientImage';
import { SizeSpotlight } from './SizeSpotlight';

interface LookbookViewProps {
  selectedSize: GarmentSize;
  onSelectSize: (size: GarmentSize) => void;
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  restockAlertIds: string[];
  onToggleRestockAlert: (productId: string) => void;
  onInspectProduct: (product: Product, preferredSize?: GarmentSize) => void;
  onQuickAdd: (product: Product, size: GarmentSize) => void;
  onOpenModal: (modal: UtilityModalType) => void;
  onNotify: (message: string) => void;
}

const FILTER_OPTIONS: CatalogCategory[] = ['Semua', 'Pria', 'Wanita', 'Outerwear', 'Tees', 'Bottoms'];

export function LookbookView({
  selectedSize,
  onSelectSize,
  wishlistIds,
  onToggleWishlist,
  restockAlertIds,
  onToggleRestockAlert,
  onInspectProduct,
  onQuickAdd,
  onOpenModal,
  onNotify,
}: LookbookViewProps) {
  const [activeFilter, setActiveFilter] = useState<CatalogCategory>('Semua');

  const filteredProducts = CATALOG_PRODUCTS.filter((p) => p.filterTags.includes(activeFilter));

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="flex flex-col w-full">
      {/* HERO LOOKBOOK SECTION */}
      <section className="relative w-full bg-primary text-on-primary overflow-hidden">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Desktop Left Editorial Column / Mobile Overlay Content */}
          <div className="relative w-full lg:col-span-7 aspect-[4/5] sm:aspect-[16/10] lg:aspect-auto lg:min-h-[560px] flex flex-col justify-end p-4 sm:p-8 lg:p-12 order-1 lg:order-2 overflow-hidden">
            <ResilientImage
              src={HERO_LOOKBOOK_IMAGE}
              alt="Model streetwear mengenakan kaos boxy charcoal dan celana kargo OerbanStore"
              className="absolute inset-0 w-full h-full object-cover object-center"
              fallbackLabel="OerbanStore"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/55 to-transparent lg:bg-gradient-to-r lg:from-primary/70 lg:via-transparent lg:to-transparent" />

            {/* Mobile-only Hero Copy inside image frame */}
            <div className="relative z-10 flex flex-col gap-3 lg:hidden">
              <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-surface-white leading-[0.95] text-balance">
                REBUT GAYA LO.
              </h1>
              <p className="text-sm text-surface-container-highest/90 line-clamp-2 max-w-md">
                Streetwear heavyweight dengan ukuran presisi dan cutting nyaman untuk aktivitas harian.
              </p>
              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => scrollToSection('katalog-section')}
                  className="flex-1 h-12 px-4 bg-surface-white text-primary rounded-xl font-display text-sm font-bold flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-transform whitespace-nowrap"
                >
                  <span>Belanja Sekarang</span>
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('size-spotlight')}
                  className="h-12 px-4 bg-surface-white/15 backdrop-blur-md text-surface-white rounded-xl font-display text-sm font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-transform whitespace-nowrap shrink-0"
                >
                  <Ruler className="w-4 h-4 text-volt-accent" />
                  <span>Cek Ukuran</span>
                </button>
              </div>
            </div>
          </div>

          {/* Desktop Editorial Copy Panel */}
          <div className="hidden lg:flex lg:col-span-5 flex-col justify-between p-12 bg-primary text-on-primary order-1">
            <div className="flex flex-col gap-5 my-auto py-8">
              <h1 className="font-display text-5xl xl:text-6xl font-bold uppercase tracking-tight text-surface-white leading-[0.95] text-balance">
                REBUT GAYA LO.
              </h1>
              <p className="text-base text-surface-container-highest/85 leading-relaxed max-w-md">
                Streetwear heavyweight dengan ukuran presisi dan cutting nyaman untuk aktivitas harian.
              </p>
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => scrollToSection('katalog-section')}
                  className="h-12 px-6 bg-surface-white text-primary rounded-xl font-display text-sm font-bold flex items-center justify-center gap-2 shadow-lg hover:bg-volt-accent transition-colors active:scale-95 whitespace-nowrap"
                >
                  <span>Belanja Sekarang</span>
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('size-spotlight')}
                  className="h-12 px-5 bg-surface-white/10 text-surface-white rounded-xl font-display text-sm font-semibold flex items-center justify-center gap-2 hover:bg-surface-white/20 transition-colors active:scale-95 whitespace-nowrap"
                >
                  <Ruler className="w-4 h-4 text-volt-accent" />
                  <span>Cek Ukuran</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* STATISTIK & KEPERCAYAAN */}
      <section className="w-full px-4 sm:px-6 lg:px-10 py-10 lg:py-12 bg-surface">
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-on-surface text-balance">
            Dipercaya oleh <span className="italic font-normal">ribuan pecinta streetwear.</span>
          </h2>

          {/* 4-Stat Micro Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="p-4 sm:p-5 rounded-xl bg-surface-white shadow-sm border border-border-subtle/40 flex flex-col justify-between">
              <span className="font-display text-3xl font-bold text-on-surface tabular-nums">
                15K+
              </span>
              <div className="mt-3">
                <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Pelanggan Aktif
                </span>
                <span className="block text-xs text-on-surface-variant mt-0.5">
                  Seluruh Indonesia
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-surface-white shadow-sm border border-border-subtle/40 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-display text-3xl font-bold text-on-surface tabular-nums">
                  99.2%
                </span>
                <CheckCircle2 className="w-5 h-5 text-secondary shrink-0" />
              </div>
              <div className="mt-3">
                <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Akurasi Ukuran
                </span>
                <span className="block text-xs text-on-surface-variant mt-0.5">
                  Sesuai panduan ukuran
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-surface-white shadow-sm border border-border-subtle/40 flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-on-surface">
                <span className="font-display text-3xl font-bold tabular-nums">4.9</span>
                <Star className="w-5 h-5 fill-volt-accent text-primary shrink-0" />
              </div>
              <div className="mt-3">
                <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Rating Pembeli
                </span>
                <span className="block text-xs text-on-surface-variant mt-0.5">
                  8.4k+ ulasan
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-surface-white shadow-sm border border-border-subtle/40 flex flex-col justify-between">
              <span className="font-display text-3xl font-bold text-secondary tabular-nums">
                100%
              </span>
              <div className="mt-3">
                <span className="block font-display text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Garansi Size
                </span>
                <span className="block text-xs text-on-surface-variant mt-0.5">
                  Tukar gratis 7 hari
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* KATALOG KURASI & FILTER INSTAN */}
      <section
        id="katalog-section"
        className="w-full px-4 sm:px-6 lg:px-10 py-10 lg:py-16 bg-surface-container-low"
      >
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-on-surface">
              Koleksi <span className="italic font-normal">terpilih.</span>
            </h2>
            <button
              type="button"
              onClick={() => setActiveFilter('Semua')}
              className="font-display text-xs font-bold uppercase tracking-wider text-primary inline-flex items-center gap-1 hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0"
            >
              <span>Semua ({CATALOG_PRODUCTS.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Interactive Filter Controls */}
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            role="tablist"
            aria-label="Filter Kategori Produk"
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

          {/* Product Grid: 2-Column Mobile, 3-Column Tablet/Desktop */}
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
                  {/* Product Media Container */}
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

                  {/* Card Body */}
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
                          <span>{product.batchLabel}</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspectProduct(product, selectedSize)}
                        className="text-left w-full mt-1"
                      >
                        <h3
                          className={`font-display text-sm leading-snug font-semibold line-clamp-2 hover:underline ${
                            product.soldOut ? 'text-text-muted' : 'text-on-surface'
                          }`}
                        >
                          {product.name}
                        </h3>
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
                          aria-label={`Tambah ${product.name} size ${selectedSize} ke tas`}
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
        </div>
      </section>

      {/* N° 03 — VISUAL SIZE GUIDE SPOTLIGHT */}
      <SizeSpotlight
        selectedSize={selectedSize}
        onSelectSize={onSelectSize}
        onInspectGarmentWithSize={(size) => onInspectProduct(CATALOG_PRODUCTS[0], size)}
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
                  Katun Heavy Combed
                </h3>
                <Shirt className="w-5 h-5 text-on-surface shrink-0" strokeWidth={1.7} />
              </div>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Bahan katun tebal yang jatuh rapi di badan, adem, dan tidak menerawang.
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

      {/* BANNER AJAKAN BELANJA */}
      <section className="w-full px-4 sm:px-6 lg:px-10 py-12 lg:py-16 bg-primary text-on-primary">
        <div className="max-w-6xl mx-auto flex flex-col gap-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-8 flex flex-col gap-3">
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold text-surface-white leading-tight text-balance">
                Tampil percaya diri dengan potongan yang pas di badan.
              </h2>
              <p className="text-sm sm:text-base text-surface-container-highest/80 max-w-2xl">
                Nyaman dipakai seharian untuk hangout, kampus, maupun aktivitas kreatif.
              </p>
            </div>
            <div className="lg:col-span-4 flex lg:justify-end">
              <button
                type="button"
                onClick={() => scrollToSection('katalog-section')}
                className="w-full lg:w-auto px-6 h-12 rounded-xl bg-volt-accent text-primary font-display text-sm font-bold flex items-center justify-center gap-2 hover:brightness-95 active:scale-95 transition-all whitespace-nowrap"
              >
                <span>Belanja Sekarang</span>
                <ShoppingBag className="w-4 h-4" />
              </button>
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

            <div className="lg:col-span-6 grid grid-cols-2 gap-6">
              <div className="flex flex-col gap-2 items-start">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-primary">
                  Bantuan
                </span>
                <button
                  type="button"
                  onClick={() => onOpenModal('size-guide')}
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  Panduan Ukuran
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModal('returns')}
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  Syarat Retur &amp; Size
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModal('track-order')}
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  Lacak Resi Pengiriman
                </button>
              </div>

              <div className="flex flex-col gap-2 items-start">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-primary">
                  Komunitas
                </span>
                <button
                  type="button"
                  onClick={() => onNotify('Instagram @oerbanstore — ikuti promo & koleksi terbaru.')}
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  Instagram @oerbanstore
                </button>
                <button
                  type="button"
                  onClick={() => onNotify('TikTok @oerbanstore — inspirasi styling harian.')}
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
