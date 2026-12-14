import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { CATALOG_PRODUCTS } from './data/catalog';
import { useAuth } from './context/AuthContext';
import {
  createOrderViaRpc,
  expireOverdueOrderRpc,
  fetchCatalogProducts,
  fetchUserCart,
  fetchUserOrders,
  fetchUserRestockAlerts,
  fetchUserWishlists,
  removeCartItemDb,
  saveUserBuyerProfile,
  setAllCartSelectedDb,
  toggleRestockAlertDb,
  toggleWishlistDb,
  trackOrderByNumberDb,
  upsertCartItemDb,
  validatePromoViaRpc,
} from './services/supabaseApi';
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
import { UtilityModals } from './components/UtilityModals';

const KoleksiView = lazy(() =>
  import('./components/KoleksiView').then((m) => ({ default: m.KoleksiView }))
);
const GarmentView = lazy(() =>
  import('./components/GarmentView').then((m) => ({ default: m.GarmentView }))
);
const CartView = lazy(() =>
  import('./components/CartView').then((m) => ({ default: m.CartView }))
);
const CheckoutView = lazy(() =>
  import('./components/CheckoutView').then((m) => ({ default: m.CheckoutView }))
);
const AuthView = lazy(() =>
  import('./components/AuthView').then((m) => ({ default: m.AuthView }))
);
const OrdersView = lazy(() =>
  import('./components/OrdersView').then((m) => ({ default: m.OrdersView }))
);
const AdminView = lazy(() =>
  import('./components/AdminView').then((m) => ({ default: m.AdminView }))
);

const SAVED_ADDRESS_KEY = 'oerbanstore_saved_address_v1';
const LEGACY_ADDRESS_KEY = 'urbanstore_saved_address_v1';
const LATEST_ORDER_KEY = 'oerbanstore_latest_order_v1';
const VALID_SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL'];

function getActiveTabFromPath(pathname: string): ActiveTab {
  if (pathname.startsWith('/koleksi') || pathname.startsWith('/produk')) {
    return 'garment';
  }
  if (pathname.startsWith('/keranjang')) {
    return 'cart';
  }
  if (pathname.startsWith('/checkout')) {
    return 'pay';
  }
  if (pathname.startsWith('/pesanan')) {
    return 'orders';
  }
  if (pathname.startsWith('/auth')) {
    return 'auth';
  }
  if (pathname.startsWith('/admin')) {
    return 'admin';
  }
  return 'lookbook';
}

function PageFallback() {
  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-12 flex flex-col gap-6 animate-pulse">
      <div className="h-8 w-48 rounded-lg bg-surface-container" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="aspect-[3/4] rounded-xl bg-surface-container" />
        ))}
      </div>
    </div>
  );
}

interface GarmentRouteProps {
  products: Product[];
  selectedSize: GarmentSize;
  onSelectSize: (size: GarmentSize) => void;
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  restockAlertIds: string[];
  onToggleRestockAlert: (productId: string) => void;
  onAddToCart: (product: Product, size: GarmentSize, quantity: number) => void;
  onBuyNow: (product: Product, size: GarmentSize, quantity: number) => void;
  onSelectProduct: (product: Product) => void;
  onBack: () => void;
}

