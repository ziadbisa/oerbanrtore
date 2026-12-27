import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  MapPin,
  Pencil,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { IndonesianRegionFields } from '../components/IndonesianRegionFields';
import { ResilientImage } from '../components/ResilientImage';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { fetchShippingRatesApi } from '../services/opsClient';
import { validatePromoViaRpc } from '../services/supabaseApi';
import {
  BuyerProfile,
  CartItem,
  GarmentSize,
  OrderReceipt,
  PaymentMethodId,
  ShippingMethodId,
} from '../types';
import { DEFAULT_ADMIN_SETTINGS } from '../utils/adminSettings';
import {
  calculatePromoDiscount,
  validateBuyerProfileInput,
} from '../utils/checkout';
import { formatIDR } from '../utils/formatters';
import { formatVariantSizeLabel } from '../utils/productVariants';
import {
  LiveCourierRateOption,
  calculateRegionalShippingQuote,
} from '../utils/shippingZones';

const getItemKey = (productId: string, size: GarmentSize, selectedColor?: string) =>
  `${productId}::${size}::${selectedColor || ''}`;

export function CheckoutPage() {
  const navigate = useNavigate();
  const { user, isConfigured } = useAuth();
  const {
    products,
    cartItems,
    checkoutMode,
    directBuyItem,
    promoCode,
    buyerProfile,
    savedAddresses,
    defaultAddress,
    storeSettings,
    saveAddress,
    saveBuyerProfile,
    toggleCartSelect,
    submitRemoteOrder,
    completeOrder,
  } = useStore();

  const activeInitialAddress = defaultAddress || buyerProfile;
  const [selectedAddressId, setSelectedAddressId] = useState<string>(defaultAddress?.id || '');
  const [customerName, setCustomerName] = useState(activeInitialAddress?.customerName || '');
  const [phone, setPhone] = useState(activeInitialAddress?.phone || '');
  const [address, setAddress] = useState(activeInitialAddress?.address || '');
  const [province, setProvince] = useState(activeInitialAddress?.province || '');
  const [city, setCity] = useState(activeInitialAddress?.city || '');
  const [district, setDistrict] = useState(activeInitialAddress?.district || '');
  const [postalCode, setPostalCode] = useState(activeInitialAddress?.postalCode || '');
  const [notes, setNotes] = useState(activeInitialAddress?.notes || '');
  const [isEditingAddress, setIsEditingAddress] = useState(!activeInitialAddress);

  const [shippingMethod, setShippingMethod] = useState<ShippingMethodId>('reguler');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('qris');
  const orderSettings = storeSettings.orders;
  const operationalStatus = storeSettings.storefront.operationalStatus;
  const isStoreClosedForOrders = operationalStatus !== 'open';
  const [remotePromoDiscount, setRemotePromoDiscount] = useState<number | null>(null);
  const [promoNotice, setPromoNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<'customerName' | 'phone' | 'address' | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const formErrorRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const addressInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!formError) return;
    if (isEditingAddress) {
      if (invalidField === 'customerName') {
        nameInputRef.current?.focus();
        return;
      }
      if (invalidField === 'phone') {
        phoneInputRef.current?.focus();
        return;
      }
      if (invalidField === 'address') {
        addressInputRef.current?.focus();
        return;
      }
    }
    formErrorRef.current?.focus();
  }, [formError, invalidField, isEditingAddress]);
  const [liveCourierRates, setLiveCourierRates] = useState<LiveCourierRateOption[]>([]);
  const [biteshipConfigured, setBiteshipConfigured] = useState(false);

  const [showCartPicker, setShowCartPicker] = useState(false);
  const [directAddedCartKeys, setDirectAddedCartKeys] = useState<string[]>([]);

  useEffect(() => {
    const enabledPayments = orderSettings.paymentMethods.filter((pm) => pm.enabled);
    if (enabledPayments.length > 0) {
      setPaymentMethod((curr) =>
        enabledPayments.some((pm) => pm.id === curr) ? curr : enabledPayments[0].id
      );
    }
    if (!orderSettings.regulerEnabled && orderSettings.instantEnabled) {
      setShippingMethod('instant');
    } else if (!orderSettings.instantEnabled && orderSettings.regulerEnabled) {
      setShippingMethod('reguler');
    }
  }, [orderSettings]);

  useEffect(() => {
    const target =
      savedAddresses.find((a) => a.id === selectedAddressId) || defaultAddress || buyerProfile;
    if (defaultAddress && !selectedAddressId) {
      setSelectedAddressId(defaultAddress.id);
    }
    setCustomerName(target?.customerName || '');
    setPhone(target?.phone || '');
    setAddress(target?.address || '');
    setProvince(target?.province || '');
    setCity(target?.city || '');
    setDistrict(target?.district || '');
    setPostalCode(target?.postalCode || '');
    setNotes(target?.notes || '');
    if (target && !target.address) {
      setIsEditingAddress(true);
    }
  }, [buyerProfile, defaultAddress, savedAddresses, selectedAddressId]);

  const directAddedCartItems = cartItems.filter((item) => {
    const prod = products.find((p) => p.id === item.productId);
    const key = getItemKey(item.productId, item.size, item.selectedColor || prod?.colorway);
    return directAddedCartKeys.includes(key);
  });

  const checkedCartItems = cartItems.filter((c) => c.selected);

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

  const enabledPaymentMethods = orderSettings.paymentMethods.filter((pm) => pm.enabled);
  const visiblePaymentMethods =
    enabledPaymentMethods.length > 0 ? enabledPaymentMethods : DEFAULT_ADMIN_SETTINGS.orders.paymentMethods;

  const subtotal = enrichedItems.reduce((s, i) => s + i.product.price * i.quantity, 0);
  const totalUnitCount = enrichedItems.reduce((s, i) => s + i.quantity, 0);
  const normalizedPromo = promoCode.trim().toUpperCase();

  const regionalQuote = calculateRegionalShippingQuote({
    province,
    city,
    subtotal,
    itemCount: totalUnitCount,
    regulerBaseCost: orderSettings.regulerCost,
    instantBaseCost: orderSettings.instantCost,
    freeShippingMinSubtotal: orderSettings.freeShippingMinSubtotal,
  });

  useEffect(() => {
    if (!regionalQuote.instantAvailable && shippingMethod === 'instant' && orderSettings.regulerEnabled) {
      setShippingMethod('reguler');
    }
  }, [regionalQuote.instantAvailable, shippingMethod, orderSettings.regulerEnabled]);

  useEffect(() => {
    const cleanPostal = postalCode.trim();
    if (subtotal <= 0 || (!province.trim() && !/^\d{5}$/.test(cleanPostal))) {
      setLiveCourierRates([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      fetchShippingRatesApi({
        province,
        city,
        postalCode: cleanPostal,
        subtotal,
        itemCount: totalUnitCount,
        regulerBaseCost: orderSettings.regulerCost,
        instantBaseCost: orderSettings.instantCost,
        freeShippingMinSubtotal: orderSettings.freeShippingMinSubtotal,
      })
        .then((res) => {
          if (!active) return;
          setLiveCourierRates(res.liveRates);
          setBiteshipConfigured(res.biteshipConfigured);
        })
        .catch(() => {
          if (active) setLiveCourierRates([]);
        });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    province,
    city,
    postalCode,
    subtotal,
    totalUnitCount,
    orderSettings.regulerCost,
    orderSettings.instantCost,
    orderSettings.freeShippingMinSubtotal,
  ]);

  useEffect(() => {
    if (!isConfigured || !normalizedPromo || subtotal <= 0) {
      setRemotePromoDiscount(null);
      setPromoNotice(null);
      return;
    }
    let active = true;
    validatePromoViaRpc(normalizedPromo, subtotal)
      .then((res) => {
        if (!active) return;
        if (res.valid) {
          setRemotePromoDiscount(res.discountAmount);
          setPromoNotice(null);
        } else {
          setRemotePromoDiscount(0);
          setPromoNotice(res.message || `Kode promo ${normalizedPromo} tidak memenuhi syarat.`);
        }
      })
      .catch(() => {
        if (active) {
          setRemotePromoDiscount(0);
          setPromoNotice(null);
        }
      });
    return () => {
      active = false;
    };
  }, [isConfigured, normalizedPromo, subtotal]);

  const discount = isConfigured
    ? (remotePromoDiscount ?? 0)
    : calculatePromoDiscount(subtotal, promoCode);
  const regulerCost = regionalQuote.regulerCost;
  const effectiveShippingMethod: ShippingMethodId =
    shippingMethod === 'instant' && regionalQuote.instantAvailable ? 'instant' : 'reguler';
  const shippingCost =
    effectiveShippingMethod === 'instant' ? regionalQuote.instantCost : regulerCost;
  const totalAmount = Math.max(0, subtotal - discount) + shippingCost;
  const paymentDeadlineLabel =
    orderSettings.paymentDeadlineMinutes >= 60 && orderSettings.paymentDeadlineMinutes % 60 === 0
      ? `${orderSettings.paymentDeadlineMinutes / 60} jam`
      : `${orderSettings.paymentDeadlineMinutes} menit`;

  const handleSaveAddress = async () => {
    const result = validateBuyerProfileInput({
      customerName,
      phone,
      email: buyerProfile?.email || user?.email,
      address,
      province,
      city,
      district,
      postalCode,
    });
    if (result.valid === false) {
      if (!customerName.trim()) {
        setInvalidField('customerName');
      } else if (!phone.trim() || result.error.includes('WhatsApp')) {
        setInvalidField('phone');
      } else if (!address.trim()) {
        setInvalidField('address');
      } else {
        setInvalidField(null);
      }
      setFormError(result.error);
      return;
    }
    const saved = await saveAddress({
      id: selectedAddressId || undefined,
      label:
        savedAddresses.find((a) => a.id === selectedAddressId)?.label || 'Alamat Utama',
      ...result.profile,
      notes: notes.trim() || undefined,
      isDefault:
        savedAddresses.length === 0 ||
        Boolean(savedAddresses.find((a) => a.id === selectedAddressId)?.isDefault),
    });
    setSelectedAddressId(saved.id);
    setIsEditingAddress(false);
    setInvalidField(null);
    setFormError(null);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isStoreClosedForOrders) {
      setFormError(
        storeSettings.storefront.maintenanceMessage ||
          'Toko sedang tidak menerima pesanan baru untuk sementara.'
      );
      return;
    }
    const result = validateBuyerProfileInput({
      customerName,
      phone,
      email: buyerProfile?.email || user?.email,
      address,
      province,
      city,
      district,
      postalCode,
    });
    if (result.valid === false) {
      if (!customerName.trim()) {
        setInvalidField('customerName');
      } else if (!phone.trim() || result.error.includes('WhatsApp')) {
        setInvalidField('phone');
      } else if (!address.trim()) {
        setInvalidField('address');
      } else {
        setInvalidField(null);
      }
      setFormError(result.error);
      setIsEditingAddress(true);
      return;
    }
    if (enrichedItems.length === 0) {
      setInvalidField(null);
      setFormError('Pilih minimal 1 item untuk dibayar.');
      return;
    }
    setInvalidField(null);
    setFormError(null);

    const currentAddress: BuyerProfile = {
      ...buyerProfile,
      ...result.profile,
      notes: notes.trim() || undefined,
    };
    await saveBuyerProfile(currentAddress);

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

    if (isConfigured) {
      if (!user) {
        setFormError('Sesi login Anda berakhir. Silakan masuk kembali untuk membuat pesanan.');
        navigate('/login?redirect=/checkout', { replace: true });
        return;
      }
      setSubmittingOrder(true);
      try {
        const receipt = await submitRemoteOrder({
          profile: currentAddress,
          paymentMethod,
          shippingMethod: effectiveShippingMethod,
          promoCode,
          items: enrichedItems.map((i) => ({
            productId: i.product.id,
            size: i.size,
            variantColor: i.selectedColor || i.product.colorway,
            quantity: i.quantity,
          })),
          clearCartKeys: paidCartKeys,
        });
        completeOrder(receipt, { mode: checkoutMode, paidCartKeys });
        navigate(`/pesanan/${receipt.orderNumber}`, { replace: true });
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
      shippingMethod: effectiveShippingMethod,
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
      paymentStatus: 'unpaid',
    };

    completeOrder(receipt, { mode: checkoutMode, paidCartKeys });
    navigate(`/pesanan/${receipt.orderNumber}`, { replace: true });
  };

  if (enrichedItems.length === 0) {
    return (
      <section className="w-full px-4 sm:px-6 lg:px-10 py-14 bg-surface">
        <div className="max-w-lg mx-auto bg-surface-white rounded-3xl p-8 text-center border border-border-subtle/60 flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-surface-container flex items-center justify-center text-on-surface">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-on-surface">
              Tidak Ada Item Siap Checkout
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Centang produk di keranjang Anda atau pilih Beli Langsung dari halaman produk.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to="/keranjang"
              className="h-11 px-5 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider inline-flex items-center"
            >
              Ke Keranjang
            </Link>
            <Link
              to="/koleksi"
              className="h-11 px-5 rounded-xl border border-border-subtle font-display text-xs font-bold uppercase tracking-wider text-on-surface inline-flex items-center"
            >
              Jelajah Koleksi
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <form
        onSubmit={handleSubmitOrder}
        className="max-w-6xl mx-auto flex flex-col gap-6"
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/keranjang')}
            aria-label="Kembali ke keranjang"
            className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
              Checkout Pengiriman & Pembayaran
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Lengkapi alamat pengiriman dan pilih metode pembayaran sebelum batas waktu{' '}
              {paymentDeadlineLabel} dimulai.
            </p>
          </div>
        </div>
        <SeoHead title="Checkout — OerbanStore" noindex />

        {isStoreClosedForOrders && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-950 text-xs sm:text-sm font-medium flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="font-display uppercase tracking-wider mr-1">
                {operationalStatus === 'maintenance'
                  ? 'Mode Maintenance:'
                  : 'Checkout Ditutup Sementara:'}
              </strong>
              {storeSettings.storefront.maintenanceMessage}
            </span>
          </div>
        )}

        {formError && (
          <div
            id="checkout-form-error"
            ref={formErrorRef}
            tabIndex={-1}
            role="alert"
            className="p-4 rounded-xl bg-crimson-danger/10 border border-crimson-danger/30 text-crimson-danger text-xs sm:text-sm font-semibold outline-none focus:ring-2 focus:ring-crimson-danger/40"
          >
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Address + Shipping + Payment */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            {/* Step 1: Alamat Pengiriman */}
            <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-on-surface" />
                  <h2 className="font-display text-base font-bold text-on-surface">
                    1. Alamat Pengiriman
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    to="/settings/alamat"
                    className="text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:underline"
                  >
                    Kelola Alamat
                  </Link>
                  {!isEditingAddress && (
                    <button
                      type="button"
                      onClick={() => setIsEditingAddress(true)}
                      className="text-xs font-semibold text-on-surface hover:underline inline-flex items-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Ubah Alamat
                    </button>
                  )}
                </div>
              </div>

              {savedAddresses.length > 0 && (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Pilih alamat tersimpan">
                  {savedAddresses.map((addr) => {
                    const isSelected = addr.id === selectedAddressId;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedAddressId(addr.id);
                          setIsEditingAddress(false);
                        }}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors inline-flex items-center gap-1.5 ${
                          isSelected
                            ? 'border-primary bg-primary text-white'
                            : 'border-border-subtle bg-surface-container-low text-on-surface hover:border-border-strong'
                        }`}
                      >
                        <span>{addr.label}</span>
                        {addr.isDefault && (
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded ${
                              isSelected
                                ? 'bg-volt-accent text-primary'
                                : 'bg-emerald-primary/15 text-emerald-primary'
                            }`}
                          >
                            Utama
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {!isEditingAddress && (activeInitialAddress || buyerProfile) ? (
                <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle/60 text-xs sm:text-sm text-on-surface-variant flex flex-col gap-1">
                  <div className="font-bold text-on-surface">
                    {customerName} · {phone}
                  </div>
                  <div>
                    {address}, Kec. {district}, {city}, {province} {postalCode}
                  </div>
                  {notes && <div className="text-xs text-text-muted">Catatan: {notes}</div>}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                        Nama Penerima
                      </span>
                      <input
                        ref={nameInputRef}
                        type="text"
                        autoComplete="name"
                        value={customerName}
                        onChange={(e) => {
                          setCustomerName(e.target.value);
                          if (invalidField === 'customerName') setInvalidField(null);
                        }}
                        aria-invalid={invalidField === 'customerName' ? 'true' : undefined}
                        aria-describedby={invalidField === 'customerName' ? 'checkout-form-error' : undefined}
                        placeholder="Nama Lengkap Penerima"
                        className={`h-11 px-3.5 rounded-xl bg-surface-container-low border text-sm ${
                          invalidField === 'customerName' ? 'border-crimson-danger' : 'border-border-subtle'
                        }`}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                        No. WhatsApp
                      </span>
                      <input
                        ref={phoneInputRef}
                        type="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (invalidField === 'phone') setInvalidField(null);
                        }}
                        aria-invalid={invalidField === 'phone' ? 'true' : undefined}
                        aria-describedby={invalidField === 'phone' ? 'checkout-form-error' : undefined}
                        placeholder="No. WhatsApp (08xxxxxxxx)"
                        className={`h-11 px-3.5 rounded-xl bg-surface-container-low border text-sm ${
                          invalidField === 'phone' ? 'border-crimson-danger' : 'border-border-subtle'
                        }`}
                      />
                    </label>
                  </div>
                  <IndonesianRegionFields
                    province={province}
                    city={city}
                    district={district}
                    postalCode={postalCode}
                    onChange={(next) => {
                      setProvince(next.province);
                      setCity(next.city);
                      setDistrict(next.district);
                      setPostalCode(next.postalCode);
                    }}
                  />
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Alamat Lengkap
                    </span>
                    <textarea
                      ref={addressInputRef}
                      rows={2}
                      autoComplete="street-address"
                      value={address}
                      onChange={(e) => {
                        setAddress(e.target.value);
                        if (invalidField === 'address') setInvalidField(null);
                      }}
                      aria-invalid={invalidField === 'address' ? 'true' : undefined}
                      aria-describedby={invalidField === 'address' ? 'checkout-form-error' : undefined}
                      placeholder="Alamat lengkap (nama jalan, no rumah, gedung/apartemen)"
                      className={`p-3.5 rounded-xl bg-surface-container-low border text-sm resize-none ${
                        invalidField === 'address' ? 'border-crimson-danger' : 'border-border-subtle'
                      }`}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Catatan Kurir (Opsional)
                    </span>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Catatan pengiriman untuk kurir (opsional)"
                      className="h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
                    />
                  </label>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveAddress}
                      className="h-9 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider"
                    >
                      Simpan Alamat
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Pengiriman */}
            <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-on-surface" />
                  <h2 className="font-display text-base font-bold text-on-surface">
                    2. Metode Pengiriman
                  </h2>
                </div>
                <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-surface-container text-on-surface-variant">
                  Zona: {regionalQuote.zoneLabel} · {regionalQuote.billableKg} kg
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="group" aria-label="Pilih metode pengiriman">
                {orderSettings.regulerEnabled && (
                  <button
                    type="button"
                    aria-pressed={effectiveShippingMethod === 'reguler'}
                    onClick={() => setShippingMethod('reguler')}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      effectiveShippingMethod === 'reguler'
                        ? 'border-primary bg-primary/[0.04]'
                        : 'border-border-subtle hover:border-border-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-on-surface">
                        Reguler Nasional
                      </span>
                      <span className="font-mono text-xs font-bold text-emerald-primary">
                        {regulerCost === 0 ? 'GRATIS' : formatIDR(regulerCost)}
                      </span>
                    </div>
                    <p className="text-xs text-on-surface-variant mt-1">
                      Estimasi tiba {regionalQuote.estimatedDays} (Zona {regionalQuote.zoneLabel}).
                    </p>
                    {regionalQuote.freeShippingSubsidy > 0 && regulerCost > 0 && (
                      <p className="text-[11px] font-semibold text-emerald-primary mt-1">
                        Termasuk subsidi ongkir -{formatIDR(regionalQuote.freeShippingSubsidy)} (tarif awal{' '}
                        {formatIDR(regionalQuote.rawRegulerCost)}).
                      </p>
                    )}
                    {regionalQuote.freeShippingSubsidy === 0 && (
                      <p className="text-[11px] text-text-muted mt-1">
                        Gratis / subsidi ongkir mulai belanja{' '}
                        {formatIDR(orderSettings.freeShippingMinSubtotal)}.
                      </p>
                    )}
                  </button>
                )}

                {orderSettings.instantEnabled && (
                  <button
                    type="button"
                    disabled={!regionalQuote.instantAvailable}
                    aria-pressed={effectiveShippingMethod === 'instant'}
                    onClick={() => {
                      if (regionalQuote.instantAvailable) setShippingMethod('instant');
                    }}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      !regionalQuote.instantAvailable
                        ? 'border-border-subtle bg-surface-container-low/60 opacity-60 cursor-not-allowed'
                        : effectiveShippingMethod === 'instant'
                          ? 'border-primary bg-primary/[0.04]'
                          : 'border-border-subtle hover:border-border-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-on-surface">
                        Instant Same-Day
                      </span>
                      <span className="font-mono text-xs font-bold text-on-surface">
                        {regionalQuote.instantAvailable
                          ? formatIDR(regionalQuote.instantCost)
                          : 'Jabodetabek'}
                      </span>
                    </div>
                    <p className="text-xs text-on-surface-variant mt-1">
                      {regionalQuote.instantAvailable
                        ? 'Prioritas kirim hari ini dari gudang Jakarta.'
                        : regionalQuote.instantUnavailableReason}
                    </p>
                  </button>
                )}
              </div>

              {biteshipConfigured && liveCourierRates.length > 0 && (
                <div className="p-3 rounded-xl bg-surface-container-low border border-border-subtle/70 flex flex-col gap-1.5">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Referensi Tarif Kurir Live (Biteship · Kode Pos {postalCode})
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {liveCourierRates.slice(0, 4).map((rate) => (
                      <div
                        key={`${rate.courierCode}-${rate.serviceName}`}
                        className="flex items-center justify-between text-[11px] bg-surface-white px-2.5 py-1.5 rounded-lg border border-border-subtle/50"
                      >
                        <span className="font-semibold text-on-surface truncate pr-2">
                          {rate.courierName} {rate.serviceName} ({rate.estimatedDays})
                        </span>
                        <span className="font-mono font-bold text-on-surface shrink-0">
                          {formatIDR(rate.price)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Step 3: Pembayaran */}
            <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-on-surface" />
                <h2 className="font-display text-base font-bold text-on-surface">
                  3. Metode Pembayaran
                </h2>
              </div>

              <div className="flex flex-col gap-2" role="group" aria-label="Pilih metode pembayaran">
                {visiblePaymentMethods.map((pm) => {
                  const selected = paymentMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all ${
                        selected
                          ? 'border-primary bg-primary/[0.04]'
                          : 'border-border-subtle hover:border-border-strong'
                      }`}
                    >
                      <div>
                        <span className="font-display text-sm font-bold text-on-surface block">
                          {pm.label}
                        </span>
                        <span className="text-xs text-on-surface-variant">{pm.note}</span>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                          selected
                            ? 'bg-primary border-primary text-white'
                            : 'border-border-strong'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Order Summary */}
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
                  onClick={() => setShowCartPicker((prev) => !prev)}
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
                      onClick={() => {
                        if (checkoutMode === 'direct') {
                          setDirectAddedCartKeys((prev) =>
                            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
                          );
                        } else {
                          toggleCartSelect(c.productId, c.size, c.selectedColor);
                        }
                      }}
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
                <span className="font-mono font-semibold text-on-surface">
                  {formatIDR(subtotal)}
                </span>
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
              Setelah pesanan dibuat, halaman pembayaran Midtrans &amp; alternatif transfer akan
              terbuka dengan batas waktu {paymentDeadlineLabel}. Dengan melanjutkan, Anda menyetujui{' '}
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
        </div>
      </form>
    </section>
  );
}
