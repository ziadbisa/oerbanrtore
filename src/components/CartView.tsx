import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { formatIDR } from '../data/catalog';
import { CartItem, GarmentSize, Product } from '../types';
import {
  FREE_SHIPPING_THRESHOLD,
  calculatePromoDiscount,
  isValidPromoCode,
} from '../utils/checkout';
import { formatVariantSizeLabel } from '../utils/productVariants';
import { ResilientImage } from './ResilientImage';

interface CartViewProps {
  products: Product[];
  items: CartItem[];
  promoCode: string;
  freeShippingThreshold?: number;
  maxQtyPerItem?: number;
  onApplyPromoCode: (code: string) => void;
  onValidatePromo?: (
    code: string,
    subtotal: number
  ) => Promise<{ valid: boolean; discountAmount: number; message: string }>;
  onToggleSelect: (productId: string, size: GarmentSize, selectedColor?: string) => void;
  onToggleSelectAll: () => void;
  onUpdateQuantity: (
    productId: string,
    size: GarmentSize,
    delta: number,
    selectedColor?: string
  ) => void;
  onRemoveItem: (productId: string, size: GarmentSize, selectedColor?: string) => void;
  onProceedToPay: () => void;
  onBrowseCatalog: () => void;
  onBack: () => void;
}

