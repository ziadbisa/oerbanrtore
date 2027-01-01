import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ShoppingBag } from 'lucide-react';
import {
  CheckoutAddressSection,
  type CheckoutInvalidField,
} from '../components/checkout/CheckoutAddressSection';
import { CheckoutOrderSummary } from '../components/checkout/CheckoutOrderSummary';
import { CheckoutPaymentSection } from '../components/checkout/CheckoutPaymentSection';
import { CheckoutShippingSection } from '../components/checkout/CheckoutShippingSection';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import {
  attachOrderAttributionRpc,
  clearLpAttribution,
  loadLpAttribution,
  trackLpFunnelEvent,
} from '../services/growthApi';
import { fetchShippingRatesApi } from '../services/opsClient';
import { validatePromoViaRpc } from '../services/supabaseApi';
import type {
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
import {
  type LiveCourierRateOption,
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
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('bca_va');
  const orderSettings = storeSettings.orders;
  const operationalStatus = storeSettings.storefront.operationalStatus;
  const isStoreClosedForOrders = operationalStatus !== 'open';
  const [remotePromoDiscount, setRemotePromoDiscount] = useState<number | null>(null);
  const [promoNotice, setPromoNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<CheckoutInvalidField>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [liveCourierRates, setLiveCourierRates] = useState<LiveCourierRateOption[]>([]);
  const [biteshipConfigured, setBiteshipConfigured] = useState(false);
  const [showCartPicker, setShowCartPicker] = useState(false);
  const [directAddedCartKeys, setDirectAddedCartKeys] = useState<string[]>([]);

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
    enabledPaymentMethods.length > 0
      ? enabledPaymentMethods
      : DEFAULT_ADMIN_SETTINGS.orders.paymentMethods;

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
    if (
      !regionalQuote.instantAvailable &&
      shippingMethod === 'instant' &&
      orderSettings.regulerEnabled
    ) {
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
  const effectiveShippingMethod: ShippingMethodId =
    shippingMethod === 'instant' && regionalQuote.instantAvailable ? 'instant' : 'reguler';
  const shippingCost =
    effectiveShippingMethod === 'instant'
      ? regionalQuote.instantCost
      : regionalQuote.regulerCost;
  const totalAmount = Math.max(0, subtotal - discount) + shippingCost;
  const paymentDeadlineLabel =
    orderSettings.paymentDeadlineMinutes >= 60 && orderSettings.paymentDeadlineMinutes % 60 === 0
      ? `${orderSettings.paymentDeadlineMinutes / 60} jam`
      : `${orderSettings.paymentDeadlineMinutes} menit`;

  const resolveInvalidField = (errorText: string): CheckoutInvalidField => {
    if (!customerName.trim()) return 'customerName';
    if (!phone.trim() || errorText.includes('WhatsApp')) return 'phone';
    if (!address.trim()) return 'address';
    return null;
  };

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
      setInvalidField(resolveInvalidField(result.error));
      setFormError(result.error);
      return;
    }
    const saved = await saveAddress({
      id: selectedAddressId || undefined,
      label: savedAddresses.find((a) => a.id === selectedAddressId)?.label || 'Alamat Utama',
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
      setInvalidField(resolveInvalidField(result.error));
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
        const lpAttr = loadLpAttribution();
        if (lpAttr && receipt.id) {
          void attachOrderAttributionRpc({
            orderId: receipt.id,
            landingPageSlug: lpAttr.landingPageSlug,
            utmSource: lpAttr.utmSource,
            utmCampaign: lpAttr.utmCampaign,
          });
          trackLpFunnelEvent({
            landingPageSlug: lpAttr.landingPageSlug,
            eventName: 'purchase',
            utmSource: lpAttr.utmSource,
            utmCampaign: lpAttr.utmCampaign,
          });
          clearLpAttribution();
        }
        const nextUrl = orderSettings.paymentGatewayEnabled
          ? `/pesanan/${receipt.orderNumber}?autopay=1`
          : `/pesanan/${receipt.orderNumber}`;
        navigate(nextUrl, { replace: true });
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
            <ShoppingBag className="w-6 h-6" aria-hidden="true" />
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
      <form onSubmit={handleSubmitOrder} className="max-w-6xl mx-auto flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/keranjang')}
            aria-label="Kembali ke keranjang"
            className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
              Checkout Pengiriman &amp; Pembayaran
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
          <div className="lg:col-span-7 flex flex-col gap-6">
            <CheckoutAddressSection
              savedAddresses={savedAddresses}
              selectedAddressId={selectedAddressId}
              activeInitialAddress={activeInitialAddress}
              buyerProfile={buyerProfile}
              isEditingAddress={isEditingAddress}
              customerName={customerName}
              phone={phone}
              address={address}
              province={province}
              city={city}
              district={district}
              postalCode={postalCode}
              notes={notes}
              invalidField={invalidField}
              nameInputRef={nameInputRef}
              phoneInputRef={phoneInputRef}
              addressInputRef={addressInputRef}
              onSelectSavedAddress={(id) => {
                setSelectedAddressId(id);
                setIsEditingAddress(false);
              }}
              onStartEditing={() => setIsEditingAddress(true)}
              onChangeName={(val) => {
                setCustomerName(val);
                if (invalidField === 'customerName') setInvalidField(null);
              }}
              onChangePhone={(val) => {
                setPhone(val);
                if (invalidField === 'phone') setInvalidField(null);
              }}
              onChangeRegion={(next) => {
                setProvince(next.province);
                setCity(next.city);
                setDistrict(next.district);
                setPostalCode(next.postalCode);
              }}
              onChangeAddress={(val) => {
                setAddress(val);
                if (invalidField === 'address') setInvalidField(null);
              }}
              onChangeNotes={setNotes}
              onSaveAddress={handleSaveAddress}
            />

            <CheckoutShippingSection
              regulerEnabled={orderSettings.regulerEnabled}
              instantEnabled={orderSettings.instantEnabled}
              freeShippingMinSubtotal={orderSettings.freeShippingMinSubtotal}
              effectiveShippingMethod={effectiveShippingMethod}
              regionalQuote={regionalQuote}
              postalCode={postalCode}
              biteshipConfigured={biteshipConfigured}
              liveCourierRates={liveCourierRates}
              onSelectShippingMethod={setShippingMethod}
            />

            <CheckoutPaymentSection
              methods={visiblePaymentMethods}
              selectedMethod={paymentMethod}
              paymentGatewayEnabled={orderSettings.paymentGatewayEnabled}
              paymentGatewayNote={orderSettings.paymentGatewayNote}
              onSelectPaymentMethod={setPaymentMethod}
            />
          </div>

          <CheckoutOrderSummary
            enrichedItems={enrichedItems}
            enrichedCartItems={enrichedCartItems}
            checkoutMode={checkoutMode}
            directAddedCartKeys={directAddedCartKeys}
            showCartPicker={showCartPicker}
            subtotal={subtotal}
            discount={discount}
            normalizedPromo={normalizedPromo}
            promoNotice={promoNotice}
            shippingCost={shippingCost}
            totalAmount={totalAmount}
            submittingOrder={submittingOrder}
            isStoreClosedForOrders={isStoreClosedForOrders}
            paymentGatewayEnabled={orderSettings.paymentGatewayEnabled}
            paymentDeadlineLabel={paymentDeadlineLabel}
            getItemKey={getItemKey}
            onToggleCartPicker={() => setShowCartPicker((prev) => !prev)}
            onTogglePickerItem={(item, key) => {
              if (checkoutMode === 'direct') {
                setDirectAddedCartKeys((prev) =>
                  prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
                );
              } else {
                toggleCartSelect(item.productId, item.size, item.selectedColor);
              }
            }}
          />
        </div>
      </form>
    </section>
  );
}
