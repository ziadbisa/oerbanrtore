import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Copy,
  MapPin,
  Package,
  Pencil,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { formatIDR } from '../data/catalog';
import {
  BuyerProfile,
  CartItem,
  CheckoutMode,
  GarmentSize,
  OrderReceipt,
  PaymentMethodId,
  Product,
  ShippingMethodId,
} from '../types';
import {
  INSTANT_SHIPPING_COST,
  calculatePromoDiscount,
  calculateRegulerShippingCost,
  validateBuyerProfileInput,
} from '../utils/checkout';
import { ResilientImage } from './ResilientImage';
import { PaymentCountdown } from './PaymentCountdown';

const getItemKey = (productId: string, size: GarmentSize, selectedColor?: string) =>
  `${productId}::${size}::${selectedColor || ''}`;

interface CheckoutViewProps {
  products: Product[];
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  checkoutMode: CheckoutMode;
  directBuyItem: CartItem | null;
  cartItems: CartItem[];
  promoCode: string;
  latestOrder: OrderReceipt | null;
  buyerProfile: BuyerProfile | null;
  onSaveBuyerProfile: (profile: BuyerProfile) => void;
  onToggleCartItemSelect: (productId: string, size: GarmentSize, selectedColor?: string) => void;
  onOrderExpired?: (orderId: string) => void;
  onSubmitOrderRemote?: (params: {
    profile: BuyerProfile;
    paymentMethod: PaymentMethodId;
    shippingMethod: ShippingMethodId;
    promoCode: string;
    items: Array<{ productId: string; size: GarmentSize; variantColor?: string; quantity: number }>;
    clearCartKeys: string[];
  }) => Promise<OrderReceipt>;
  onCompleteOrder: (
    receipt: OrderReceipt,
    meta: { mode: CheckoutMode; paidCartKeys: string[] }
  ) => void;
  onBackToCatalog: () => void;
  onBack: () => void;
}

const PAYMENT_METHODS: Array<{ id: PaymentMethodId; label: string; note: string }> = [
  { id: 'qris', label: 'QRIS Instant', note: 'Scan langsung dari semua e-wallet & m-banking' },
  { id: 'bca_va', label: 'BCA Virtual Account', note: 'Bebas biaya admin' },
  { id: 'mandiri_va', label: 'Mandiri VA', note: 'Verifikasi otomatis' },
  { id: 'gopay', label: 'GoPay', note: 'Bayar lewat aplikasi Gojek' },
  { id: 'shopeepay', label: 'ShopeePay', note: 'Pembayaran instan' },
];