export function CartView(props: CartViewProps) {
  const {
    products,
    items,
    promoCode,
    freeShippingThreshold = FREE_SHIPPING_THRESHOLD,
    maxQtyPerItem = 10,
    onApplyPromoCode,
    onValidatePromo,
    onToggleSelect,
    onToggleSelectAll,
    onUpdateQuantity,
    onRemoveItem,
    onProceedToPay,
    onBrowseCatalog,
    onBack,
  } = props;
  const [promoInput, setPromoInput] = useState(promoCode);
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);
  const [remoteDiscount, setRemoteDiscount] = useState<number | null>(null);

  const enrichedItems = items
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      return product ? { ...item, product } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const selectedItems = enrichedItems.filter((item) => item.selected);
  const selectedHasOutOfStock = selectedItems.some(({ product, size }) => {
    const stock = product.stockBySize ? product.stockBySize[size] : product.soldOut ? 0 : 10;
    return Boolean(product.soldOut) || stock <= 0;
  });
  const selectedUnitCount = selectedItems.reduce((sum, item) => sum + item.quantity, 0);
  const allSelected = enrichedItems.length > 0 && selectedItems.length === enrichedItems.length;

  const subtotal = selectedItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const normalizedPromo = promoCode.trim().toUpperCase();

  useEffect(() => {
    if (!onValidatePromo || !normalizedPromo || subtotal <= 0) {
      setRemoteDiscount(null);
      return;
    }
    let active = true;
    onValidatePromo(normalizedPromo, subtotal)
      .then((res) => {
        if (!active) return;
        setRemoteDiscount(res.valid ? res.discountAmount : 0);
        if (!res.valid && res.message) {
          setPromoFeedback(res.message);
        }
      })
      .catch(() => {
        if (active) setRemoteDiscount(null);
      });
    return () => {
      active = false;
    };
  }, [onValidatePromo, normalizedPromo, subtotal]);

  const hasPromo = remoteDiscount !== null ? remoteDiscount > 0 : isValidPromoCode(promoCode);
  const discount =
    remoteDiscount !== null && normalizedPromo
      ? remoteDiscount
      : onValidatePromo
        ? 0
        : calculatePromoDiscount(subtotal, promoCode);
  const total = Math.max(0, subtotal - discount);
  const shippingProgress =
    freeShippingThreshold > 0
      ? Math.min(100, Math.round((subtotal / freeShippingThreshold) * 100))
      : 100;
  const remainingForFreeShipping = Math.max(0, freeShippingThreshold - subtotal);

  const handlePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = promoInput.trim().toUpperCase();
    if (normalized === '') {
      onApplyPromoCode('');
      setRemoteDiscount(null);
      setPromoFeedback(null);
      return;
    }

    if (onValidatePromo) {
      const res = await onValidatePromo(normalized, subtotal);
      if (res.valid) {
        onApplyPromoCode(normalized);
        setRemoteDiscount(res.discountAmount);
        setPromoFeedback(res.message);
      } else {
        setRemoteDiscount(null);
        setPromoFeedback(res.message || 'Kode promo tidak berlaku.');
      }
      return;
    }

    if (isValidPromoCode(normalized)) {
      onApplyPromoCode(normalized);
      setPromoFeedback('Diskon 10% aktif.');
    } else {
      setPromoFeedback('Kode promo tidak berlaku.');
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali"
              className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0 active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
              Keranjang Belanja
            </h1>
          </div>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="text-sm font-medium text-on-surface-variant hover:text-primary transition-colors whitespace-nowrap"
          >
            Lanjut Belanja
          </button>
        </div>

        {enrichedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-16 px-4 gap-4 bg-surface-white rounded-2xl border border-border-subtle/60">
            <div className="w-16 h-16 rounded-2xl bg-surface-container flex items-center justify-center text-on-surface-variant">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-on-surface">
                Keranjang masih kosong
              </h2>
              <p className="text-sm text-on-surface-variant mt-1 max-w-xs mx-auto">
                Yuk pilih produk favoritmu untuk mulai belanja.
              </p>
            </div>
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="h-11 px-6 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container transition-colors"
            >
              Lihat Katalog
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="flex flex-col gap-4 lg:col-span-7">
              {/* Free Shipping Threshold Bar (based on checked items) */}
              <div className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle/70 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-on-surface">
                    {selectedItems.length === 0
                      ? 'Centang item yang ingin dibayar terlebih dahulu'
                      : remainingForFreeShipping === 0
                        ? 'Gratis Ongkir Reguler aktif'
                        : `Tambah ${formatIDR(remainingForFreeShipping)} lagi untuk Gratis Ongkir`}
                  </span>
                  <span className="font-mono font-bold text-secondary tabular-nums">
                    {shippingProgress}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
                  <div
                    className="h-full bg-secondary transition-all duration-300"
                    style={{ width: `${shippingProgress}%` }}
                  />
                </div>
              </div>

              {/* Select All Toolbar */}
              <div className="px-3.5 py-2.5 rounded-xl bg-surface-white border border-border-subtle/60 flex items-center justify-between">
                <label className="flex items-center gap-3 cursor-pointer select-none min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={onToggleSelectAll}
                    className="sr-only peer"
                  />
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${
                      allSelected
                        ? 'bg-primary border-primary text-volt-accent'
                        : 'bg-surface-white border-on-surface-variant hover:border-primary'
                    }`}
                  >
                    {allSelected && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </span>
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-on-surface">
                    Pilih Semua ({selectedItems.length}/{enrichedItems.length})
                  </span>
                </label>
              </div>

              {/* Item List with Checkboxes */}
              <h2 className="sr-only">Daftar Item Keranjang</h2>
              <div className="flex flex-col divide-y divide-border-subtle bg-surface-white rounded-xl border border-border-subtle/60 overflow-hidden">
                {enrichedItems.map(({ product, size, selectedColor, quantity, selected }) => {
                  const colorLabel = selectedColor || product.colorway;
                  const sizeStock = product.stockBySize
                    ? product.stockBySize[size]
                    : product.soldOut
                      ? 0
                      : 10;
                  const itemOutOfStock = Boolean(product.soldOut) || sizeStock <= 0;
                  const maxQty = Math.min(Math.max(1, maxQtyPerItem), Math.max(0, sizeStock));
                  const productUrl = `/produk/${product.slug}?size=${size}`;
                  return (
                  <div
                    key={`${product.id}-${size}-${colorLabel}`}
                    className={`p-3.5 sm:p-4 flex gap-3 items-start transition-colors ${
                      selected ? 'bg-surface-white' : 'bg-surface-container-low/40'
                    }`}
                  >
                    {/* Item Checkbox */}
                    <label
                      className="pt-1 flex items-center justify-center min-w-[32px] min-h-[44px] cursor-pointer shrink-0"
                      aria-label={`Pilih ${product.name} size ${size} untuk dibayar`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => onToggleSelect(product.id, size, selectedColor)}
                        className="sr-only peer"
                      />
                      <span
                        aria-hidden="true"
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${
                          selected
                            ? 'bg-primary border-primary text-volt-accent'
                            : 'bg-surface-white border-on-surface-variant hover:border-primary'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                      </span>
                    </label>

                    <Link
                      to={productUrl}
                      aria-label={`Lihat detail ${product.name}`}
                      className="w-20 aspect-[3/4] rounded-lg overflow-hidden bg-surface-container shrink-0 block focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <ResilientImage
                        src={product.image}
                        alt={product.imageAlt}
                        loading="lazy"
                        className={`w-full h-full object-cover transition-opacity ${
                          selected ? 'opacity-100' : 'opacity-75'
                        }`}
                        fallbackLabel={product.name}
                      />
                    </Link>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3
                            className={`font-display text-sm font-semibold truncate ${
                              selected ? 'text-on-surface' : 'text-on-surface-variant'
                            }`}
                          >
                            <Link
                              to={productUrl}
                              className="hover:text-primary hover:underline transition-colors"
                            >
                              {product.name}
                            </Link>
                          </h3>
                          <div className="flex items-center gap-2 font-mono text-[11px] text-text-muted mt-0.5">
                            <span>{formatVariantSizeLabel(product, size)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{colorLabel}</span>
                          </div>
                          {itemOutOfStock && (
                            <span className="inline-block font-mono text-[10px] font-bold text-crimson-danger mt-1">
                              Stok ukuran {size} habis — hapus item ini
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(product.id, size, selectedColor)}
                          aria-label={`Hapus ${product.name} size ${size}`}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-text-muted hover:text-crimson-danger hover:bg-surface-container transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-1 bg-surface-container rounded-lg p-0.5">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(product.id, size, -1, selectedColor)}
                            aria-label="Kurangi jumlah"
                            className="w-8 h-8 rounded-md bg-surface-white flex items-center justify-center text-on-surface hover:bg-surface-container-low"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center font-mono text-xs font-bold tabular-nums">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(product.id, size, 1, selectedColor)}
                            disabled={quantity >= maxQty || itemOutOfStock}
                            aria-label="Tambah jumlah"
                            className="w-8 h-8 rounded-md bg-surface-white flex items-center justify-center text-on-surface hover:bg-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span
                          className={`font-mono text-sm font-bold tabular-nums ${
                            selected ? 'text-on-surface' : 'text-text-muted'
                          }`}
                        >
                          {formatIDR(product.price * quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>

            {/* Summary & Promo Block */}
            <div className="flex flex-col gap-4 bg-surface-white p-4 sm:p-5 rounded-xl border border-border-subtle/60 lg:col-span-5 lg:sticky lg:top-24 shadow-sm">
              <h2 className="font-display text-sm font-bold text-on-surface">
                Ringkasan Belanja
              </h2>
              <form onSubmit={handlePromoSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Kode promo"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Masukkan kode promo"
                    className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface-container text-xs font-mono uppercase text-on-surface placeholder:normal-case placeholder:text-text-muted focus:outline-2 focus:outline-primary"
                  />
                </div>
                <button
                  type="submit"
                  className="h-10 px-4 rounded-lg bg-surface-container-high hover:bg-primary hover:text-on-primary font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0"
                >
                  Pakai
                </button>
              </form>
              {promoFeedback && (
                <p
                  role="status"
                  aria-live="polite"
                  className={`text-xs font-medium ${hasPromo ? 'text-secondary' : 'text-text-muted'}`}
                >
                  {promoFeedback}
                </p>
              )}

              <div className="flex flex-col gap-2 text-sm border-t border-border-subtle pt-3">
                <div className="flex items-center justify-between text-on-surface-variant">
                  <span>Subtotal ({selectedUnitCount} item terpilih)</span>
                  <span className="font-mono tabular-nums">{formatIDR(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex items-center justify-between text-secondary font-medium">
                    <span>Diskon ({normalizedPromo || 'OERBAN10'})</span>
                    <span className="font-mono tabular-nums">- {formatIDR(discount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-base font-bold text-on-surface pt-2 border-t border-border-subtle">
                  <span>Estimasi Total</span>
                  <span className="font-mono tabular-nums">{formatIDR(total)}</span>
                </div>
              </div>

              {selectedHasOutOfStock && (
                <p
                  role="alert"
                  className="text-xs font-semibold text-crimson-danger bg-crimson-danger/10 p-2.5 rounded-lg"
                >
                  Ada item terpilih yang stoknya habis. Hapus atau batalkan centang item tersebut untuk lanjut.
                </p>
              )}

              <button
                type="button"
                disabled={selectedItems.length === 0 || selectedHasOutOfStock}
                onClick={onProceedToPay}
                className={`w-full h-12 rounded-xl font-display text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                  selectedItems.length === 0 || selectedHasOutOfStock
                    ? 'bg-surface-container text-text-muted cursor-not-allowed'
                    : 'bg-primary text-on-primary hover:bg-primary-container active:scale-[0.98]'
                }`}
              >
                <span>
                  {selectedItems.length === 0
                    ? 'Centang Item untuk Dibayar'
                    : selectedHasOutOfStock
                      ? 'Perbaiki Item Stok Habis'
                      : `Lanjut ke Pembayaran (${selectedUnitCount})`}
                </span>
                {selectedItems.length > 0 && !selectedHasOutOfStock && (
                  <ArrowRight className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
