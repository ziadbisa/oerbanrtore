import { useEffect, useState } from 'react';
import { CATALOG_PRODUCTS } from './data/catalog';
import {
  ActiveTab,
  BuyerProfile,
  CartItem,
  CheckoutMode,
  GarmentSize,
  OrderReceipt,
  Product,
  UtilityModalType,
} from './types';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { LookbookView } from './components/LookbookView';
import { KoleksiView } from './components/KoleksiView';
import { GarmentView } from './components/GarmentView';
import { CartView } from './components/CartView';
import { CheckoutView } from './components/CheckoutView';
import { UtilityModals } from './components/UtilityModals';

const DEFAULT_CART: CartItem[] = [
  { productId: 'boxy-tee-charcoal', size: 'L', quantity: 1, selected: false },
  { productId: 'utility-jacket-stone', size: 'M', quantity: 1, selected: false },
];

const SAVED_ADDRESS_KEY = 'oerbanstore_saved_address_v1';
const LEGACY_ADDRESS_KEY = 'urbanstore_saved_address_v1';

interface NavSnapshot {
  tab: ActiveTab;
  koleksiSubView: 'grid' | 'detail';
  product: Product;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('lookbook');
  const [koleksiSubView, setKoleksiSubView] = useState<'grid' | 'detail'>('grid');
  const [selectedProduct, setSelectedProduct] = useState<Product>(CATALOG_PRODUCTS[0]);
  const [selectedSize, setSelectedSize] = useState<GarmentSize>('L');
  const [navHistory, setNavHistory] = useState<NavSnapshot[]>([]);
  const [activeModal, setActiveModal] = useState<UtilityModalType>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [checkoutMode, setCheckoutMode] = useState<CheckoutMode>('cart');
  const [directBuyItem, setDirectBuyItem] = useState<CartItem | null>(null);

