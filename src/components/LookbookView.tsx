import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { HERO_LOOKBOOK_IMAGE } from '../data/catalog';
import { CatalogCategory, GarmentSize, Product } from '../types';
import { ProductCard } from './ProductCard';
import { ResilientImage } from './ResilientImage';
import { SizeSpotlight } from './SizeSpotlight';

interface LookbookViewProps {
  products: Product[];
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

export function LookbookView({
  products,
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
  const [activeFilter, setActiveFilter] = useState<CatalogCategory>('Semua');

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);
  const restockSet = useMemo(() => new Set(restockAlertIds), [restockAlertIds]);
  const filteredProducts = useMemo(
    () => products.filter((p) => p.filterTags.includes(activeFilter)),
    [products, activeFilter]
  );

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
                SIMPLE LIFE · AI STYLE ORCHESTRA
              </span>
              <p className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-surface-white leading-[0.95] text-balance">
                HIDUP SIMPEL. GAYA SELARAS.
              </p>
              <p className="text-sm text-surface-container-highest/90 line-clamp-3 max-w-md">
                Unggah foto &amp; data singkat: AI menyelaraskan rambut, skincare, topi, baju, celana, hingga aksesoris—dengan produk hasil riset &amp; sentimen positif.
              </p>
              <div className="flex items-center gap-2.5 pt-2">
                <Link
                  to="/orkestra-gaya"
                  tabIndex={-1}
                  className="flex-1 h-12 px-4 bg-volt-accent text-primary rounded-xl font-display text-sm font-bold flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-transform whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Orkestra Gaya AI</span>
                </Link>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => scrollToSection('katalog-section')}
                  className="h-12 px-4 bg-surface-white/15 backdrop-blur-md text-surface-white rounded-xl font-display text-sm font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-transform whitespace-nowrap shrink-0"
                >
                  <span>Kurasi</span>
                  <ArrowDown className="w-4 h-4 text-volt-accent" />
                </button>
              </div>
            </div>
          </div>

