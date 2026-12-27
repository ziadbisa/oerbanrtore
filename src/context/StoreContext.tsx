import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CATALOG_PRODUCTS } from '../data/catalog';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import {
  clearUserCartDb,
  createOrderViaRpc,
  deleteUserAddressDb,
  expireOverdueOrderRpc,
  fetchAdminNotificationOrders,
  fetchCatalogProducts,
  fetchStoreSettingsDb,
  fetchUserAddresses,
  fetchUserCart,
  fetchUserOrders,
  fetchUserRestockAlerts,
  fetchUserWishlists,
  removeCartItemDb,
  saveUserBuyerProfile,
  setAllCartSelectedDb,
  setDefaultUserAddressDb,
  toggleRestockAlertDb,
  toggleWishlistDb,
  upsertCartItemDb,
  upsertUserAddressDb,
} from '../services/supabaseApi';
import {
  AppNotification,
  BuyerProfile,
  CartItem,
  CheckoutMode,
  GarmentSize,
  OrderReceipt,
  PaymentMethodId,
  Product,
  SavedAddress,
  ShippingMethodId,
} from '../types';
import {
  AdminStoreSettings,
  loadAdminSettingsFromStorage,
  mergeAdminSettings,
  saveAdminSettingsToStorage,
} from '../utils/adminSettings';
import { buildRoleNotifications, computeSafeCartCount } from '../utils/notifications';

const CART_STORAGE_KEY = 'oerbanstore_cart_v2';
const CART_OWNER_STORAGE_KEY = 'oerbanstore_cart_owner_v1';
const DIRECT_BUY_SESSION_KEY = 'oerbanstore_direct_buy_v1';
const LEGACY_CART_KEYS = ['oerbanstore_cart_v1', 'urbanstore_cart_v1'];
const SAVED_ADDRESS_KEY = 'oerbanstore_saved_address_v1';
const LEGACY_ADDRESS_KEY = 'urbanstore_saved_address_v1';
const ADDRESSES_STORAGE_PREFIX = 'oerbanstore_addresses_v1_';
const NOTIF_READ_PREFIX = 'oerbanstore_notif_read_v1_';
const LATEST_ORDER_KEY = 'oerbanstore_latest_order_v1';

