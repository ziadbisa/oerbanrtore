import { ReactNode, createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CATALOG_PRODUCTS } from '../data/catalog';
import { useAuth } from './AuthContext';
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
  upsertCartItemDb,
} from '../services/supabaseApi';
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

const SAVED_ADDRESS_KEY = 'oerbanstore_saved_address_v1';
const LEGACY_ADDRESS_KEY = 'urbanstore_saved_address_v1';
const LATEST_ORDER_KEY = 'oerbanstore_latest_order_v1';

interface StoreContextValue {
  products: Product[];
  catalogSource: 'supabase' | 'fallback';
  loadCatalog: () => Promise<void>;
  selectedSize: GarmentSize;
  setSelectedSize: (size: GarmentSize) => void;
  cartItems: CartItem[];
  cartCount: number;
  wishlistIds: string[];
  restockAlertIds: string[];
  buyerProfile: BuyerProfile | null;
  promoCode: string;
  setPromoCode: (code: string) => void;
  checkoutMode: CheckoutMode;
  setCheckoutMode: (mode: CheckoutMode) => void;
  directBuyItem: CartItem | null;
  setDirectBuyItem: (item: CartItem | null) => void;
  userOrders: OrderReceipt[];
  latestOrder: OrderReceipt | null;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  saveBuyerProfile: (profile: BuyerProfile) => Promise<void>;
  addToCart: (product: Product, size: GarmentSize, quantity: number, selectedColor?: string) => void;
  startBuyNow: (product: Product, size: GarmentSize, quantity: number, selectedColor?: string) => void;
  toggleCartSelect: (productId: string, size: GarmentSize, selectedColor?: string) => void;
  toggleCartSelectAll: () => void;
  updateCartQuantity: (
    productId: string,
    size: GarmentSize,
    delta: number,
    selectedColor?: string
  ) => void;
  removeCartItem: (productId: string, size: GarmentSize, selectedColor?: string) => void;
  toggleWishlist: (productId: string) => void;
  toggleRestockAlert: (productId: string) => void;
  submitRemoteOrder: (params: {
    profile: BuyerProfile;
    paymentMethod: PaymentMethodId;
    shippingMethod: ShippingMethodId;
    promoCode: string;
    items: Array<{ productId: string; size: GarmentSize; variantColor?: string; quantity: number }>;
    clearCartKeys: string[];
  }) => Promise<OrderReceipt>;
  completeOrder: (
    receipt: OrderReceipt,
    meta: { mode: CheckoutMode; paidCartKeys: string[] }
  ) => void;
  expireOrder: (orderId: string) => Promise<void>;
  updateOrderLocal: (orderId: string, patch: Partial<OrderReceipt>) => void;
  refreshOrders: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user, profile, refreshProfile } = useAuth();

  const [products, setProducts] = useState<Product[]>(CATALOG_PRODUCTS);
  const [catalogSource, setCatalogSource] = useState<'supabase' | 'fallback'>('fallback');
  const [selectedSize, setSelectedSize] = useState<GarmentSize>('L');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [checkoutMode, setCheckoutMode] = useState<CheckoutMode>('cart');
  const [directBuyItem, setDirectBuyItem] = useState<CartItem | null>(null);
  const [promoCode, setPromoCode] = useState<string>('');
  const [userOrders, setUserOrders] = useState<OrderReceipt[]>([]);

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

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const saveBuyerProfile = async (nextProfile: BuyerProfile) => {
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

  const addToCart = (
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

  const startBuyNow = (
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
  };

  const toggleCartSelect = (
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

  const toggleCartSelectAll = () => {
    setCartItems((prev) => {
      const allChecked = prev.length > 0 && prev.every((item) => item.selected);
      const nextSelected = !allChecked;
      if (user) {
        setAllCartSelectedDb(user.id, nextSelected).catch(() => {});
      }
      return prev.map((item) => ({ ...item, selected: nextSelected }));
    });
  };

  const updateCartQuantity = (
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

  const removeCartItem = (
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

  const toggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      if (user) {
        toggleWishlistDb(user.id, productId, !exists).catch(() => {});
      }
      showToast(exists ? 'Dihapus dari daftar simpan.' : 'Disimpan ke daftar favorit.');
      return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
    });
  };

  const toggleRestockAlert = (productId: string) => {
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

  const completeOrder = (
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
    showToast(`Pesanan #${receipt.orderNumber} berhasil dibuat.`);
  };

  const expireOrder = useCallback(
    async (orderId: string) => {
      const expired = await expireOverdueOrderRpc(orderId);
      if (expired) {
        setLatestOrder((prev) =>
          prev && prev.id === orderId ? { ...prev, status: 'expired' } : prev
        );
        setUserOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status: 'expired' } : o))
        );
        loadCatalog();
      }
    },
    [loadCatalog]
  );

  const updateOrderLocal = useCallback((orderId: string, patch: Partial<OrderReceipt>) => {
    setLatestOrder((prev) => (prev && prev.id === orderId ? { ...prev, ...patch } : prev));
    setUserOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o))
    );
  }, []);

  const refreshOrders = useCallback(async () => {
    if (!user) return;
    const dbOrders = await fetchUserOrders(user.id);
    setUserOrders(dbOrders);
    if (dbOrders.length > 0) {
      setLatestOrder(dbOrders[0]);
    }
  }, [user]);

  return (
    <StoreContext.Provider
      value={{
        products,
        catalogSource,
        loadCatalog,
        selectedSize,
        setSelectedSize,
        cartItems,
        cartCount,
        wishlistIds,
        restockAlertIds,
        buyerProfile,
        promoCode,
        setPromoCode,
        checkoutMode,
        setCheckoutMode,
        directBuyItem,
        setDirectBuyItem,
        userOrders,
        latestOrder,
        toastMessage,
        showToast,
        saveBuyerProfile,
        addToCart,
        startBuyNow,
        toggleCartSelect,
        toggleCartSelectAll,
        updateCartQuantity,
        removeCartItem,
        toggleWishlist,
        toggleRestockAlert,
        submitRemoteOrder: createOrderViaRpc,
        completeOrder,
        expireOrder,
        updateOrderLocal,
        refreshOrders,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used within StoreProvider');
  }
  return ctx;
}