          {/* Primary Semantic Hero Copy Panel (single H1 in DOM) */}
          <div className="sr-only lg:not-sr-only lg:flex lg:col-span-5 flex-col justify-between p-12 bg-primary text-on-primary order-1">
            <div className="flex flex-col gap-5 my-auto py-8">
              <span className="self-start px-3 py-1 rounded-full bg-volt-accent text-primary font-mono text-[11px] font-bold uppercase tracking-wider">
                SIMPLE LIFE · AI STYLE ORCHESTRA
              </span>
              <h1 className="font-display text-5xl xl:text-6xl font-bold uppercase tracking-tight text-surface-white leading-[0.95] text-balance">
                <span className="sr-only">OerbanStore Simple Life &amp; AI Style Orchestra Indonesia — </span>
                HIDUP SIMPEL. GAYA SELARAS.
              </h1>
              <p className="text-base text-surface-container-highest/85 leading-relaxed max-w-md">
                Unggah 1 foto &amp; sedikit data: AI mengorkestrasi potongan rambut, skincare, topi, baju, celana, hingga aksesoris kekinian—dipadukan dengan kurasi produk hasil saringan riset &amp; sentimen positif.
              </p>
              <div className="flex items-center gap-3 pt-2">
                <Link
                  to="/orkestra-gaya"
                  className="h-12 px-6 bg-volt-accent text-primary rounded-xl font-display text-sm font-bold flex items-center justify-center gap-2 shadow-lg hover:brightness-95 transition-all active:scale-95 whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Orkestra Gaya AI</span>
                </Link>
                <button
                  type="button"
                  onClick={() => scrollToSection('katalog-section')}
                  className="h-12 px-5 bg-surface-white/10 text-surface-white rounded-xl font-display text-sm font-semibold flex items-center justify-center gap-2 hover:bg-surface-white/20 transition-colors active:scale-95 whitespace-nowrap"
                >
                  <span>Lihat Kurasi</span>
                  <ArrowDown className="w-4 h-4 text-volt-accent" />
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
            Dirancang untuk hidup simpel — <span className="italic font-normal">banyak kategori, hanya yang teruji yang lolos.</span>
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
            <Link
              to="/koleksi"
              className="font-display text-xs font-bold uppercase tracking-wider text-primary inline-flex items-center gap-1 min-h-8 hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0"
            >
              <span>Semua ({products.length})</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Interactive Filter Controls */}
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            role="group"
            aria-label="Filter Kategori Produk"
          >
            {FILTER_OPTIONS.map((category) => {
              const isSelected = activeFilter === category;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={isSelected}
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

          {/* Product Grid or Research Curation Notice */}
          {filteredProducts.length === 0 ? (
            <div className="p-8 sm:p-10 rounded-2xl bg-surface-white border border-border-subtle/70 text-center flex flex-col items-center gap-3">
              <span className="px-3 py-1 rounded-full bg-surface-container font-mono text-[10px] font-bold uppercase tracking-wider text-secondary">
                SARINGAN RISET &amp; SENTIMEN AKTIF
              </span>
              <h3 className="font-display text-lg font-bold text-on-surface">
                Kandidat {activeFilter} Sedang Diuji Ketat
              </h3>
              <p className="text-xs sm:text-sm text-on-surface-variant max-w-lg leading-relaxed">
                OerbanStore mencakup banyak kategori, namun hanya meloloskan sangat sedikit produk yang terbukti unggul secara riset fungsional dan sentimen positif pengguna. Gunakan Orkestra Gaya AI untuk panduan personal {activeFilter.toLowerCase()} Anda sekarang.
              </p>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                <Link
                  to="/orkestra-gaya"
                  className="h-10 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-volt-accent" />
                  <span>Coba Orkestra Gaya AI</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setActiveFilter('Semua')}
                  className="h-10 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-display text-xs font-bold uppercase tracking-wider"
                >
                  Lihat Produk Lolos Kurasi
                </button>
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
                  onInspect={onInspectProduct}
                  onToggleWishlist={onToggleWishlist}
                  onQuickAdd={onQuickAdd}
                  onToggleRestockAlert={onToggleRestockAlert}
                  showBatchLabel
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* N° 03 — VISUAL SIZE GUIDE SPOTLIGHT */}
      <SizeSpotlight
        selectedSize={selectedSize}
        onSelectSize={onSelectSize}
        onInspectGarmentWithSize={(size) =>
          onInspectProduct(products[0], size)
        }
      />

      {/* TIGA LANDASAN SIMPLE LIFE & ORKESTRA AI */}
      <section className="w-full px-4 sm:px-6 lg:px-10 py-10 lg:py-14 bg-surface-container-high">
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-on-surface text-balance">
            Tiga landasan OerbanStore <span className="italic font-normal">untuk hidup lebih simpel &amp; terarah.</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 sm:p-6 rounded-xl bg-surface-white shadow-sm flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-on-surface">
                  Orkestra Gaya AI Utuh
                </h3>
                <Sparkles className="w-5 h-5 text-on-surface shrink-0" strokeWidth={1.7} />
              </div>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Cukup unggah foto &amp; data singkat: AI menyelaraskan potongan rambut, skincare, topi, baju, celana, hingga aksesoris kekinian dalam satu harmoni.
              </p>
            </div>

            <div className="p-5 sm:p-6 rounded-xl bg-surface-white shadow-sm flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-on-surface">
                  Saringan Riset &amp; Sentimen
                </h3>
                <ShieldCheck className="w-5 h-5 text-on-surface shrink-0" strokeWidth={1.7} />
              </div>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Banyak kategori gaya hidup, namun hanya sedikit produk terbaik dengan riset fungsional &amp; sentimen positif pengguna nyata yang lolos dijual di sini.
              </p>
            </div>

            <div className="p-5 sm:p-6 rounded-xl bg-surface-white shadow-sm flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-on-surface">
                  Ukuran 1:1 &amp; Tukar Gratis
                </h3>
                <Truck className="w-5 h-5 text-on-surface shrink-0" strokeWidth={1.7} />
              </div>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Dimensi setiap item diukur presisi 1:1, dikirim cepat ke seluruh Indonesia, dan dilindungi garansi tukar size gratis 7 hari.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* BANNER AJAKAN ORKESTRA AI */}
      <section className="w-full px-4 sm:px-6 lg:px-10 py-12 lg:py-16 bg-primary text-on-primary">
        <div className="max-w-6xl mx-auto flex flex-col gap-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-8 flex flex-col gap-3">
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold text-surface-white leading-tight text-balance">
                Biarkan AI merangkai harmoni penampilan Anda dari rambut hingga aksesoris.
              </h2>
              <p className="text-sm sm:text-base text-surface-container-highest/80 max-w-2xl">
                Satu foto dan beberapa detik untuk menemukan gaya Simple Life yang paling pas bagi keseharian Anda.
              </p>
            </div>
            <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-3">
              <Link
                to="/orkestra-gaya"
                className="w-full sm:w-auto px-6 h-12 rounded-xl bg-volt-accent text-primary font-display text-sm font-bold flex items-center justify-center gap-2 hover:brightness-95 active:scale-95 transition-all whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>Mulai Orkestra AI</span>
              </Link>
              <button
                type="button"
                onClick={() => scrollToSection('katalog-section')}
                className="w-full sm:w-auto px-5 h-12 rounded-xl bg-white/10 text-surface-white hover:bg-white/20 font-display text-sm font-semibold flex items-center justify-center gap-2 active:scale-95 transition-all whitespace-nowrap"
              >
                <span>Belanja Kurasi</span>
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
                <Link
                  to="/orkestra-gaya"
                  className="text-sm text-on-surface-variant hover:text-primary transition-colors text-left"
                >
                  Orkestra Gaya AI (Foto)
                </Link>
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