function GarmentRoute({
  products,
  selectedSize,
  onSelectSize,
  wishlistIds,
  onToggleWishlist,
  restockAlertIds,
  onToggleRestockAlert,
  onAddToCart,
  onBuyNow,
  onSelectProduct,
  onBack,
}: GarmentRouteProps) {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const product = products.find((p) => p.slug === slug);

  useEffect(() => {
    const sizeParam = searchParams.get('size')?.toUpperCase() as GarmentSize | undefined;
    if (sizeParam && VALID_SIZES.includes(sizeParam)) {
      onSelectSize(sizeParam);
    }
  }, [searchParams, onSelectSize]);

  if (!product) {
    return <Navigate to="/koleksi" replace />;
  }

  return (
    <GarmentView
      products={products}
      product={product}
      selectedSize={selectedSize}
      onSelectProduct={onSelectProduct}
      onSelectSize={onSelectSize}
      wishlistIds={wishlistIds}
      onToggleWishlist={onToggleWishlist}
      restockAlertIds={restockAlertIds}
      onToggleRestockAlert={onToggleRestockAlert}
      onAddToCart={onAddToCart}
      onBuyNow={onBuyNow}
      onBackToLookbook={onBack}
    />
  );
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const activeTab = getActiveTabFromPath(location.pathname);
  const { user, profile, isAdmin, refreshProfile } = useAuth();

  const [products, setProducts] = useState<Product[]>(CATALOG_PRODUCTS);
  const [catalogSource, setCatalogSource] = useState<'supabase' | 'fallback'>('fallback');

  const [selectedSize, setSelectedSize] = useState<GarmentSize>('L');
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
          return parsed
            .filter((item) => CATALOG_PRODUCTS.some((p) => p.id === item?.productId))
            .map((item) => ({
              ...item,
              selected: typeof item.selected === 'boolean' ? item.selected : true,
            }));
        }
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const saved =
        localStorage.getItem('oerbanstore_wishlist_v1') ||
        localStorage.getItem('urbanstore_wishlist_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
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
  const [userOrders, setUserOrders] = useState<OrderReceipt[]>([]);
  const [latestOrder, setLatestOrder] = useState<OrderReceipt | null>(() => {
    try {
      const saved = localStorage.getItem(LATEST_ORDER_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.orderNumber && Array.isArray(parsed.items)) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });

  const loadCatalog = useCallback(async () => {
    const res = await fetchCatalogProducts();
    setProducts(res.products);
    setCatalogSource(res.source);
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Sync user data from Supabase upon authentication
  useEffect(() => {
    if (!user) {
      setUserOrders([]);
      return;
    }

    let cancelled = false;
    (async () => {
      const [dbCart, dbWishlist, dbRestock, dbOrders] = await Promise.all([
        fetchUserCart(user.id),
        fetchUserWishlists(user.id),
        fetchUserRestockAlerts(user.id),
        fetchUserOrders(user.id),
      ]);
      if (cancelled) return;

      // Merge any guest cart items into DB cart on login
      setCartItems((localCart) => {
        if (dbCart.length === 0 && localCart.length > 0) {
          localCart.forEach((item) => {
            upsertCartItemDb(user.id, item).catch(() => {});
          });
          return localCart;
        }
        if (dbCart.length > 0) {
          return dbCart;
        }
        return localCart;
      });

      if (dbWishlist.length > 0) setWishlistIds(dbWishlist);
      if (dbRestock.length > 0) setRestockAlertIds(dbRestock);
      setUserOrders(dbOrders);
      if (dbOrders.length > 0) {
        setLatestOrder(dbOrders[0]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Sync saved buyer address from Supabase profile when loaded
  useEffect(() => {
    if (profile && profile.customerName && profile.address && profile.city && profile.postalCode && profile.phone) {
      setBuyerProfile({
        customerName: profile.customerName,
        phone: profile.phone,
        email: profile.email,
        address: profile.address,
        province: profile.province || '',
        city: profile.city,
        district: profile.district || '',
        postalCode: profile.postalCode,
        notes: profile.notes,
      });
    }
  }, [profile]);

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

  useEffect(() => {
    try {
      if (latestOrder) {
        localStorage.setItem(LATEST_ORDER_KEY, JSON.stringify(latestOrder));
      }
    } catch {
      // ignore storage errors
    }
  }, [latestOrder]);

  useEffect(() => {
    if (location.hash === '#size-spotlight') {
      const timer = window.setTimeout(() => {
        document
          .getElementById('size-spotlight')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.pathname, location.hash]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const handleBack = () => {
    if (location.key !== 'default') {
      navigate(-1);
      return;
    }

    if (location.pathname.startsWith('/checkout')) {
      if (checkoutMode === 'direct' && directBuyItem) {
        const prod = products.find((p) => p.id === directBuyItem.productId);
        navigate(prod ? `/produk/${prod.slug}` : '/koleksi');
      } else {
        navigate('/keranjang');
      }
    } else if (location.pathname.startsWith('/keranjang')) {
      navigate('/');
    } else if (location.pathname.startsWith('/produk')) {
      navigate('/koleksi');
    } else {
      navigate('/');
    }
  };

  const handleSaveBuyerProfile = async (nextProfile: BuyerProfile) => {
    setBuyerProfile(nextProfile);
    try {
      localStorage.setItem(SAVED_ADDRESS_KEY, JSON.stringify(nextProfile));
    } catch {
      // ignore storage errors
    }
    if (user) {
      try {
        await saveUserBuyerProfile(user.id, nextProfile);
        await refreshProfile();
      } catch {
        // non-blocking fallback
      }
    }
    showToast('Data pembeli & alamat berhasil disimpan.');
  };

  const handleSelectTab = (tab: ActiveTab) => {
    if (tab === 'lookbook') navigate('/');
    else if (tab === 'garment') navigate('/koleksi');
    else if (tab === 'cart') navigate('/keranjang');
    else if (tab === 'pay') navigate('/checkout');
    else if (tab === 'orders') navigate('/pesanan');
    else if (tab === 'auth') navigate('/auth');
    else if (tab === 'admin') navigate('/admin');
  };

  const handleOpenCartPage = () => {
    navigate('/keranjang');
  };

  const handleOpenSizeCheck = () => {
    if (location.pathname !== '/') {
      navigate('/#size-spotlight');
      return;
    }
    document.getElementById('size-spotlight')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleInspectProduct = (product: Product, preferredSize?: GarmentSize) => {
    if (preferredSize) {
      setSelectedSize(preferredSize);
    }
    navigate(
      preferredSize
        ? `/produk/${product.slug}?size=${preferredSize}`
        : `/produk/${product.slug}`
    );
  };

  const handleAddToCart = (
    product: Product,
    size: GarmentSize,
    quantity: number,
    selectedColor?: string
  ) => {
    if (product.soldOut) return;
    if (product.stockBySize && product.stockBySize[size] <= 0) {
      showToast(`Stok ${product.name} ukuran ${size} sedang habis.`);
      return;
    }

    const colorChoice = selectedColor || product.colorway;

    setCartItems((prev) => {
      const idx = prev.findIndex(
        (i) =>
          i.productId === product.id &&
          i.size === size &&
          (i.selectedColor || product.colorway) === colorChoice
      );
      let updatedItem: CartItem;
      let nextCart: CartItem[];

      if (idx > -1) {
        const next = [...prev];
        updatedItem = {
          ...next[idx],
          selectedColor: colorChoice,
          quantity: Math.min(10, next[idx].quantity + quantity),
          selected: true,
        };
        next[idx] = updatedItem;
        nextCart = next;
      } else {
        updatedItem = {
          productId: product.id,
          size,
          selectedColor: colorChoice,
          quantity,
          selected: true,
        };
        nextCart = [...prev, updatedItem];
      }

      if (user) {
        upsertCartItemDb(user.id, updatedItem).catch(() => {});
      }
      return nextCart;
    });
    showToast(`${product.name} (${colorChoice}, ${size}) masuk ke keranjang.`);
  };

  const handleBuyNow = (
    product: Product,
    size: GarmentSize,
    quantity: number,
    selectedColor?: string
  ) => {
    if (product.soldOut) return;
    setDirectBuyItem({
      productId: product.id,
      size,
      selectedColor: selectedColor || product.colorway,
      quantity,
      selected: true,
    });
    setCheckoutMode('direct');
    navigate('/checkout');
  };

  const handleToggleSelect = (
    productId: string,
    size: GarmentSize,
    selectedColor?: string
  ) => {
    setCartItems((prev) =>
      prev.map((item) => {
        const matchColor =
          selectedColor === undefined ||
          (item.selectedColor || products.find((p) => p.id === productId)?.colorway) ===
            selectedColor;
        if (item.productId === productId && item.size === size && matchColor) {
          const nextItem = { ...item, selected: !item.selected };
          if (user) {
            upsertCartItemDb(user.id, nextItem).catch(() => {});
          }
          return nextItem;
        }
        return item;
      })
    );
  };

  const handleToggleSelectAll = () => {
    setCartItems((prev) => {
      const allChecked = prev.length > 0 && prev.every((item) => item.selected);
      const nextSelected = !allChecked;
      if (user) {
        setAllCartSelectedDb(user.id, nextSelected).catch(() => {});
      }
      return prev.map((item) => ({ ...item, selected: nextSelected }));
    });
  };

  const handleUpdateQuantity = (
    productId: string,
    size: GarmentSize,
    delta: number,
    selectedColor?: string
  ) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          const matchColor =
            selectedColor === undefined ||
            (item.selectedColor || products.find((p) => p.id === productId)?.colorway) ===
              selectedColor;
          if (item.productId === productId && item.size === size && matchColor) {
            const nextQty = Math.min(10, item.quantity + delta);
            const updated = { ...item, quantity: nextQty };
            if (user) {
              if (nextQty <= 0) {
                removeCartItemDb(user.id, productId, size, item.selectedColor).catch(() => {});
              } else {
                upsertCartItemDb(user.id, updated).catch(() => {});
              }
            }
            return updated;
          }
          return item;
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (
    productId: string,
    size: GarmentSize,
    selectedColor?: string
  ) => {
    setCartItems((prev) =>
      prev.filter((item) => {
        const matchColor =
          selectedColor === undefined ||
          (item.selectedColor || products.find((p) => p.id === productId)?.colorway) ===
            selectedColor;
        return !(item.productId === productId && item.size === size && matchColor);
      })
    );
    if (user) {
      removeCartItemDb(user.id, productId, size, selectedColor).catch(() => {});
    }
    showToast('Item dihapus dari keranjang.');
  };

  const handleProceedFromCartToPay = () => {
    setCheckoutMode('cart');
    setDirectBuyItem(null);
    navigate('/checkout');
  };

  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      if (user) {
        toggleWishlistDb(user.id, productId, !exists).catch(() => {});
      }
      showToast(exists ? 'Dihapus dari daftar simpan.' : 'Disimpan ke daftar favorit.');
      return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
    });
  };

  const handleToggleRestockAlert = (productId: string) => {
    setRestockAlertIds((prev) => {
      const exists = prev.includes(productId);
      if (user) {
        toggleRestockAlertDb(user.id, productId, !exists).catch(() => {});
      }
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
    setUserOrders((prev) => [receipt, ...prev.filter((o) => o.orderNumber !== receipt.orderNumber)]);
    if (meta.paidCartKeys.length > 0) {
      setCartItems((prev) =>
        prev.filter((item) => {
          const itemColor =
            item.selectedColor || products.find((p) => p.id === item.productId)?.colorway || '';
          const fullKey = `${item.productId}::${item.size}::${itemColor}`;
          const shortKey = `${item.productId}::${item.size}`;
          return !meta.paidCartKeys.includes(fullKey) && !meta.paidCartKeys.includes(shortKey);
        })
      );
    }
    setDirectBuyItem(null);
    setCheckoutMode('cart');
    setPromoCode('');
    loadCatalog();
    showToast(`Pesanan #${receipt.orderNumber} berhasil dikonfirmasi.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOrderExpired = useCallback(
    async (orderId: string) => {
      const expired = await expireOverdueOrderRpc(orderId);
      if (expired) {
        setLatestOrder((prev) => (prev && prev.id === orderId ? { ...prev, status: 'expired' } : prev));
        setUserOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status: 'expired' } : o))
        );
        loadCatalog();
      }
    },
    [loadCatalog]
  );

  const handleOrderUpdated = useCallback((orderId: string, patch: Partial<OrderReceipt>) => {
    setLatestOrder((prev) => (prev && prev.id === orderId ? { ...prev, ...patch } : prev));
    setUserOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o))
    );
  }, []);

  const handleRefreshOrders = useCallback(async () => {
    if (!user) return;
    const dbOrders = await fetchUserOrders(user.id);
    setUserOrders(dbOrders);
    if (dbOrders.length > 0) {
      setLatestOrder(dbOrders[0]);
    }
  }, [user]);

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
        isAuthenticated={Boolean(user)}
        isAdmin={isAdmin}
        onOpenOrders={() => navigate('/pesanan')}
        onOpenAuth={() => navigate('/auth')}
        onOpenAdmin={() => navigate('/admin')}
      />

      <main className="flex-1 flex flex-col w-full pt-16 pb-20 md:pb-8">
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route
              path="/"
              element={
                <LookbookView
                  products={products}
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
              }
            />

            <Route
              path="/koleksi"
              element={
                <KoleksiView
                  products={products}
                  selectedSize={selectedSize}
                  wishlistIds={wishlistIds}
                  onToggleWishlist={handleToggleWishlist}
                  restockAlertIds={restockAlertIds}
                  onToggleRestockAlert={handleToggleRestockAlert}
                  onInspectProduct={handleInspectProduct}
                  onQuickAdd={(product, size) => handleAddToCart(product, size, 1)}
                  onBack={handleBack}
                />
              }
            />

            <Route
              path="/produk/:slug"
              element={
                <GarmentRoute
                  products={products}
                  selectedSize={selectedSize}
                  onSelectSize={setSelectedSize}
                  wishlistIds={wishlistIds}
                  onToggleWishlist={handleToggleWishlist}
                  restockAlertIds={restockAlertIds}
                  onToggleRestockAlert={handleToggleRestockAlert}
                  onAddToCart={handleAddToCart}
                  onBuyNow={handleBuyNow}
                  onSelectProduct={(p) => navigate(`/produk/${p.slug}`)}
                  onBack={handleBack}
                />
              }
            />

            <Route
              path="/keranjang"
              element={
                <CartView
                  products={products}
                  items={cartItems}
                  promoCode={promoCode}
                  onApplyPromoCode={setPromoCode}
                  onValidatePromo={
                    catalogSource === 'supabase' ? validatePromoViaRpc : undefined
                  }
                  onToggleSelect={handleToggleSelect}
                  onToggleSelectAll={handleToggleSelectAll}
                  onUpdateQuantity={handleUpdateQuantity}
                  onRemoveItem={handleRemoveItem}
                  onProceedToPay={handleProceedFromCartToPay}
                  onBrowseCatalog={() => navigate('/koleksi')}
                  onBack={handleBack}
                />
              }
            />

            <Route
              path="/checkout"
              element={
                <CheckoutView
                  products={products}
                  userId={user?.id}
                  isAuthenticated={Boolean(user)}
                  onRequireAuth={() => navigate('/auth', { state: { from: '/checkout' } })}
                  checkoutMode={checkoutMode}
                  directBuyItem={directBuyItem}
                  cartItems={cartItems}
                  promoCode={promoCode}
                  latestOrder={latestOrder}
                  buyerProfile={buyerProfile}
                  onSaveBuyerProfile={handleSaveBuyerProfile}
                  onToggleCartItemSelect={handleToggleSelect}
                  onOrderExpired={handleOrderExpired}
                  onOrderUpdated={handleOrderUpdated}
                  onOpenOrders={() => navigate('/pesanan')}
                  onSubmitOrderRemote={
                    catalogSource === 'supabase' ? createOrderViaRpc : undefined
                  }
                  onCompleteOrder={handleCompleteOrder}
                  onBackToCatalog={() => navigate('/')}
                  onBack={handleBack}
                />
              }
            />

            <Route
              path="/pesanan"
              element={
                <OrdersView
                  orders={
                    userOrders.length > 0
                      ? userOrders
                      : latestOrder
                        ? [latestOrder]
                        : []
                  }
                  userId={user?.id}
                  isAuthenticated={Boolean(user)}
                  onRefreshOrders={handleRefreshOrders}
                  onOrderUpdated={handleOrderUpdated}
                  onOrderExpired={handleOrderExpired}
                  onGoAuth={() => navigate('/auth')}
                  onBrowseCatalog={() => navigate('/koleksi')}
                  onBack={handleBack}
                />
              }
            />

            <Route
              path="/auth"
              element={
                <AuthView
                  onBack={handleBack}
                  onNavigateHome={(redirectTo) => navigate(redirectTo || '/')}
                  onNavigateOrders={() => navigate('/pesanan')}
                  onNavigateAdmin={() => navigate('/admin')}
                  onNotify={showToast}
                />
              }
            />

            <Route
              path="/admin"
              element={
                <AdminView
                  onBack={handleBack}
                  onGoAuth={() => navigate('/auth')}
                  onCatalogUpdated={loadCatalog}
                  onNotify={showToast}
                />
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        isAdmin={isAdmin}
        onOpenAdmin={() => navigate('/admin')}
      />

      <UtilityModals
        products={products}
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        onSelectProduct={(p) => handleInspectProduct(p)}
        latestOrder={latestOrder}
        userOrders={userOrders}
        onLookupOrder={user ? trackOrderByNumberDb : undefined}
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