function createAddressId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `addr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

interface StoreContextValue {
  products: Product[];
  catalogSource: 'supabase' | 'fallback';
  loadCatalog: () => Promise<void>;
  selectedSize: GarmentSize;
  setSelectedSize: (size: GarmentSize) => void;
  cartItems: CartItem[];
  cartCount: number;
  clearCart: () => void;
  wishlistIds: string[];
  restockAlertIds: string[];
  buyerProfile: BuyerProfile | null;
  savedAddresses: SavedAddress[];
  defaultAddress: SavedAddress | null;
  saveAddress: (address: Omit<SavedAddress, 'id'> & { id?: string }) => Promise<SavedAddress>;
  deleteAddress: (addressId: string) => Promise<void>;
  setDefaultAddress: (addressId: string) => Promise<void>;
  promoCode: string;
  setPromoCode: (code: string) => void;
  checkoutMode: CheckoutMode;
  setCheckoutMode: (mode: CheckoutMode) => void;
  directBuyItem: CartItem | null;
  setDirectBuyItem: (item: CartItem | null) => void;
  userOrders: OrderReceipt[];
  latestOrder: OrderReceipt | null;
  notifications: AppNotification[];
  readNotificationIds: string[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  storeSettings: AdminStoreSettings;
  refreshStoreSettings: () => Promise<void>;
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
  const { user, profile, isAdmin, isConfigured, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const prevUserIdRef = useRef<string | undefined>(user?.id);

  const [products, setProducts] = useState<Product[]>(CATALOG_PRODUCTS);
  const productsRef = useRef<Product[]>(products);
  productsRef.current = products;
  const [catalogSource, setCatalogSource] = useState<'supabase' | 'fallback'>('fallback');
  const [catalogLoaded, setCatalogLoaded] = useState<boolean>(!isConfigured);
  const [selectedSize, setSelectedSize] = useState<GarmentSize>('L');
  const [storeSettings, setStoreSettings] = useState<AdminStoreSettings>(() =>
    loadAdminSettingsFromStorage()
  );

  const maxQtyPerItem = Math.min(10, Math.max(1, storeSettings.products.maxQtyPerItem || 10));

  const [checkoutMode, setCheckoutMode] = useState<CheckoutMode>(() => {
    try {
      const raw = sessionStorage.getItem(DIRECT_BUY_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { mode?: CheckoutMode; item?: CartItem | null };
        if (parsed.mode === 'direct' && parsed.item?.productId) {
          return 'direct';
        }
      }
    } catch {
      // ignore storage errors
    }
    return 'cart';
  });
  const [directBuyItem, setDirectBuyItem] = useState<CartItem | null>(() => {
    try {
      const raw = sessionStorage.getItem(DIRECT_BUY_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { mode?: CheckoutMode; item?: CartItem | null };
        if (parsed.item && parsed.item.productId && Number(parsed.item.quantity) > 0) {
          return parsed.item;
        }
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [promoCode, setPromoCode] = useState<string>('');
  const [userOrders, setUserOrders] = useState<OrderReceipt[]>([]);
  const [adminOrders, setAdminOrders] = useState<OrderReceipt[]>([]);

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

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>(() => {
    try {
      const storageKey = `${ADDRESSES_STORAGE_PREFIX}${user?.id || 'guest'}`;
      const rawList = localStorage.getItem(storageKey);
      if (rawList) {
        const parsed = JSON.parse(rawList);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
      if (buyerProfile && buyerProfile.customerName && buyerProfile.address) {
        return [{ ...buyerProfile, id: createAddressId(), label: 'Alamat Utama', isDefault: true }];
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      LEGACY_CART_KEYS.forEach((legacyKey) => localStorage.removeItem(legacyKey));
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed
            .filter(
              (item) =>
                Number(item?.quantity) > 0 &&
                typeof item?.productId === 'string' &&
                item.productId.trim().length > 0
            )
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
  const cartItemsRef = useRef<CartItem[]>(cartItems);
  cartItemsRef.current = cartItems;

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
    setCatalogLoaded(true);
  }, []);

  const refreshStoreSettings = useCallback(async () => {
    try {
      const remote = await fetchStoreSettingsDb();
      if (remote) {
        const merged = mergeAdminSettings(remote as Partial<AdminStoreSettings>);
        setStoreSettings(merged);
        saveAdminSettingsToStorage(merged);
      }
    } catch {
      // Keep local / default fallback settings cleanly
    }
  }, []);

  useEffect(() => {
    loadCatalog();
    refreshStoreSettings();
  }, [loadCatalog, refreshStoreSettings]);

  useEffect(() => {
    try {
      if (checkoutMode === 'direct' && directBuyItem) {
        sessionStorage.setItem(
          DIRECT_BUY_SESSION_KEY,
          JSON.stringify({ mode: checkoutMode, item: directBuyItem })
        );
      } else {
        sessionStorage.removeItem(DIRECT_BUY_SESSION_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [checkoutMode, directBuyItem]);

  useEffect(() => {
    const prevUserId = prevUserIdRef.current;
    prevUserIdRef.current = user?.id;

    if (!user) {
      setUserOrders([]);
      setAdminOrders([]);
      if (prevUserId) {
        // Reset cart & direct buy cleanly when customer signs out so guest starts fresh
        setCartItems([]);
        setDirectBuyItem(null);
        setCheckoutMode('cart');
        try {
          localStorage.removeItem(CART_STORAGE_KEY);
          localStorage.setItem(CART_OWNER_STORAGE_KEY, 'guest');
          sessionStorage.removeItem(DIRECT_BUY_SESSION_KEY);
        } catch {
          // ignore storage errors
        }
      }
      return;
    }

    let cancelled = false;
    (async () => {
      let savedCartOwner: string | null = null;
      try {
        savedCartOwner = localStorage.getItem(CART_OWNER_STORAGE_KEY);
      } catch {
        savedCartOwner = null;
      }
      const pendingGuestCart =
        savedCartOwner === 'guest' || (!savedCartOwner && !prevUserId)
          ? [...cartItemsRef.current]
          : [];

      const [dbCart, dbWishlist, dbRestock, dbOrders, dbAddresses] = await Promise.all([
        fetchUserCart(user.id),
        fetchUserWishlists(user.id),
        fetchUserRestockAlerts(user.id),
        fetchUserOrders(user.id),
        fetchUserAddresses(user.id),
      ]);
      if (cancelled) return;

      const currentProducts = productsRef.current;
      const mergedMap = new Map<string, CartItem>();
      const makeKey = (item: CartItem) => {
        const color =
          item.selectedColor ||
          currentProducts.find((p) => p.id === item.productId)?.colorway ||
          '';
        return `${item.productId}::${item.size}::${color}`;
      };

      for (const dbItem of dbCart) {
        if (dbItem.quantity > 0) {
          mergedMap.set(makeKey(dbItem), dbItem);
        }
      }

      const itemsToSyncToDb: CartItem[] = [];
      for (const guestItem of pendingGuestCart) {
        if (guestItem.quantity <= 0) continue;
        const key = makeKey(guestItem);
        const existing = mergedMap.get(key);
        const mergedItem: CartItem = existing
          ? {
              ...existing,
              quantity: Math.min(10, existing.quantity + guestItem.quantity),
              selected: existing.selected || guestItem.selected,
            }
          : { ...guestItem, selected: true };
        mergedMap.set(key, mergedItem);
        itemsToSyncToDb.push(mergedItem);
      }

      if (itemsToSyncToDb.length > 0) {
        await Promise.all(
          itemsToSyncToDb.map((item) => upsertCartItemDb(user.id, item).catch(() => {}))
        );
      }

      try {
        localStorage.setItem(CART_OWNER_STORAGE_KEY, user.id);
      } catch {
        // ignore storage errors
      }

      if (cancelled) return;

      const mergedList = Array.from(mergedMap.values());
      setCartItems(
        catalogLoaded
          ? mergedList.filter(
              (item) =>
                item.quantity > 0 &&
                currentProducts.some((p) => p.id === item.productId && p.isActive !== false)
            )
          : mergedList
      );

      if (dbWishlist.length > 0) setWishlistIds(dbWishlist);
      if (dbRestock.length > 0) setRestockAlertIds(dbRestock);
      setUserOrders(dbOrders);
      if (dbOrders.length > 0) {
        setLatestOrder(dbOrders[0]);
      }
      if (dbAddresses && dbAddresses.length > 0) {
        setSavedAddresses(dbAddresses);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!isAdmin) {
      setAdminOrders([]);
      return;
    }
    let mounted = true;
    fetchAdminNotificationOrders(30).then((orders) => {
      if (mounted) setAdminOrders(orders);
    });
    return () => {
      mounted = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    try {
      const storageKey = `${ADDRESSES_STORAGE_PREFIX}${user?.id || 'guest'}`;
      localStorage.setItem(storageKey, JSON.stringify(savedAddresses));
    } catch {
      // ignore storage errors
    }
  }, [savedAddresses, user?.id]);

  const defaultAddress = useMemo(() => {
    if (savedAddresses.length === 0) return null;
    return savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
  }, [savedAddresses]);

  useEffect(() => {
    if (defaultAddress) {
      setBuyerProfile({
        customerName: defaultAddress.customerName,
        phone: defaultAddress.phone,
        email: defaultAddress.email,
        address: defaultAddress.address,
        province: defaultAddress.province,
        city: defaultAddress.city,
        district: defaultAddress.district,
        postalCode: defaultAddress.postalCode,
        notes: defaultAddress.notes,
      });
    }
  }, [defaultAddress]);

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
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
      if (!user) {
        localStorage.setItem(CART_OWNER_STORAGE_KEY, 'guest');
      }
    } catch {
      // ignore storage errors
    }
  }, [cartItems, user]);

  useEffect(() => {
    if (!catalogLoaded) return;
    setCartItems((prev) => {
      const cleaned = prev.filter(
        (item) =>
          item.quantity > 0 && products.some((p) => p.id === item.productId && p.isActive !== false)
      );
      return cleaned.length === prev.length ? prev : cleaned;
    });
  }, [products, catalogLoaded]);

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

  const cartCount = useMemo(() => computeSafeCartCount(cartItems, products), [cartItems, products]);

  const clearCart = useCallback(() => {
    setCartItems([]);
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
      LEGACY_CART_KEYS.forEach((legacyKey) => localStorage.removeItem(legacyKey));
    } catch {
      // ignore storage errors
    }
    if (user) {
      clearUserCartDb(user.id).catch(() => {});
    }
  }, [user]);

  const saveBuyerProfile = useCallback(
    async (nextProfile: BuyerProfile) => {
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
    },
    [user, refreshProfile, showToast]
  );

  const saveAddress = useCallback(
    async (payload: Omit<SavedAddress, 'id'> & { id?: string }): Promise<SavedAddress> => {
      const id = payload.id || createAddressId();
      const shouldBeDefault = payload.isDefault || savedAddresses.length === 0;
      const nextItem: SavedAddress = {
        ...payload,
        id,
        label: payload.label.trim() || 'Alamat Pengiriman',
        isDefault: shouldBeDefault,
      };

      setSavedAddresses((prev) => {
        const exists = prev.some((a) => a.id === id);
        const baseList = exists
          ? prev.map((a) => (a.id === id ? nextItem : a))
          : [...prev, nextItem];
        if (!shouldBeDefault) return baseList;
        return baseList.map((a) => ({ ...a, isDefault: a.id === id }));
      });

      const writeTasks: Promise<unknown>[] = [];
      if (shouldBeDefault) {
        writeTasks.push(saveBuyerProfile(nextItem));
      }
      if (user) {
        writeTasks.push(upsertUserAddressDb(user.id, nextItem).catch(() => {}));
      }
      await Promise.all(writeTasks);
      return nextItem;
    },
    [savedAddresses.length, saveBuyerProfile, user]
  );

  const setDefaultAddress = useCallback(
    async (addressId: string) => {
      const target = savedAddresses.find((a) => a.id === addressId);
      if (!target) return;
      setSavedAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === addressId })));
      await saveBuyerProfile({ ...target });
      if (user) {
        setDefaultUserAddressDb(user.id, addressId).catch(() => {});
      }
      showToast(`Alamat "${target.label}" ditetapkan sebagai alamat utama.`);
    },
    [savedAddresses, saveBuyerProfile, user, showToast]
  );

  const deleteAddress = useCallback(
    async (addressId: string) => {
      const remaining = savedAddresses.filter((a) => a.id !== addressId);
      let normalized = remaining;
      if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
        normalized = remaining.map((a, idx) => ({ ...a, isDefault: idx === 0 }));
      }
      setSavedAddresses(normalized);
      if (normalized[0]) {
        const nextDef = normalized.find((a) => a.isDefault) || normalized[0];
        await saveBuyerProfile(nextDef);
      } else {
        setBuyerProfile(null);
        try {
          localStorage.removeItem(SAVED_ADDRESS_KEY);
        } catch {
          // ignore
        }
      }
      if (user) {
        deleteUserAddressDb(user.id, addressId).catch(() => {});
      }
      showToast('Alamat pengiriman dihapus.');
    },
    [savedAddresses, saveBuyerProfile, user, showToast]
  );

  const notifStorageKey = `${NOTIF_READ_PREFIX}${user?.id || 'guest'}_${isAdmin ? 'admin' : 'store'}`;
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(notifStorageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(notifStorageKey);
      setReadNotificationIds(raw ? JSON.parse(raw) : []);
    } catch {
      setReadNotificationIds([]);
    }
  }, [notifStorageKey]);

  const notifications = useMemo(
    () =>
      buildRoleNotifications({
        isAuthenticated: Boolean(user),
        isAdmin,
        userOrders,
        latestOrder,
        adminOrders,
        products,
        lowStockThreshold: storeSettings.products.lowStockThreshold,
        freeShippingMinSubtotal: storeSettings.orders.freeShippingMinSubtotal,
      }),
    [
      user,
      isAdmin,
      userOrders,
      latestOrder,
      adminOrders,
      products,
      storeSettings.products.lowStockThreshold,
      storeSettings.orders.freeShippingMinSubtotal,
    ]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !readNotificationIds.includes(n.id)).length,
    [notifications, readNotificationIds]
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      setReadNotificationIds((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        try {
          localStorage.setItem(notifStorageKey, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [notifStorageKey]
  );

  const markAllNotificationsRead = useCallback(() => {
    const allIds = notifications.map((n) => n.id);
    setReadNotificationIds((prev) => {
      const merged = Array.from(new Set([...prev, ...allIds]));
      try {
        localStorage.setItem(notifStorageKey, JSON.stringify(merged));
      } catch {
        // ignore
      }
      return merged;
    });
  }, [notifications, notifStorageKey]);

  const addToCart = useCallback(
    (product: Product, size: GarmentSize, quantity: number, selectedColor?: string) => {
      if (product.soldOut) return;
      const sizeStock = product.stockBySize ? product.stockBySize[size] : maxQtyPerItem;
      if (product.stockBySize && sizeStock <= 0) {
        showToast(`Stok ${product.name} ukuran ${size} sedang habis.`);
        return;
      }

      const colorChoice = selectedColor || product.colorway;
      const cap = Math.min(maxQtyPerItem, Math.max(1, sizeStock));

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
            quantity: Math.min(cap, next[idx].quantity + quantity),
            selected: true,
          };
          next[idx] = updatedItem;
          nextCart = next;
        } else {
          updatedItem = {
            productId: product.id,
            size,
            selectedColor: colorChoice,
            quantity: Math.min(cap, Math.max(1, quantity)),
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
    },
    [maxQtyPerItem, showToast, user]
  );

  const startBuyNow = useCallback(
    (product: Product, size: GarmentSize, quantity: number, selectedColor?: string) => {
      if (product.soldOut) return;
      const sizeStock = product.stockBySize ? product.stockBySize[size] : maxQtyPerItem;
      const cap = Math.min(maxQtyPerItem, Math.max(1, sizeStock));
      setDirectBuyItem({
        productId: product.id,
        size,
        selectedColor: selectedColor || product.colorway,
        quantity: Math.min(cap, Math.max(1, quantity)),
        selected: true,
      });
      setCheckoutMode('direct');
    },
    [maxQtyPerItem]
  );

  const toggleCartSelect = useCallback(
    (productId: string, size: GarmentSize, selectedColor?: string) => {
      setCartItems((prev) =>
        prev.map((item) => {
          const matchColor =
            selectedColor === undefined ||
            (item.selectedColor || productsRef.current.find((p) => p.id === productId)?.colorway) ===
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
    },
    [user]
  );

  const toggleCartSelectAll = useCallback(() => {
    setCartItems((prev) => {
      const allChecked = prev.length > 0 && prev.every((item) => item.selected);
      const nextSelected = !allChecked;
      if (user) {
        setAllCartSelectedDb(user.id, nextSelected).catch(() => {});
      }
      return prev.map((item) => ({ ...item, selected: nextSelected }));
    });
  }, [user]);

  const updateCartQuantity = useCallback(
    (productId: string, size: GarmentSize, delta: number, selectedColor?: string) => {
      setCartItems((prev) =>
        prev
          .map((item) => {
            const matchedProduct = productsRef.current.find((p) => p.id === productId);
            const matchColor =
              selectedColor === undefined ||
              (item.selectedColor || matchedProduct?.colorway) === selectedColor;
            if (item.productId === productId && item.size === size && matchColor) {
              const sizeStock = matchedProduct?.stockBySize
                ? matchedProduct.stockBySize[size]
                : maxQtyPerItem;
              const cap = Math.min(maxQtyPerItem, Math.max(1, sizeStock));
              const nextQty = Math.min(cap, item.quantity + delta);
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
    },
    [maxQtyPerItem, user]
  );

  const removeCartItem = useCallback(
    (productId: string, size: GarmentSize, selectedColor?: string) => {
      setCartItems((prev) =>
        prev.filter((item) => {
          const matchColor =
            selectedColor === undefined ||
            (item.selectedColor || productsRef.current.find((p) => p.id === productId)?.colorway) ===
              selectedColor;
          return !(item.productId === productId && item.size === size && matchColor);
        })
      );
      if (user) {
        removeCartItemDb(user.id, productId, size, selectedColor).catch(() => {});
      }
      showToast('Item dihapus dari keranjang.');
    },
    [user, showToast]
  );

  const toggleWishlist = useCallback(
    (productId: string) => {
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        if (user) {
          toggleWishlistDb(user.id, productId, !exists).catch(() => {});
        }
        showToast(exists ? 'Dihapus dari daftar simpan.' : 'Disimpan ke daftar favorit.');
        return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      });
    },
    [user, showToast]
  );

  const toggleRestockAlert = useCallback(
    (productId: string) => {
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
    },
    [user, showToast]
  );

  const completeOrder = useCallback(
    (receipt: OrderReceipt, meta: { mode: CheckoutMode; paidCartKeys: string[] }) => {
      setLatestOrder(receipt);
      setUserOrders((prev) => [
        receipt,
        ...prev.filter((o) => o.orderNumber !== receipt.orderNumber),
      ]);
      if (meta.paidCartKeys.length > 0) {
        setCartItems((prev) =>
          prev.filter((item) => {
            const itemColor =
              item.selectedColor ||
              productsRef.current.find((p) => p.id === item.productId)?.colorway ||
              '';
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
    },
    [loadCatalog, showToast]
  );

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

  const contextValue = useMemo<StoreContextValue>(
    () => ({
      products,
      catalogSource,
      loadCatalog,
      selectedSize,
      setSelectedSize,
      cartItems,
      cartCount,
      clearCart,
      wishlistIds,
      restockAlertIds,
      buyerProfile,
      savedAddresses,
      defaultAddress,
      saveAddress,
      deleteAddress,
      setDefaultAddress,
      promoCode,
      setPromoCode,
      checkoutMode,
      setCheckoutMode,
      directBuyItem,
      setDirectBuyItem,
      userOrders,
      latestOrder,
      notifications,
      readNotificationIds,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
      storeSettings,
      refreshStoreSettings,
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
    }),
    [
      products,
      catalogSource,
      loadCatalog,
      selectedSize,
      cartItems,
      cartCount,
      clearCart,
      wishlistIds,
      restockAlertIds,
      buyerProfile,
      savedAddresses,
      defaultAddress,
      saveAddress,
      deleteAddress,
      setDefaultAddress,
      promoCode,
      checkoutMode,
      directBuyItem,
      userOrders,
      latestOrder,
      notifications,
      readNotificationIds,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
      storeSettings,
      refreshStoreSettings,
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
      completeOrder,
      expireOrder,
      updateOrderLocal,
      refreshOrders,
    ]
  );

  return <StoreContext.Provider value={contextValue}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used within StoreProvider');
  }
  return ctx;
}
