import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
  Truck,
} from 'lucide-react';
import { BuildingCrestLogo } from '../components/BuildingCrestLogo';
import { ResilientImage } from '../components/ResilientImage';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import {
  fetchPublishedLandingPageBySlug,
  saveLpAttribution,
  trackLpFunnelEvent,
} from '../services/growthApi';
import { GARMENT_SIZES, type GarmentSize } from '../types';
import { formatIDR } from '../utils/formatters';
import type { PromoLandingPage } from '../utils/growthMetrics';
import {
  formatVariantSizeLabel,
  getQuickAddButtonLabel,
  isOneSizeProduct,
  resolveVariantSizeForProduct,
} from '../utils/productVariants';
import { sanitizeSafeAssetUrl } from '../utils/security';

export function LandingPagePromoPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isConfigured } = useAuth();
  const { products, storeSettings, startBuyNow, setPromoCode, showToast } = useStore();

  const [lp, setLp] = useState<PromoLandingPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSize, setSelectedSize] = useState<GarmentSize>('L');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const trackedSlugRef = useRef<string | null>(null);

  const utmSource = searchParams.get('utm_source') || undefined;
  const utmMedium = searchParams.get('utm_medium') || undefined;
  const utmCampaign = searchParams.get('utm_campaign') || undefined;
  const utmContent = searchParams.get('utm_content') || undefined;

  useEffect(() => {
    if (!slug) {
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    fetchPublishedLandingPageBySlug(slug)
      .then((found) => {
        if (mounted) setLp(found);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [slug]);

  const product = useMemo(
    () => (lp ? products.find((p) => p.id === lp.primaryProductId) || null : null),
    [lp, products]
  );

  useEffect(() => {
    if (!product) return;
    setSelectedColor((curr) =>
      curr && (product.colorOptions || [product.colorway]).includes(curr) ? curr : product.colorway
    );
    const firstInStock = GARMENT_SIZES.find((sz) => (product.stockBySize?.[sz] ?? 1) > 0);
    if (firstInStock) {
      setSelectedSize(resolveVariantSizeForProduct(product, firstInStock));
    }
  }, [product]);

  // Capture attribution & fire privacy-safe page_view once per LP
  useEffect(() => {
    if (!lp || trackedSlugRef.current === lp.slug) return;
    trackedSlugRef.current = lp.slug;
    saveLpAttribution({
      landingPageSlug: lp.slug,
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
    });
    trackLpFunnelEvent({
      landingPageSlug: lp.slug,
      eventName: 'page_view',
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
    });
  }, [lp, utmCampaign, utmContent, utmMedium, utmSource]);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center px-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-primary" aria-hidden="true" />
          <span className="font-mono text-xs text-text-muted uppercase tracking-wider">
            Memuat Penawaran...
          </span>
        </div>
      </div>
    );
  }

  if (!lp || !product) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center px-6 text-center gap-4">
        <SeoHead title="Halaman Promo Tidak Ditemukan — OerbanStore" noindex />
        <BuildingCrestLogo className="w-8 h-10" />
        <h1 className="font-display text-2xl font-bold text-on-surface">
          Penawaran Promo Tidak Tersedia
        </h1>
        <p className="text-sm text-on-surface-variant max-w-md">
          Halaman promo yang Anda tuju mungkin sudah berakhir, masih berstatus draft, atau produknya
          sedang tidak aktif.
        </p>
        <Link
          to="/store"
          className="h-11 px-6 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
        >
          <Store className="w-4 h-4" aria-hidden="true" />
          <span>Jelajahi Katalog OerbanStore</span>
        </Link>
      </div>
    );
  }

  const isOneSize = isOneSizeProduct(product);
  const effectiveSize = resolveVariantSizeForProduct(product, selectedSize);
  const totalStock = product.stockBySize
    ? GARMENT_SIZES.reduce((sum, sz) => sum + (product.stockBySize?.[sz] ?? 0), 0)
    : 10;
  const activeStock = isOneSize
    ? totalStock
    : (product.stockBySize?.[effectiveSize] ?? 0);
  const maxQty = Math.min(
    storeSettings.products.maxQtyPerItem || 10,
    Math.max(1, activeStock)
  );
  const isOutOfStock = product.soldOut || activeStock <= 0;
  const heroImage = sanitizeSafeAssetUrl(lp.heroImageUrl) || product.image;
  const colorChoices =
    product.colorOptions && product.colorOptions.length > 0
      ? product.colorOptions
      : [product.colorway];
  const isGatewayActive = Boolean(storeSettings.orders.paymentGatewayEnabled);

  const handleInstantCheckout = () => {
    if (isOutOfStock) {
      showToast('Maaf, stok varian ini sedang habis.');
      return;
    }
    const safeQty = Math.max(1, Math.min(maxQty, quantity));
    saveLpAttribution({
      landingPageSlug: lp.slug,
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
    });
    trackLpFunnelEvent({
      landingPageSlug: lp.slug,
      eventName: 'initiate_checkout',
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
    });
    if (lp.promoCode) {
      setPromoCode(lp.promoCode);
    }
    startBuyNow(product, effectiveSize, safeQty, selectedColor || product.colorway);
    if (isConfigured && !user) {
      navigate('/login?redirect=/checkout');
      return;
    }
    navigate('/checkout');
  };

  return (
    <div className="min-h-screen bg-surface-white text-on-surface pb-28 sm:pb-16">
      <SeoHead
        title={`${lp.title} — OerbanStore`}
        description={lp.subtitle || product.description}
        ogImage={heroImage}
      />

      {/* Minimal Distraction-Free Trust Header */}
      <header className="sticky top-0 z-30 h-14 bg-surface-white/95 backdrop-blur-md border-b border-border-subtle">
        <div className="max-w-xl mx-auto h-full px-4 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2">
            <BuildingCrestLogo className="w-5 h-6" />
            <span className="font-display text-xs font-bold tracking-[0.16em] uppercase text-primary">
              OERBANSTORE
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-emerald-primary">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isGatewayActive ? 'QRIS & VA Otomatis' : 'Checkout Terverifikasi'}</span>
            </span>
            <Link
              to={`/produk/${product.slug}`}
              className="text-xs font-semibold text-on-surface-variant hover:text-primary underline"
            >
              Detail Lengkap
            </Link>
          </div>
        </div>
      </header>

      {/* Single-Column Mobile-First Conversion Flow */}
      <main className="max-w-xl mx-auto px-4 pt-6 flex flex-col gap-6">
        {/* Badge + Headline */}
        <section className="flex flex-col gap-2.5 text-center">
          <span className="self-center px-3 py-1 rounded-full bg-volt-accent text-primary font-mono text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lp.badgeLabel}</span>
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight leading-tight">
            {lp.title}
          </h1>
          {lp.subtitle && (
            <p className="text-sm text-on-surface-variant leading-relaxed">{lp.subtitle}</p>
          )}
        </section>

        {/* 1:1 Hero Product Image */}
        <section className="rounded-2xl overflow-hidden border border-border-subtle bg-surface-container-low aspect-square relative shadow-xs">
          <ResilientImage
            src={heroImage}
            alt={product.imageAlt || lp.title}
            loading="eager"
            fetchPriority="high"
            className="w-full h-full object-cover"
          />
          {isOutOfStock && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <span className="px-4 py-2 rounded-xl bg-crimson-danger text-white font-display text-sm font-bold uppercase tracking-wider">
                Stok Habis
              </span>
            </div>
          )}
        </section>

        {/* Price + Promo Strip */}
        <section className="p-4 sm:p-5 rounded-2xl bg-surface-container-low border border-border-subtle flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3 flex-wrap">
            <div>
              <span className="font-mono text-[10px] uppercase text-text-muted block">
                {product.name} · {product.fabricSpec}
              </span>
              <span className="font-display text-2xl sm:text-3xl font-bold text-primary tabular-nums">
                {formatIDR(product.price)}
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-primary/15 text-emerald-primary font-mono text-[11px] font-bold">
              {isOutOfStock ? 'Stok Kosong' : `Stok Siap Kirim (${activeStock})`}
            </span>
          </div>

          {lp.promoCode && (
            <div className="p-3 rounded-xl bg-surface-white border border-emerald-primary/30 flex items-start gap-2.5 text-xs">
              <Tag className="w-4 h-4 text-emerald-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong className="font-display text-on-surface block">
                  Kode Promo Otomatis:{' '}
                  <span className="font-mono text-emerald-primary">{lp.promoCode}</span>
                </strong>
                {lp.offerNote && (
                  <p className="text-on-surface-variant mt-0.5 leading-relaxed">{lp.offerNote}</p>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Highlights Checklist */}
        {lp.highlights.length > 0 && (
          <section className="p-5 rounded-2xl bg-surface-white border border-border-subtle flex flex-col gap-3">
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-on-surface">
              Kenapa Banyak Pelanggan Memilih Produk Ini
            </h2>
            <ul className="flex flex-col gap-2.5">
              {lp.highlights.map((point, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-sm text-on-surface-variant">
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-primary shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Embedded Variant & Quantity Picker */}
        <section
          id="lp-order-box"
          className="p-5 rounded-2xl bg-surface-white border-2 border-primary/20 shadow-xs flex flex-col gap-4"
        >
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted block">
              Langkah Cepat 1 Menit
            </span>
            <h2 className="font-display text-lg font-bold text-on-surface">
              Pilih Varian &amp; Lanjut Checkout
            </h2>
          </div>

          {colorChoices.length > 1 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-on-surface">
                Warna: <span className="text-primary">{selectedColor}</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {colorChoices.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`h-9 px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      selectedColor === color
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-white text-on-surface border-border-subtle hover:border-primary'
                    }`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isOneSize ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-on-surface">
                  Ukuran:{' '}
                  <span className="font-mono text-primary">
                    {formatVariantSizeLabel(product, effectiveSize)}
                  </span>
                </span>
                <Link
                  to="/panduan-ukuran"
                  className="text-on-surface-variant underline hover:text-primary"
                >
                  Panduan Ukuran
                </Link>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {GARMENT_SIZES.map((sz) => {
                  const stock = product.stockBySize?.[sz] ?? 0;
                  const disabled = stock <= 0;
                  const active = effectiveSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSelectedSize(sz);
                        setQuantity(1);
                      }}
                      className={`h-11 rounded-xl border font-mono text-xs font-bold flex flex-col items-center justify-center transition-colors ${
                        disabled
                          ? 'opacity-40 bg-surface-container-low border-border-subtle cursor-not-allowed line-through'
                          : active
                            ? 'bg-primary text-on-primary border-primary cursor-pointer'
                            : 'bg-surface-white text-on-surface border-border-subtle hover:border-primary cursor-pointer'
                      }`}
                    >
                      <span>{getQuickAddButtonLabel(product, sz)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="text-xs text-on-surface-variant bg-surface-container-low px-3.5 py-2.5 rounded-xl border border-border-subtle">
              Varian: <strong className="text-on-surface">One Size</strong> · {product.fitSilhouette}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs font-semibold text-on-surface">Jumlah</span>
            <div className="inline-flex items-center gap-2 border border-border-subtle rounded-xl p-1 bg-surface-container-low">
              <button
                type="button"
                aria-label="Kurangi jumlah"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-8 h-8 rounded-lg bg-surface-white hover:bg-surface-container flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="w-8 text-center font-mono text-sm font-bold tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Tambah jumlah"
                onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                className="w-8 h-8 rounded-lg bg-surface-white hover:bg-surface-container flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleInstantCheckout}
            className="h-12 px-6 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-sm font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <span>{isOutOfStock ? 'Stok Habis' : lp.ctaLabel}</span>
            {!isOutOfStock && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
          </button>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-on-surface-variant pt-1">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-primary shrink-0" aria-hidden="true" />
              <span>{isGatewayActive ? 'QRIS & VA Midtrans Instan' : 'Verifikasi Pembayaran Resmi'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
              <span>Pengiriman Nasional + Resi</span>
            </div>
          </div>
        </section>
      </main>

      {/* Sticky Mobile Conversion CTA */}
      <div className="fixed bottom-0 inset-x-0 z-30 sm:hidden bg-surface-white/95 backdrop-blur-md border-t border-border-subtle px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="font-mono text-[10px] text-text-muted block">Total ({quantity}x)</span>
            <span className="font-display text-base font-bold text-primary tabular-nums">
              {formatIDR(product.price * quantity)}
            </span>
          </div>
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleInstantCheckout}
            className="flex-1 h-11 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <span>{isOutOfStock ? 'Stok Habis' : 'Checkout Sekarang'}</span>
            {!isOutOfStock && <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>
  );
}
