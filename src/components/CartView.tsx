import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { CATALOG_PRODUCTS, formatIDR } from '../data/catalog';
import { CartItem, GarmentSize } from '../types';
import { ResilientImage } from './ResilientImage';

interface CartContentProps {
  items: CartItem[];
  promoCode: string;
  onApplyPromoCode: (code: string) => void;
  onToggleSelect: (productId: string, size: GarmentSize) => void;
  onToggleSelectAll: () => void;
  onUpdateQuantity: (productId: string, size: GarmentSize, delta: number) => void;
  onRemoveItem: (productId: string, size: GarmentSize) => void;
  onProceedToPay: () => void;
  onBrowseCatalog: () => void;
  isDrawer?: boolean;
  onCloseDrawer?: () => void;
}

const FREE_SHIPPING_THRESHOLD = 300000;

export function CartContent({
  items,
  promoCode,
  onApplyPromoCode,
  onToggleSelect,
  onToggleSelectAll,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToPay,
  onBrowseCatalog,
  isDrawer = false,
  onCloseDrawer,
}: CartContentProps) {
  const [promoInput, setPromoInput] = useState(promoCode);
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);

  const enrichedItems = items
    .map((item) => {
      const product = CATALOG_PRODUCTS.find((p) => p.id === item.productId);
      return product ? { ...item, product } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const selectedItems = enrichedItems.filter((item) => item.selected);
  const selectedUnitCount = selectedItems.reduce((sum, item) => sum + item.quantity, 0);
  const allSelected = enrichedItems.length > 0 && selectedItems.length === enrichedItems.length;

  const subtotal = selectedItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const normalizedPromo = promoCode.trim().toUpperCase();
  const hasPromo = normalizedPromo === 'OERBAN10' || normalizedPromo === 'URBAN10';
  const discount = hasPromo && subtotal > 0 ? Math.round(subtotal * 0.1) : 0;
  const total = Math.max(0, subtotal - discount);
  const shippingProgress = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));
  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);

  const handlePromoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = promoInput.trim().toUpperCase();
    if (normalized === 'OERBAN10' || normalized === 'URBAN10') {
      onApplyPromoCode(normalized);
      setPromoFeedback('Diskon 10% aktif.');
    } else if (normalized === '') {
      onApplyPromoCode('');
      setPromoFeedback(null);
    } else {
      setPromoFeedback('Kode promo tidak berlaku.');
    }
  };

  if (enrichedItems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-16 px-4 gap-4">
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
          onClick={() => {
            onCloseDrawer?.();
            onBrowseCatalog();
          }}
          className="h-11 px-6 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container transition-colors"
        >
          Lihat Katalog
        </button>
      </div>
    );
  }

  return (
    <div
      className={
        isDrawer
          ? 'flex flex-col gap-5 h-full justify-between'
          : 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
      }
    >
      <div className={`flex flex-col gap-4 ${isDrawer ? '' : 'lg:col-span-7'}`}>
        {/* Free Shipping Threshold Bar (based on checked items) */}
        <div className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle/70 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-on-surface">
              {selectedItems.length === 0
                ? 'Centang item yang ingin dibayar terlebih dahulu'
                : remainingForFreeShipping === 0
                  ? 'Gratis Ongkir Reguler Jabodetabek aktif'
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
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                allSelected
                  ? 'bg-primary border-primary text-volt-accent'
                  : 'bg-surface-white border-border-subtle hover:border-primary'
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
        <div className="flex flex-col divide-y divide-border-subtle bg-surface-white rounded-xl border border-border-subtle/60 overflow-hidden">
          {enrichedItems.map(({ product, size, quantity, selected }) => (
            <div
              key={`${product.id}-${size}`}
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
                  onChange={() => onToggleSelect(product.id, size)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                    selected
                      ? 'bg-primary border-primary text-volt-accent'
                      : 'bg-surface-white border-border-subtle hover:border-primary'
                  }`}
                >
                  {selected && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                </span>
              </label>

              <div className="w-20 aspect-[3/4] rounded-lg overflow-hidden bg-surface-container shrink-0">
                <ResilientImage
                  src={product.image}
                  alt={product.imageAlt}
                  className={`w-full h-full object-cover transition-opacity ${
                    selected ? 'opacity-100' : 'opacity-75'
                  }`}
                  fallbackLabel={product.name}
                />
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3
                      className={`font-display text-sm font-semibold truncate ${
                        selected ? 'text-on-surface' : 'text-on-surface-variant'
                      }`}
                    >
                      {product.name}
                    </h3>
                    <div className="flex items-center gap-2 font-mono text-[11px] text-text-muted mt-0.5">
                      <span>Size {size}</span>
                      <span aria-hidden="true">·</span>
                      <span>{product.colorway}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(product.id, size)}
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
                      onClick={() => onUpdateQuantity(product.id, size, -1)}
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
                      onClick={() => onUpdateQuantity(product.id, size, 1)}
                      aria-label="Tambah jumlah"
                      className="w-8 h-8 rounded-md bg-surface-white flex items-center justify-center text-on-surface hover:bg-surface-container-low"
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
          ))}
        </div>
      </div>

      {/* Summary & Promo Block */}
      <div
        className={`flex flex-col gap-4 bg-surface-white p-4 sm:p-5 rounded-xl border border-border-subtle/60 ${
          isDrawer ? '' : 'lg:col-span-5 lg:sticky lg:top-24 shadow-sm'
        }`}
      >
        <form onSubmit={handlePromoSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Tag className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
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
          <p className={`text-xs font-medium ${hasPromo ? 'text-secondary' : 'text-text-muted'}`}>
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

        <button
          type="button"
          disabled={selectedItems.length === 0}
          onClick={() => {
            onCloseDrawer?.();
            onProceedToPay();
          }}
          className={`w-full h-12 rounded-xl font-display text-sm font-bold flex items-center justify-center gap-2 transition-all ${
            selectedItems.length === 0
              ? 'bg-surface-container text-text-muted cursor-not-allowed'
              : 'bg-primary text-on-primary hover:bg-primary-container active:scale-[0.98]'
          }`}
        >
          <span>
            {selectedItems.length === 0
              ? 'Centang Item untuk Dibayar'
              : `Lanjut ke Pembayaran (${selectedUnitCount})`}
          </span>
          {selectedItems.length > 0 && <ArrowRight className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

interface CartViewProps {
  items: CartItem[];
  promoCode: string;
  onApplyPromoCode: (code: string) => void;
  onToggleSelect: (productId: string, size: GarmentSize) => void;
  onToggleSelectAll: () => void;
  onUpdateQuantity: (productId: string, size: GarmentSize, delta: number) => void;
  onRemoveItem: (productId: string, size: GarmentSize) => void;
  onProceedToPay: () => void;
  onBrowseCatalog: () => void;
  onBack: () => void;
}

export function CartView(props: CartViewProps) {
  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={props.onBack}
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
            onClick={props.onBrowseCatalog}
            className="text-sm font-medium text-on-surface-variant hover:text-primary transition-colors whitespace-nowrap"
          >
            Lanjut Belanja
          </button>
        </div>

        <CartContent {...props} />
      </div>
    </section>
  );
}

interface CartDrawerProps extends CartViewProps {
  open: boolean;
  onClose: () => void;
}

export function CartDrawer({ open, onClose, ...rest }: CartDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang Belanja"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-md bg-surface h-full flex flex-col shadow-2xl">
        <div className="h-16 px-5 bg-surface-white border-b border-border-subtle flex items-center justify-between shrink-0">
          <span className="font-display text-base font-bold text-on-surface">
            Keranjang Belanja
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Keranjang"
            className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-surface-container text-on-surface"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <CartContent {...rest} isDrawer onCloseDrawer={onClose} />
        </div>
      </div>
    </div>
  );
}
