import { type MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearUserCartDb,
  removeCartItemDb,
  setAllCartSelectedDb,
  toggleRestockAlertDb,
  toggleWishlistDb,
  upsertCartItemDb,
} from '../../services/supabaseApi';
import type { CartItem, CheckoutMode, GarmentSize, Product } from '../../types';
import { computeSafeCartCount } from '../../utils/notifications';
import {
  CART_OWNER_STORAGE_KEY,
  CART_STORAGE_KEY,
  DIRECT_BUY_SESSION_KEY,
  LEGACY_CART_KEYS,
  RESTOCK_STORAGE_KEY,
  WISHLIST_STORAGE_KEY,
  loadDirectBuySession,
  loadStoredCartItems,
  loadStoredStringArray,
  safeRemoveStorageKeys,
  safeSetStorageJson,
  saveDirectBuySession,
} from './storePersistence';

interface UseCartWishlistStateParams {
  userId?: string;
  products: Product[];
  productsRef: MutableRefObject<Product[]>;
  catalogLoaded: boolean;
  maxQtyPerItem: number;
  showToast: (msg: string) => void;
}

export function useCartWishlistState({
  userId,
  products,
  productsRef,
  catalogLoaded,
  maxQtyPerItem,
  showToast,
}: UseCartWishlistStateParams) {
  const initialDirectBuy = useMemo(loadDirectBuySession, []);
  const [checkoutMode, setCheckoutMode] = useState<CheckoutMode>(initialDirectBuy.mode);
  const [directBuyItem, setDirectBuyItem] = useState<CartItem | null>(initialDirectBuy.item);
  const [promoCode, setPromoCode] = useState<string>('');

  const [cartItems, setCartItems] = useState<CartItem[]>(loadStoredCartItems);
  const cartItemsRef = useRef<CartItem[]>(cartItems);
  cartItemsRef.current = cartItems;

  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    loadStoredStringArray(WISHLIST_STORAGE_KEY, 'urbanstore_wishlist_v1')
  );
  const [restockAlertIds, setRestockAlertIds] = useState<string[]>(() =>
    loadStoredStringArray(RESTOCK_STORAGE_KEY, 'urbanstore_restock_v1')
  );

  useEffect(() => {
    saveDirectBuySession(checkoutMode, directBuyItem);
  }, [checkoutMode, directBuyItem]);

  useEffect(() => {
    safeSetStorageJson(CART_STORAGE_KEY, cartItems);
    if (!userId) {
      try {
        localStorage.setItem(CART_OWNER_STORAGE_KEY, 'guest');
      } catch {
        // ignore storage errors
      }
    }
  }, [cartItems, userId]);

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
    safeSetStorageJson(WISHLIST_STORAGE_KEY, wishlistIds);
  }, [wishlistIds]);

  useEffect(() => {
    safeSetStorageJson(RESTOCK_STORAGE_KEY, restockAlertIds);
  }, [restockAlertIds]);

  const cartCount = useMemo(() => computeSafeCartCount(cartItems, products), [cartItems, products]);

  const clearCart = useCallback(() => {
    setCartItems([]);
    safeRemoveStorageKeys([CART_STORAGE_KEY, ...LEGACY_CART_KEYS]);
    if (userId) {
      clearUserCartDb(userId).catch(() => {});
    }
  }, [userId]);

  const resetGuestSessionCart = useCallback(() => {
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
  }, []);

  const removePaidCartKeys = useCallback((paidCartKeys: string[]) => {
    if (paidCartKeys.length === 0) return;
    setCartItems((prev) =>
      prev.filter((item) => {
        const itemColor =
          item.selectedColor ||
          productsRef.current.find((p) => p.id === item.productId)?.colorway ||
          '';
        const fullKey = `${item.productId}::${item.size}::${itemColor}`;
        const shortKey = `${item.productId}::${item.size}`;
        return !paidCartKeys.includes(fullKey) && !paidCartKeys.includes(shortKey);
      })
    );
  }, [productsRef]);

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

        if (userId) {
          upsertCartItemDb(userId, updatedItem).catch(() => {});
        }
        return nextCart;
      });
      showToast(`${product.name} (${colorChoice}, ${size}) masuk ke keranjang.`);
    },
    [maxQtyPerItem, showToast, userId]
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
            if (userId) {
              upsertCartItemDb(userId, nextItem).catch(() => {});
            }
            return nextItem;
          }
          return item;
        })
      );
    },
    [productsRef, userId]
  );

  const toggleCartSelectAll = useCallback(() => {
    setCartItems((prev) => {
      const allChecked = prev.length > 0 && prev.every((item) => item.selected);
      const nextSelected = !allChecked;
      if (userId) {
        setAllCartSelectedDb(userId, nextSelected).catch(() => {});
      }
      return prev.map((item) => ({ ...item, selected: nextSelected }));
    });
  }, [userId]);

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
              if (userId) {
                if (nextQty <= 0) {
                  removeCartItemDb(userId, productId, size, item.selectedColor).catch(() => {});
                } else {
                  upsertCartItemDb(userId, updated).catch(() => {});
                }
              }
              return updated;
            }
            return item;
          })
          .filter((item) => item.quantity > 0)
      );
    },
    [maxQtyPerItem, productsRef, userId]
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
      if (userId) {
        removeCartItemDb(userId, productId, size, selectedColor).catch(() => {});
      }
      showToast('Item dihapus dari keranjang.');
    },
    [productsRef, userId, showToast]
  );

  const toggleWishlist = useCallback(
    (productId: string) => {
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        if (userId) {
          toggleWishlistDb(userId, productId, !exists).catch(() => {});
        }
        showToast(exists ? 'Dihapus dari daftar simpan.' : 'Disimpan ke daftar favorit.');
        return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      });
    },
    [userId, showToast]
  );

  const toggleRestockAlert = useCallback(
    (productId: string) => {
      setRestockAlertIds((prev) => {
        const exists = prev.includes(productId);
        if (userId) {
          toggleRestockAlertDb(userId, productId, !exists).catch(() => {});
        }
        showToast(
          exists
            ? 'Pengingat stok dinonaktifkan.'
            : 'Notifikasi saat stok tersedia kembali diaktifkan.'
        );
        return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      });
    },
    [userId, showToast]
  );

  return useMemo(
    () => ({
      cartItems,
      setCartItems,
      cartItemsRef,
      cartCount,
      checkoutMode,
      setCheckoutMode,
      directBuyItem,
      setDirectBuyItem,
      promoCode,
      setPromoCode,
      wishlistIds,
      setWishlistIds,
      restockAlertIds,
      setRestockAlertIds,
      clearCart,
      resetGuestSessionCart,
      removePaidCartKeys,
      addToCart,
      startBuyNow,
      toggleCartSelect,
      toggleCartSelectAll,
      updateCartQuantity,
      removeCartItem,
      toggleWishlist,
      toggleRestockAlert,
    }),
    [
      cartItems,
      cartCount,
      checkoutMode,
      directBuyItem,
      promoCode,
      wishlistIds,
      restockAlertIds,
      clearCart,
      resetGuestSessionCart,
      removePaidCartKeys,
      addToCart,
      startBuyNow,
      toggleCartSelect,
      toggleCartSelectAll,
      updateCartQuantity,
      removeCartItem,
      toggleWishlist,
      toggleRestockAlert,
    ]
  );
}
