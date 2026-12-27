import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CATALOG_PRODUCTS } from '../data/catalog';
import {
  createOrderViaRpc,
  fetchCatalogProducts,
  fetchStoreSettingsDb,
  fetchUserAddresses,
  fetchUserCart,
  fetchUserOrders,
  fetchUserRestockAlerts,
  fetchUserWishlists,
  upsertCartItemDb,
} from '../services/supabaseApi';
import type {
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
  type AdminStoreSettings,
  loadAdminSettingsFromStorage,
  mergeAdminSettings,
  saveAdminSettingsToStorage,
} from '../utils/adminSettings';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { CART_OWNER_STORAGE_KEY } from './store/storePersistence';
import { useAddressState } from './store/useAddressState';
import { useCartWishlistState } from './store/useCartWishlistState';
import { useOrdersNotificationsState } from './store/useOrdersNotificationsState';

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
  const catalogLoadedRef = useRef<boolean>(catalogLoaded);
  catalogLoadedRef.current = catalogLoaded;
  const [selectedSize, setSelectedSize] = useState<GarmentSize>('L');
  const [storeSettings, setStoreSettings] = useState<AdminStoreSettings>(() =>
    loadAdminSettingsFromStorage()
  );

  const maxQtyPerItem = Math.min(10, Math.max(1, storeSettings.products.maxQtyPerItem || 10));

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

  const addressState = useAddressState({
    userId: user?.id,
    profile,
    refreshProfile,
    showToast,
  });

  const cartState = useCartWishlistState({
    userId: user?.id,
    products,
    productsRef,
    catalogLoaded,
    maxQtyPerItem,
    showToast,
  });

  const ordersState = useOrdersNotificationsState({
    userId: user?.id,
    isAdmin,
    products,
    storeSettings,
    loadCatalog,
  });

  const { setSavedAddresses } = addressState;
  const {
    cartItemsRef,
    setCartItems,
    setWishlistIds,
    setRestockAlertIds,
    resetGuestSessionCart,
    removePaidCartKeys,
    setDirectBuyItem,
    setCheckoutMode,
    setPromoCode,
  } = cartState;
  const { setUserOrders, setAdminOrders, setLatestOrder, recordOrderReceipt } = ordersState;

  // Synchronize cart, wishlists, restock alerts, orders & addresses when auth user changes
  useEffect(() => {
    const prevUserId = prevUserIdRef.current;
    prevUserIdRef.current = user?.id;

    if (!user) {
      setUserOrders([]);
      setAdminOrders([]);
      if (prevUserId) {
        resetGuestSessionCart();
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
        catalogLoadedRef.current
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
  }, [
    user?.id,
    cartItemsRef,
    resetGuestSessionCart,
    setAdminOrders,
    setCartItems,
    setLatestOrder,
    setRestockAlertIds,
    setSavedAddresses,
    setUserOrders,
    setWishlistIds,
  ]);

  const completeOrder = useCallback(
    (receipt: OrderReceipt, meta: { mode: CheckoutMode; paidCartKeys: string[] }) => {
      recordOrderReceipt(receipt);
      removePaidCartKeys(meta.paidCartKeys);
      setDirectBuyItem(null);
      setCheckoutMode('cart');
      setPromoCode('');
      loadCatalog();
      showToast(`Pesanan #${receipt.orderNumber} berhasil dibuat.`);
    },
    [
      loadCatalog,
      recordOrderReceipt,
      removePaidCartKeys,
      setCheckoutMode,
      setDirectBuyItem,
      setPromoCode,
      showToast,
    ]
  );

  const contextValue = useMemo<StoreContextValue>(
    () => ({
      products,
      catalogSource,
      loadCatalog,
      selectedSize,
      setSelectedSize,
      cartItems: cartState.cartItems,
      cartCount: cartState.cartCount,
      clearCart: cartState.clearCart,
      wishlistIds: cartState.wishlistIds,
      restockAlertIds: cartState.restockAlertIds,
      buyerProfile: addressState.buyerProfile,
      savedAddresses: addressState.savedAddresses,
      defaultAddress: addressState.defaultAddress,
      saveAddress: addressState.saveAddress,
      deleteAddress: addressState.deleteAddress,
      setDefaultAddress: addressState.setDefaultAddress,
      promoCode: cartState.promoCode,
      setPromoCode: cartState.setPromoCode,
      checkoutMode: cartState.checkoutMode,
      setCheckoutMode: cartState.setCheckoutMode,
      directBuyItem: cartState.directBuyItem,
      setDirectBuyItem: cartState.setDirectBuyItem,
      userOrders: ordersState.userOrders,
      latestOrder: ordersState.latestOrder,
      notifications: ordersState.notifications,
      readNotificationIds: ordersState.readNotificationIds,
      unreadNotificationCount: ordersState.unreadNotificationCount,
      markNotificationRead: ordersState.markNotificationRead,
      markAllNotificationsRead: ordersState.markAllNotificationsRead,
      storeSettings,
      refreshStoreSettings,
      showToast,
      saveBuyerProfile: addressState.saveBuyerProfile,
      addToCart: cartState.addToCart,
      startBuyNow: cartState.startBuyNow,
      toggleCartSelect: cartState.toggleCartSelect,
      toggleCartSelectAll: cartState.toggleCartSelectAll,
      updateCartQuantity: cartState.updateCartQuantity,
      removeCartItem: cartState.removeCartItem,
      toggleWishlist: cartState.toggleWishlist,
      toggleRestockAlert: cartState.toggleRestockAlert,
      submitRemoteOrder: createOrderViaRpc,
      completeOrder,
      expireOrder: ordersState.expireOrder,
      updateOrderLocal: ordersState.updateOrderLocal,
      refreshOrders: ordersState.refreshOrders,
    }),
    [
      products,
      catalogSource,
      loadCatalog,
      selectedSize,
      cartState,
      addressState,
      ordersState,
      storeSettings,
      refreshStoreSettings,
      showToast,
      completeOrder,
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
