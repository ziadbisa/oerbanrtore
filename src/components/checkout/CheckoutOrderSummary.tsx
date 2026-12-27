import { Link } from 'react-router-dom';
import { ResilientImage } from '../ResilientImage';
import type { CartItem, Product } from '../../types';
import { formatIDR } from '../../utils/formatters';
import { formatVariantSizeLabel } from '../../utils/productVariants';

export interface EnrichedCheckoutItem extends CartItem {
  source: 'direct' | 'cart';
  product: Product;
}

export interface EnrichedCartPickerItem extends CartItem {
  product: Product;
}

interface CheckoutOrderSummaryProps {
  enrichedItems: EnrichedCheckoutItem[];
  enrichedCartItems: EnrichedCartPickerItem[];
  checkoutMode: 'cart' | 'direct';
  directAddedCartKeys: string[];
  showCartPicker: boolean;
  subtotal: number;
  discount: number;
  normalizedPromo: string;
  promoNotice: string | null;
  shippingCost: number;
  totalAmount: number;
  submittingOrder: boolean;
  isStoreClosedForOrders: boolean;
  paymentGatewayEnabled: boolean;
  paymentDeadlineLabel: string;
  getItemKey: (productId: string, size: CartItem['size'], selectedColor?: string) => string;
  onToggleCartPicker: () => void;
  onTogglePickerItem: (item: EnrichedCartPickerItem, key: string) => void;
}

export function CheckoutOrderSummary({
  enrichedItems,
  enrichedCartItems,
  checkoutMode,
  directAddedCartKeys,
  showCartPicker,
  subtotal,
  discount,
  normalizedPromo,
  promoNotice,
  shippingCost,
  totalAmount,
  submittingOrder,
  isStoreClosedForOrders,
  paymentGatewayEnabled,
  paymentDeadlineLabel,
  getItemKey,
  onToggleCartPicker,
  onTogglePickerItem,
}: CheckoutOrderSummaryProps) {
  return (
    <div className="lg:col-span-5 lg:sticky lg:top-24 bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border-subtle/60">
        <h2 className="font-display text-base font-bold text-on-surface">
          Ringkasan Item ({enrichedItems.length})
        </h2>
        {enrichedCartItems.length > 0 && (
          <button
            type="button"
            aria-expanded={showCartPicker}
            aria-controls="checkout-cart-picker"
            onClick={onToggleCartPicker}
            className="text-xs font-semibold text-on-surface hover:underline min-h-6"
          >
            {showCartPicker ? 'Tutup Picker' : '+ Item Keranjang'}
          </button>
        )}
      </div>

      {showCartPicker && (
        <div
          id="checkout-cart-picker"
          className="p-3 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-2 max-h-48 overflow-y-auto"
        >
          {enrichedCartItems.map((c) => {
            const key = getItemKey(c.productId, c.size, c.selectedColor || c.product.colorway);
            const isAdded =
              checkoutMode === 'direct' ? directAddedCartKeys.includes(key) : c.selected;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isAdded}
                onClick={() => onTogglePickerItem(c, key)}
                className="flex items-center justify-between gap-2 text-left text-xs p-2 rounded-lg hover:bg-surface-white"
              >
                <span className="truncate font-semibold text-on-surface">
                  {c.product.name} ({c.size}) ×{c.quantity}
                </span>
                <span className="font-bold text-emerald-primary shrink-0">
                  {isAdded ? 'Dipilih ✓' : 'Pilih'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {enrichedItems.map((item) => (
          <div
            key={`${item.productId}-${item.size}-${item.selectedColor || ''}-${item.source}`}
            className="flex items-center gap-3"
          >
            <div className="w-14 h-16 rounded-lg overflow-hidden bg-surface-container shrink-0">
              <ResilientImage
                src={item.product.image}
                alt={item.product.imageAlt}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-display text-xs font-bold text-on-surface truncate">
                {item.product.name}
              </h3>
              <p className="text-[11px] text-on-surface-variant">
                {item.selectedColor || item.product.colorway} ·{' '}
                {formatVariantSizeLabel(item.product, item.size)} · ×{item.quantity}
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-on-surface shrink-0">
              {formatIDR(item.product.price * item.quantity)}
            </span>
          </div>
        ))}
      </div>

      <div className="pt-4 border-t border-border-subtle/60 flex flex-col gap-2 text-xs">
        <div className="flex justify-between text-on-surface-variant">
          <span>Subtotal Produk</span>
          <span className="font-mono font-semibold text-on-surface">{formatIDR(subtotal)}</span>
        </div>
        {discount > 0 && (
          <div className="flex justify-between text-emerald-primary">
            <span>Diskon Promo ({normalizedPromo})</span>
            <span className="font-mono font-semibold">- {formatIDR(discount)}</span>
          </div>
        )}
        {promoNotice && normalizedPromo && (
          <p className="text-[11px] text-amber-800 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
            Promo {normalizedPromo}: {promoNotice}
          </p>
        )}
        <div className="flex justify-between text-on-surface-variant">
          <span>Ongkos Kirim</span>
          <span className="font-mono font-semibold text-on-surface">
            {shippingCost === 0 ? 'GRATIS' : formatIDR(shippingCost)}
          </span>
        </div>
        <div className="pt-3 border-t border-border-subtle/60 flex justify-between items-baseline">
          <span className="font-display text-sm font-bold text-on-surface">Total Bayar</span>
          <span className="font-display text-xl font-bold text-on-surface">
            {formatIDR(totalAmount)}
          </span>
        </div>
      </div>

      <button
        type="submit"
        disabled={submittingOrder || isStoreClosedForOrders}
        className="w-full h-12 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {isStoreClosedForOrders
          ? 'Pesanan Sementara Ditutup'
          : submittingOrder
            ? 'Memproses Pesanan...'
            : 'Buat Pesanan Sekarang'}
      </button>

      <p className="text-[11px] text-center text-text-muted leading-relaxed">
        {paymentGatewayEnabled
          ? `Setelah pesanan dibuat, halaman pembayaran otomatis Midtrans (QRIS/VA/e-wallet tanpa upload bukti) akan terbuka dengan batas waktu ${paymentDeadlineLabel}.`
          : `Setelah pesanan dibuat, halaman instruksi transfer manual & upload bukti pembayaran akan terbuka dengan batas waktu ${paymentDeadlineLabel}.`}{' '}
        Dengan melanjutkan, Anda menyetujui{' '}
        <Link to="/syarat-ketentuan" className="underline hover:text-primary font-semibold">
          Syarat &amp; Ketentuan
        </Link>{' '}
        dan{' '}
        <Link to="/kebijakan-privasi" className="underline hover:text-primary font-semibold">
          Kebijakan Privasi
        </Link>{' '}
        OerbanStore.
      </p>
    </div>
  );
}