export function CheckoutView({
  products,
  isAuthenticated,
  onRequireAuth,
  checkoutMode,
  directBuyItem,
  cartItems,
  promoCode,
  latestOrder,
  buyerProfile,
  onSaveBuyerProfile,
  onToggleCartItemSelect,
  onOrderExpired,
  onSubmitOrderRemote,
  onCompleteOrder,
  onBackToCatalog,
  onBack,
}: CheckoutViewProps) {
  const [customerName, setCustomerName] = useState(buyerProfile?.customerName || '');
  const [phone, setPhone] = useState(buyerProfile?.phone || '');
  const [province, setProvince] = useState(buyerProfile?.province || '');
  const [city, setCity] = useState(buyerProfile?.city || '');
  const [district, setDistrict] = useState(buyerProfile?.district || '');
  const [postalCode, setPostalCode] = useState(buyerProfile?.postalCode || '');
  const [address, setAddress] = useState(buyerProfile?.address || '');
  const [notes, setNotes] = useState(buyerProfile?.notes || '');
  const [isEditingAddress, setIsEditingAddress] = useState(
    !buyerProfile || !buyerProfile.province || !buyerProfile.district
  );

  const [shippingMethod, setShippingMethod] = useState<ShippingMethodId>('reguler');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('qris');
  const [showCartPicker, setShowCartPicker] = useState(false);
  const [directAddedCartKeys, setDirectAddedCartKeys] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Reset checkout bag picker selections whenever a new direct buy or checkout mode starts
  useEffect(() => {
    setDirectAddedCartKeys([]);
    setShowCartPicker(false);
  }, [checkoutMode, directBuyItem?.productId, directBuyItem?.size, directBuyItem?.quantity]);

  useEffect(() => {
    if (buyerProfile) {
      setCustomerName(buyerProfile.customerName);
      setPhone(buyerProfile.phone);
      setProvince(buyerProfile.province || '');
      setCity(buyerProfile.city);
      setDistrict(buyerProfile.district || '');
      setPostalCode(buyerProfile.postalCode);
      setAddress(buyerProfile.address);
      setNotes(buyerProfile.notes || '');
      setIsEditingAddress(!buyerProfile.province || !buyerProfile.district);
    }
  }, [buyerProfile]);

  const checkedCartItems = cartItems.filter((item) => item.selected);
  const directAddedCartItems = cartItems.filter((item) =>
    directAddedCartKeys.includes(
      getItemKey(
        item.productId,
        item.size,
        item.selectedColor || products.find((p) => p.id === item.productId)?.colorway
      )
    )
  );

  // Strict isolation: in direct buy, ONLY pay for directBuyItem + items explicitly added from the checkout bag picker
  const activeRawItems: Array<CartItem & { source: 'direct' | 'cart' }> =
    checkoutMode === 'direct' && directBuyItem
      ? [
          { ...directBuyItem, source: 'direct' },
          ...directAddedCartItems.map((c) => ({ ...c, source: 'cart' as const })),
        ]
      : checkedCartItems.map((c) => ({ ...c, source: 'cart' as const }));

  const enrichedItems = activeRawItems
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      return product ? { ...item, product } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const enrichedCartItems = cartItems
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      return product ? { ...item, product } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotal = enrichedItems.reduce((s, i) => s + i.product.price * i.quantity, 0);
  const discount = calculatePromoDiscount(subtotal, promoCode);
  const regulerCost = calculateRegulerShippingCost(subtotal);
  const shippingCost = shippingMethod === 'instant' ? INSTANT_SHIPPING_COST : regulerCost;
  const totalAmount = Math.max(0, subtotal - discount) + shippingCost;

  const handleSaveAddress = () => {
    const result = validateBuyerProfileInput({
      customerName,
      phone,
      email: buyerProfile?.email,
      address,
      province,
      city,
      district,
      postalCode,
    });
    if (result.valid === false) {
      setFormError(result.error);
      return;
    }
    onSaveBuyerProfile({
      ...buyerProfile,
      ...result.profile,
      notes: notes.trim() || undefined,
    });
    setIsEditingAddress(false);
    setFormError(null);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setFormError('Silakan masuk dengan email & password terlebih dahulu untuk membuat pesanan.');
      onRequireAuth();
      return;
    }

    const result = validateBuyerProfileInput({
      customerName,
      phone,
      email: buyerProfile?.email,
      address,
      province,
      city,
      district,
      postalCode,
    });
    if (result.valid === false) {
      setFormError(result.error);
      setIsEditingAddress(true);
      return;
    }
    if (enrichedItems.length === 0) {
      setFormError('Pilih minimal 1 item untuk dibayar.');
      return;
    }
    setFormError(null);

    const currentAddress: BuyerProfile = {
      ...buyerProfile,
      ...result.profile,
      notes: notes.trim() || undefined,
    };
    onSaveBuyerProfile(currentAddress);

    const paidCartKeys =
      checkoutMode === 'direct'
        ? directAddedCartKeys
        : checkedCartItems.map((c) =>
            getItemKey(
              c.productId,
              c.size,
              c.selectedColor || products.find((p) => p.id === c.productId)?.colorway
            )
          );

    if (onSubmitOrderRemote) {
      setSubmittingOrder(true);
      try {
        const receipt = await onSubmitOrderRemote({
          profile: currentAddress,
          paymentMethod,
          shippingMethod,
          promoCode,
          items: enrichedItems.map((i) => ({
            productId: i.product.id,
            size: i.size,
            variantColor: i.selectedColor || i.product.colorway,
            quantity: i.quantity,
          })),
          clearCartKeys: paidCartKeys,
        });
        onCompleteOrder(receipt, {
          mode: checkoutMode,
          paidCartKeys,
        });
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Gagal memproses pesanan.');
      } finally {
        setSubmittingOrder(false);
      }
      return;
    }

    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const paymentCode =
      paymentMethod === 'qris'
        ? `QRIS-OER-${randomDigits}-ID`
        : paymentMethod === 'bca_va'
          ? `39010812${randomDigits}`
          : paymentMethod === 'mandiri_va'
            ? `88908812${randomDigits}`
            : `EWALLET-OER-${randomDigits}`;

    const receipt: OrderReceipt = {
      orderNumber: `OER-2026-${randomDigits}`,
      createdAt: new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      paymentExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      ...currentAddress,
      paymentMethod,
      paymentCode,
      shippingMethod,
      shippingCost,
      discountAmount: discount,
      totalAmount,
      items: enrichedItems.map((i) => ({
        productId: i.product.id,
        name: i.product.name,
        size: i.size,
        variantColor: i.selectedColor || i.product.colorway,
        quantity: i.quantity,
        unitPrice: i.product.price,
        image: i.product.image,
      })),
      status: 'pending_payment',
      statusStep: 0,
    };

    onCompleteOrder(receipt, {
      mode: checkoutMode,
      paidCartKeys,
    });
  };

  const copyPaymentCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1500);
  };

  // Inline Cart Picker Panel (triggered by clicking the Shopping Bag icon on Checkout)
  const renderCartPicker = () => {
    if (!showCartPicker) return null;

    return (
      <div className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="font-display text-xs font-bold uppercase tracking-wider text-on-surface">
            Pilih Item dari Keranjang
          </span>
          <button
            type="button"
            onClick={() => setShowCartPicker(false)}
            className="text-xs font-semibold text-primary hover:underline"
          >
            Selesai
          </button>
        </div>

        {enrichedCartItems.length === 0 ? (
          <p className="text-xs text-text-muted py-2">Keranjang belanja masih kosong.</p>
        ) : (
          <div className="flex flex-col divide-y divide-border-subtle bg-surface-white rounded-lg border border-border-subtle/70 overflow-hidden">
            {enrichedCartItems.map(({ product, size, selectedColor, quantity, selected }) => {
              const colorLabel = selectedColor || product.colorway;
              const key = getItemKey(product.id, size, colorLabel);
              const isPicked =
                checkoutMode === 'direct' ? directAddedCartKeys.includes(key) : selected;
              return (
                <label
                  key={`picker-${key}`}
                  className="p-2.5 flex items-center gap-3 cursor-pointer hover:bg-surface-container-low/60 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={isPicked}
                    onChange={() => {
                      if (checkoutMode === 'direct') {
                        setDirectAddedCartKeys((prev) =>
                          prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
                        );
                      } else {
                        onToggleCartItemSelect(product.id, size, selectedColor);
                      }
                    }}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      isPicked
                        ? 'bg-primary border-primary text-volt-accent'
                        : 'bg-surface-white border-border-subtle'
                    }`}
                  >
                    {isPicked && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </span>

                  <div className="w-10 aspect-[3/4] rounded overflow-hidden bg-surface-container shrink-0">
                    <ResilientImage
                      src={product.image}
                      alt={product.imageAlt}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="font-display text-xs font-semibold text-on-surface truncate">
                      {product.name}
                    </p>
                    <p className="font-mono text-[10px] text-text-muted">
                      {colorLabel} · Size {size} · Qty {quantity}
                    </p>
                  </div>

                  <span className="font-mono text-xs font-bold text-on-surface tabular-nums shrink-0">
                    {formatIDR(product.price * quantity)}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // Post-Purchase Receipt View
  if (enrichedItems.length === 0 && latestOrder && !showCartPicker) {
    return (
      <section className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-12 bg-surface">
        <div className="max-w-3xl mx-auto flex flex-col gap-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali"
            className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors self-start active:scale-95"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="bg-surface-white rounded-2xl p-6 sm:p-8 shadow-sm border border-border-subtle/60 flex flex-col gap-6">
          <div className="flex items-start justify-between gap-4 border-b border-border-subtle pb-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-secondary font-bold">
                  PESANAN BERHASIL
                </span>
                <h1 className="font-display text-2xl font-bold text-on-surface">
                  Order #{latestOrder.orderNumber}
                </h1>
              </div>
            </div>
            <span className="font-mono text-xs text-text-muted tabular-nums">
              {latestOrder.createdAt}
            </span>
          </div>

          {/* 1-Hour Payment Countdown Timer */}
          <PaymentCountdown
            expiresAt={latestOrder.paymentExpiresAt}
            status={latestOrder.status}
            onExpire={() => {
              if (latestOrder.id && latestOrder.status === 'pending_payment') {
                onOrderExpired?.(latestOrder.id);
              }
            }}
          />

          {/* Payment Reference Box */}
          <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="block font-mono text-[10px] uppercase text-text-muted">
                Kode Pembayaran ({latestOrder.paymentMethod.toUpperCase()})
              </span>
              <span className="font-mono text-base font-bold text-on-surface tabular-nums">
                {latestOrder.paymentCode}
              </span>
            </div>
            <button
              type="button"
              onClick={() => copyPaymentCode(latestOrder.paymentCode)}
              className="h-10 px-4 rounded-lg bg-primary text-on-primary font-display text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-primary-container whitespace-nowrap shrink-0"
            >
              {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedCode ? 'Tersalin' : 'Salin Kode'}</span>
            </button>
          </div>

          {/* Live Order Fulfillment Status */}
          <div className="grid grid-cols-3 gap-2 p-4 rounded-xl bg-surface-container text-center">
            <div className="flex flex-col items-center gap-1">
              <CheckCircle2 className="w-5 h-5 text-secondary" />
              <span className="font-mono text-[10px] font-bold uppercase text-on-surface">
                Order Masuk
              </span>
            </div>
            <div className={`flex flex-col items-center gap-1 ${latestOrder.statusStep >= 1 ? '' : 'opacity-45'}`}>
              <Package className={`w-5 h-5 ${latestOrder.statusStep >= 1 ? 'text-primary' : 'text-on-surface-variant'}`} />
              <span className="font-mono text-[10px] font-bold uppercase text-on-surface">
                Dikemas
              </span>
            </div>
            <div className={`flex flex-col items-center gap-1 ${latestOrder.statusStep >= 2 ? '' : 'opacity-45'}`}>
              <Truck className={`w-5 h-5 ${latestOrder.statusStep >= 2 ? 'text-secondary' : 'text-on-surface-variant'}`} />
              <span className="font-mono text-[10px] font-bold uppercase text-on-surface-variant">
                Dikirim
              </span>
            </div>
          </div>

          {/* Order Items & Destination */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="p-4 rounded-xl bg-surface-container-low">
              <span className="block font-mono text-[10px] uppercase text-text-muted mb-1">
                Tujuan Pengiriman
              </span>
              <p className="font-semibold text-on-surface">{latestOrder.customerName}</p>
              <p className="text-on-surface-variant text-xs mt-0.5">{latestOrder.phone}</p>
              <p className="text-on-surface-variant text-xs mt-1">
                {latestOrder.address}
                {latestOrder.district ? `, Kec. ${latestOrder.district}` : ''}, {latestOrder.city}
                {latestOrder.province ? `, ${latestOrder.province}` : ''} {latestOrder.postalCode}
              </p>
              {latestOrder.notes && (
                <p className="text-text-muted text-[11px] mt-1">
                  Catatan: {latestOrder.notes}
                </p>
              )}
            </div>
            <div className="p-4 rounded-xl bg-surface-container-low flex flex-col justify-between">
              <div>
                <span className="block font-mono text-[10px] uppercase text-text-muted mb-1">
                  Detail Belanja
                </span>
                {latestOrder.items.map((item) => (
                  <div
                    key={`${item.productId}-${item.size}-${item.variantColor || ''}`}
                    className="flex justify-between text-xs text-on-surface py-0.5"
                  >
                    <span className="truncate pr-2">
                      {item.quantity}x {item.name} ({item.variantColor ? `${item.variantColor}, ` : ''}{item.size})
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatIDR(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between font-bold text-sm text-on-surface pt-2 mt-2 border-t border-border-subtle">
                <span>Total Dibayar</span>
                <span className="font-mono tabular-nums">{formatIDR(latestOrder.totalAmount)}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToCatalog}
            className="w-full h-12 rounded-xl bg-primary text-on-primary font-display text-sm font-bold hover:bg-primary-container transition-colors"
          >
            Kembali ke Home
          </button>
          </div>
        </div>
      </section>
    );
  }

  // Empty Selection State in Pay tab (with direct Bag button to pick from cart right here!)
  if (enrichedItems.length === 0) {
    return (
      <section className="w-full px-4 sm:px-6 lg:px-10 py-12 bg-surface">
        <div className="max-w-xl mx-auto flex flex-col gap-6">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali"
            className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors self-start active:scale-95"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="text-center flex flex-col items-center gap-4">
            <button
              type="button"
              onClick={() => setShowCartPicker((prev) => !prev)}
              aria-label="Pilih item dari keranjang"
              className="relative w-16 h-16 rounded-2xl bg-surface-white border border-border-subtle shadow-sm flex items-center justify-center text-primary hover:bg-volt-accent transition-colors active:scale-95"
            >
              <ShoppingBag className="w-7 h-7" />
              {cartItems.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1 rounded-full bg-primary text-on-primary font-mono text-[11px] font-bold flex items-center justify-center tabular-nums">
                  {cartItems.length}
                </span>
              )}
            </button>

            <h1 className="font-display text-2xl font-bold text-on-surface">
              {cartItems.length > 0
                ? 'Pilih item dari keranjang untuk dibayar'
                : 'Belum ada item untuk dibayar'}
            </h1>

            <div className="flex items-center gap-3 flex-wrap justify-center">
              {cartItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowCartPicker(true)}
                  className="h-11 px-5 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:bg-primary-container transition-colors"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Pilih dari Keranjang</span>
                </button>
              )}
              <button
                type="button"
                onClick={onBackToCatalog}
                className={`h-11 px-5 rounded-xl font-display text-xs font-bold uppercase tracking-wider transition-colors ${
                  cartItems.length > 0
                    ? 'bg-surface-white border border-border-subtle text-on-surface hover:bg-surface-container'
                    : 'bg-primary text-on-primary hover:bg-primary-container'
                }`}
              >
                Jelajahi Koleksi
              </button>
            </div>
          </div>

          {renderCartPicker()}
        </div>
      </section>
    );
  }

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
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
            Pembayaran
          </h1>
        </div>

        <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Shipping & Payment Form */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            {/* Alamat Penerima (No number prefix, with Save Address) */}
            <div className="bg-surface-white p-5 sm:p-6 rounded-2xl shadow-sm border border-border-subtle/60 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-primary shrink-0" />
                  <h2 className="font-display text-lg font-bold text-on-surface">
                    Alamat Penerima
                  </h2>
                </div>
                {buyerProfile && !isEditingAddress && (
                  <button
                    type="button"
                    onClick={() => setIsEditingAddress(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Ubah</span>
                  </button>
                )}
              </div>

              {buyerProfile && !isEditingAddress ? (
                <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle/70 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-on-surface">
                      {buyerProfile.customerName}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-secondary">
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      Tersimpan
                    </span>
                  </div>
                  <span className="font-mono text-xs text-on-surface-variant">
                    {buyerProfile.phone}
                    {buyerProfile.email ? ` · ${buyerProfile.email}` : ''}
                  </span>
                  <p className="text-sm text-on-surface-variant mt-1">
                    {buyerProfile.address}
                    {buyerProfile.district ? `, Kec. ${buyerProfile.district}` : ''},{' '}
                    {buyerProfile.city}
                    {buyerProfile.province ? `, ${buyerProfile.province}` : ''}{' '}
                    {buyerProfile.postalCode}
                  </p>
                  {buyerProfile.notes && (
                    <p className="text-xs text-text-muted mt-0.5">
                      Catatan: {buyerProfile.notes}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="chk-name" className="font-mono text-[11px] uppercase text-text-muted">
                        Nama Lengkap
                      </label>
                      <input
                        id="chk-name"
                        type="text"
                        placeholder="Nama penerima"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="h-11 px-3.5 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="chk-phone" className="font-mono text-[11px] uppercase text-text-muted">
                        Nomor WhatsApp
                      </label>
                      <input
                        id="chk-phone"
                        type="tel"
                        placeholder="08xx-xxxx-xxxx"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="h-11 px-3.5 rounded-lg bg-surface-container text-sm font-mono text-on-surface focus:outline-2 focus:outline-primary"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="chk-prov" className="font-mono text-[11px] uppercase text-text-muted">
                        Provinsi
                      </label>
                      <input
                        id="chk-prov"
                        type="text"
                        placeholder="DKI Jakarta / Jawa Barat"
                        value={province}
                        onChange={(e) => setProvince(e.target.value)}
                        className="h-11 px-3.5 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="chk-city" className="font-mono text-[11px] uppercase text-text-muted">
                        Kota / Kabupaten
                      </label>
                      <input
                        id="chk-city"
                        type="text"
                        placeholder="Jakarta Selatan"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="h-11 px-3.5 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="chk-dist" className="font-mono text-[11px] uppercase text-text-muted">
                        Kecamatan
                      </label>
                      <input
                        id="chk-dist"
                        type="text"
                        placeholder="Kebayoran Baru"
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        className="h-11 px-3.5 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="chk-zip" className="font-mono text-[11px] uppercase text-text-muted">
                        Kode Pos
                      </label>
                      <input
                        id="chk-zip"
                        type="text"
                        placeholder="12190"
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                        className="h-11 px-3.5 rounded-lg bg-surface-container text-sm font-mono text-on-surface focus:outline-2 focus:outline-primary"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="chk-addr" className="font-mono text-[11px] uppercase text-text-muted">
                      Alamat Lengkap
                    </label>
                    <input
                      id="chk-addr"
                      type="text"
                      placeholder="Nama jalan, nomor rumah, RT/RW"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="h-11 px-3.5 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="chk-notes" className="font-mono text-[11px] uppercase text-text-muted">
                      Catatan Pengiriman (Opsional)
                    </label>
                    <input
                      id="chk-notes"
                      type="text"
                      placeholder="Contoh: Pagar hitam, titip di satpam"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="h-11 px-3.5 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    {buyerProfile && (
                      <button
                        type="button"
                        onClick={() => setIsEditingAddress(false)}
                        className="h-10 px-4 rounded-lg bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high transition-colors"
                      >
                        Batal
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveAddress}
                      className="h-10 px-4 rounded-lg bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-primary-container transition-colors"
                    >
                      <BookmarkCheck className="w-4 h-4 text-volt-accent" />
                      <span>Simpan Alamat</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Pengiriman (No number prefix) */}
            <div className="bg-surface-white p-5 sm:p-6 rounded-2xl shadow-sm border border-border-subtle/60 flex flex-col gap-3">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Opsi Pengiriman
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShippingMethod('reguler')}
                  className={`p-4 rounded-xl text-left border transition-all ${
                    shippingMethod === 'reguler'
                      ? 'border-primary bg-surface-container-low ring-1 ring-primary'
                      : 'border-border-subtle bg-surface-white hover:bg-surface-container-low'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-on-surface">
                      Reguler Next-Day
                    </span>
                    <span className="font-mono text-xs font-bold text-secondary tabular-nums">
                      {regulerCost === 0 ? 'GRATIS' : formatIDR(regulerCost)}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant mt-1">
                    Estimasi 1–2 hari kerja
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setShippingMethod('instant')}
                  className={`p-4 rounded-xl text-left border transition-all ${
                    shippingMethod === 'instant'
                      ? 'border-primary bg-surface-container-low ring-1 ring-primary'
                      : 'border-border-subtle bg-surface-white hover:bg-surface-container-low'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-on-surface">
                      Instant Same-Day
                    </span>
                    <span className="font-mono text-xs font-bold text-on-surface tabular-nums">
                      {formatIDR(INSTANT_SHIPPING_COST)}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant mt-1">
                    Tiba hari ini (order sebelum 15:00)
                  </p>
                </button>
              </div>
            </div>

            {/* Metode Pembayaran (No number prefix) */}
            <div className="bg-surface-white p-5 sm:p-6 rounded-2xl shadow-sm border border-border-subtle/60 flex flex-col gap-3">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Metode Pembayaran
              </h2>
              <div className="flex flex-col gap-2">
                {PAYMENT_METHODS.map((pm) => {
                  const selected = paymentMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all ${
                        selected
                          ? 'border-primary bg-surface-container-low ring-1 ring-primary'
                          : 'border-border-subtle hover:bg-surface-container-low'
                      }`}
                    >
                      <div>
                        <span className="block font-display text-sm font-bold text-on-surface">
                          {pm.label}
                        </span>
                        <span className="block text-xs text-on-surface-variant">
                          {pm.note}
                        </span>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          selected ? 'border-primary bg-primary' : 'border-border-subtle'
                        }`}
                      >
                        {selected && <span className="w-2 h-2 rounded-full bg-volt-accent" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Sticky Order Summary + Bag Icon to Add Checked Cart Items Directly */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 bg-surface-white p-5 sm:p-6 rounded-2xl shadow-sm border border-border-subtle/60 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Ringkasan Pesanan
              </h2>

              <button
                type="button"
                onClick={() => setShowCartPicker((prev) => !prev)}
                title="Tambah item dari keranjang"
                aria-label="Tambah item dari keranjang"
                aria-expanded={showCartPicker}
                className={`relative h-10 px-3 rounded-xl border font-display text-xs font-bold inline-flex items-center gap-2 transition-colors ${
                  showCartPicker
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-container text-on-surface border-border-subtle hover:bg-volt-accent hover:border-primary'
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Keranjang</span>
                {cartItems.length > 0 && (
                  <span
                    className={`min-w-[18px] h-[18px] px-1 rounded-full font-mono text-[10px] font-bold flex items-center justify-center tabular-nums ${
                      showCartPicker
                        ? 'bg-volt-accent text-primary'
                        : 'bg-primary text-on-primary'
                    }`}
                  >
                    {cartItems.length}
                  </span>
                )}
              </button>
            </div>

            {renderCartPicker()}

            <div className="flex flex-col gap-3 max-h-72 overflow-y-auto pr-1">
              {enrichedItems.map(({ product, size, selectedColor, quantity, source }) => {
                const colorLabel = selectedColor || product.colorway;
                return (
                <div key={`${source}-${product.id}-${size}-${colorLabel}`} className="flex items-center gap-3">
                  <div className="w-14 aspect-[3/4] rounded-lg overflow-hidden bg-surface-container shrink-0">
                    <ResilientImage
                      src={product.image}
                      alt={product.imageAlt}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-xs font-semibold text-on-surface truncate">
                      {product.name}
                    </p>
                    <p className="font-mono text-[11px] text-text-muted">
                      {colorLabel} · Size {size} · Qty {quantity}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-on-surface tabular-nums shrink-0">
                    {formatIDR(product.price * quantity)}
                  </span>
                </div>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 text-sm border-t border-border-subtle pt-4">
              <div className="flex justify-between text-on-surface-variant">
                <span>Subtotal Produk</span>
                <span className="font-mono tabular-nums">{formatIDR(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-secondary font-medium">
                  <span>Diskon</span>
                  <span className="font-mono tabular-nums">- {formatIDR(discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-on-surface-variant">
                <span>Ongkos Kirim</span>
                <span className="font-mono tabular-nums">
                  {shippingCost === 0 ? 'GRATIS' : formatIDR(shippingCost)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-on-surface pt-3 border-t border-border-subtle">
                <span>Total Bayar</span>
                <span className="font-mono tabular-nums text-lg">{formatIDR(totalAmount)}</span>
              </div>
            </div>

            {formError && (
              <p className="text-xs font-semibold text-crimson-danger bg-crimson-danger/10 p-3 rounded-lg">
                {formError}
              </p>
            )}

            {!isAuthenticated && (
              <div className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-2 text-xs">
                <p className="text-on-surface font-semibold">
                  Masuk akun diperlukan untuk menyimpan pesanan ke Supabase.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="self-start px-3 py-1.5 rounded-lg bg-primary text-on-primary font-display text-[11px] font-bold uppercase tracking-wider"
                >
                  Masuk / Daftar Sekarang
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submittingOrder}
              className="w-full h-12 rounded-xl bg-volt-accent text-primary font-display text-sm font-bold flex items-center justify-center gap-2 hover:brightness-95 active:scale-[0.98] disabled:opacity-50 transition-all shadow-sm"
            >
              <span>{submittingOrder ? 'Memproses Pesanan...' : 'Bayar Sekarang'}</span>
            </button>

            <div className="flex items-center gap-2 text-xs text-on-surface-variant">
              <ShieldCheck className="w-4 h-4 text-secondary shrink-0" />
              <span>Gratis tukar size dalam 7 hari.</span>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