  const [buyerProfile, setBuyerProfile] = useState<BuyerProfile | null>(() => {
    try {
      const raw =
        localStorage.getItem(SAVED_ADDRESS_KEY) || localStorage.getItem(LEGACY_ADDRESS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.customerName && parsed.address) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved =
        localStorage.getItem('oerbanstore_cart_v1') || localStorage.getItem('urbanstore_cart_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => ({
            ...item,
            selected: typeof item.selected === 'boolean' ? item.selected : false,
          }));
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_CART;
  });

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const saved =
        localStorage.getItem('oerbanstore_wishlist_v1') ||
        localStorage.getItem('urbanstore_wishlist_v1');
      return saved ? JSON.parse(saved) : ['boxy-tee-charcoal'];
    } catch {
      return ['boxy-tee-charcoal'];
    }
  });

  const [restockAlertIds, setRestockAlertIds] = useState<string[]>(() => {
    try {
      const saved =
        localStorage.getItem('oerbanstore_restock_v1') ||
        localStorage.getItem('urbanstore_restock_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [promoCode, setPromoCode] = useState<string>('');
  const [latestOrder, setLatestOrder] = useState<OrderReceipt | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('oerbanstore_cart_v1', JSON.stringify(cartItems));
    } catch {
      // ignore storage errors
    }
  }, [cartItems]);

  useEffect(() => {
    try {
      localStorage.setItem('oerbanstore_wishlist_v1', JSON.stringify(wishlistIds));
    } catch {
      // ignore storage errors
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      localStorage.setItem('oerbanstore_restock_v1', JSON.stringify(restockAlertIds));
    } catch {
      // ignore storage errors
    }
  }, [restockAlertIds]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const pushHistory = (nextTab: ActiveTab, nextSubView: 'grid' | 'detail', nextProduct: Product) => {
    if (
      activeTab === nextTab &&
      koleksiSubView === nextSubView &&
      selectedProduct.id === nextProduct.id
    ) {
      return;
    }
    setNavHistory((prev) => [
      ...prev.slice(-19),
      { tab: activeTab, koleksiSubView, product: selectedProduct },
    ]);
  };

  const handleBack = () => {
    if (navHistory.length > 0) {
      const prevSnapshot = navHistory[navHistory.length - 1];
      setNavHistory((prev) => prev.slice(0, -1));
      setActiveTab(prevSnapshot.tab);
      setKoleksiSubView(prevSnapshot.koleksiSubView);
      setSelectedProduct(prevSnapshot.product);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (activeTab === 'pay') {
      if (checkoutMode === 'direct') {
        setKoleksiSubView('detail');
        setActiveTab('garment');
      } else {
        setActiveTab('cart');
      }
    } else if (activeTab === 'cart') {
      setActiveTab('lookbook');
    } else if (activeTab === 'garment' && koleksiSubView === 'detail') {
      setKoleksiSubView('grid');
    } else {
      setActiveTab('lookbook');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveBuyerProfile = (profile: BuyerProfile) => {
    setBuyerProfile(profile);
    try {
      localStorage.setItem(SAVED_ADDRESS_KEY, JSON.stringify(profile));
    } catch {
      // ignore storage errors
    }
    showToast('Data pembeli & alamat berhasil disimpan.');
  };

  const handleSelectTab = (tab: ActiveTab) => {
    const nextSubView = tab === 'garment' ? 'grid' : koleksiSubView;
    pushHistory(tab, nextSubView, selectedProduct);
    if (tab === 'garment') {
      setKoleksiSubView('grid');
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCartPage = () => {
    pushHistory('cart', koleksiSubView, selectedProduct);
    setActiveTab('cart');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSizeCheck = () => {
    if (activeTab !== 'lookbook') {
      pushHistory('lookbook', koleksiSubView, selectedProduct);
      setActiveTab('lookbook');
      window.setTimeout(() => {
        document.getElementById('size-spotlight')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return;
    }
    document.getElementById('size-spotlight')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleInspectProduct = (product: Product, preferredSize?: GarmentSize) => {
    pushHistory('garment', 'detail', product);
    setSelectedProduct(product);
    if (preferredSize) {
      setSelectedSize(preferredSize);
    }
    setKoleksiSubView('detail');
    setActiveTab('garment');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = (product: Product, size: GarmentSize, quantity: number) => {
    if (product.soldOut) return;
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.size === size);
      if (idx > -1) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: Math.min(10, next[idx].quantity + quantity),
        };
        return next;
      }
      return [...prev, { productId: product.id, size, quantity, selected: false }];
    });
    showToast(`${product.name} (${size}) masuk ke keranjang.`);
  };

  // Direct purchase pays ONLY for this item without pulling in cart items
  const handleBuyNow = (product: Product, size: GarmentSize, quantity: number) => {
    if (product.soldOut) return;
    pushHistory('pay', koleksiSubView, selectedProduct);
    setDirectBuyItem({
      productId: product.id,
      size,
      quantity,
      selected: true,
    });
    setCheckoutMode('direct');
    setActiveTab('pay');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleSelect = (productId: string, size: GarmentSize) => {
    setCartItems((prev) =>
      prev.map((item) =>
        item.productId === productId && item.size === size
          ? { ...item, selected: !item.selected }
          : item
      )
    );
  };

  const handleToggleSelectAll = () => {
    setCartItems((prev) => {
      const allChecked = prev.length > 0 && prev.every((item) => item.selected);
      return prev.map((item) => ({ ...item, selected: !allChecked }));
    });
  };

  const handleUpdateQuantity = (productId: string, size: GarmentSize, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.productId === productId && item.size === size) {
            return { ...item, quantity: item.quantity + delta };
          }
          return item;
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (productId: string, size: GarmentSize) => {
    setCartItems((prev) =>
      prev.filter((item) => !(item.productId === productId && item.size === size))
    );
    showToast('Item dihapus dari keranjang.');
  };

  const handleProceedFromCartToPay = () => {
    pushHistory('pay', koleksiSubView, selectedProduct);
    setCheckoutMode('cart');
    setDirectBuyItem(null);
    setActiveTab('pay');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      showToast(exists ? 'Dihapus dari daftar simpan.' : 'Disimpan ke daftar favorit.');
      return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
    });
  };

  const handleToggleRestockAlert = (productId: string) => {
    setRestockAlertIds((prev) => {
      const exists = prev.includes(productId);
      showToast(
        exists
          ? 'Pengingat stok dinonaktifkan.'
          : 'Notifikasi saat stok tersedia kembali diaktifkan.'
      );
      return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
    });
  };

  const handleCompleteOrder = (
    receipt: OrderReceipt,
    meta: { mode: CheckoutMode; paidCartKeys: string[] }
  ) => {
    setLatestOrder(receipt);
    if (meta.paidCartKeys.length > 0) {
      setCartItems((prev) =>
        prev.filter((item) => !meta.paidCartKeys.includes(`${item.productId}::${item.size}`))
      );
    }
    setDirectBuyItem(null);
    setCheckoutMode('cart');
    setPromoCode('');
    showToast(`Pesanan #${receipt.orderNumber} berhasil dikonfirmasi.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        cartCount={cartCount}
        onOpenCartDrawer={handleOpenCartPage}
        onOpenSearch={() => setActiveModal('search')}
        onOpenProfile={() => setActiveModal('profile')}
        onOpenSizeCheck={handleOpenSizeCheck}
      />

      <main className="flex-1 flex flex-col w-full pt-16 pb-20 md:pb-8">
        {activeTab === 'lookbook' && (
          <LookbookView
            selectedSize={selectedSize}
            onSelectSize={setSelectedSize}
            wishlistIds={wishlistIds}
            onToggleWishlist={handleToggleWishlist}
            restockAlertIds={restockAlertIds}
            onToggleRestockAlert={handleToggleRestockAlert}
            onInspectProduct={handleInspectProduct}
            onQuickAdd={(product, size) => handleAddToCart(product, size, 1)}
            onOpenModal={setActiveModal}
            onNotify={showToast}
          />
        )}

        {activeTab === 'garment' && koleksiSubView === 'grid' && (
          <KoleksiView
            selectedSize={selectedSize}
            wishlistIds={wishlistIds}
            onToggleWishlist={handleToggleWishlist}
            restockAlertIds={restockAlertIds}
            onToggleRestockAlert={handleToggleRestockAlert}
            onInspectProduct={handleInspectProduct}
            onQuickAdd={(product, size) => handleAddToCart(product, size, 1)}
            onBack={handleBack}
          />
        )}

        {activeTab === 'garment' && koleksiSubView === 'detail' && (
          <GarmentView
            product={selectedProduct}
            selectedSize={selectedSize}
            onSelectProduct={setSelectedProduct}
            onSelectSize={setSelectedSize}
            wishlistIds={wishlistIds}
            onToggleWishlist={handleToggleWishlist}
            restockAlertIds={restockAlertIds}
            onToggleRestockAlert={handleToggleRestockAlert}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onBackToLookbook={handleBack}
          />
        )}

        {activeTab === 'cart' && (
          <CartView
            items={cartItems}
            promoCode={promoCode}
            onApplyPromoCode={setPromoCode}
            onToggleSelect={handleToggleSelect}
            onToggleSelectAll={handleToggleSelectAll}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveItem}
            onProceedToPay={handleProceedFromCartToPay}
            onBrowseCatalog={() => handleSelectTab('garment')}
            onBack={handleBack}
          />
        )}

        {activeTab === 'pay' && (
          <CheckoutView
            checkoutMode={checkoutMode}
            directBuyItem={directBuyItem}
            cartItems={cartItems}
            promoCode={promoCode}
            latestOrder={latestOrder}
            buyerProfile={buyerProfile}
            onSaveBuyerProfile={handleSaveBuyerProfile}
            onToggleCartItemSelect={handleToggleSelect}
            onCompleteOrder={handleCompleteOrder}
            onBackToCatalog={() => handleSelectTab('lookbook')}
            onBack={handleBack}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />

      <UtilityModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        onSelectProduct={(p) => handleInspectProduct(p)}
        latestOrder={latestOrder}
        buyerProfile={buyerProfile}
        onSaveBuyerProfile={handleSaveBuyerProfile}
      />

      {/* Non-intrusive Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-primary text-surface-white font-sans text-xs font-medium shadow-xl border border-white/10 whitespace-nowrap max-w-[90vw] truncate"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
