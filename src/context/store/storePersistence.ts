import type { BuyerProfile, CartItem, CheckoutMode, OrderReceipt, SavedAddress } from '../../types';

export const CART_STORAGE_KEY = 'oerbanstore_cart_v2';
export const CART_OWNER_STORAGE_KEY = 'oerbanstore_cart_owner_v1';
export const DIRECT_BUY_SESSION_KEY = 'oerbanstore_direct_buy_v1';
export const LEGACY_CART_KEYS = ['oerbanstore_cart_v1', 'urbanstore_cart_v1'];
export const SAVED_ADDRESS_KEY = 'oerbanstore_saved_address_v1';
export const LEGACY_ADDRESS_KEY = 'urbanstore_saved_address_v1';
export const ADDRESSES_STORAGE_PREFIX = 'oerbanstore_addresses_v1_';
export const NOTIF_READ_PREFIX = 'oerbanstore_notif_read_v1_';
export const LATEST_ORDER_KEY = 'oerbanstore_latest_order_v1';
export const WISHLIST_STORAGE_KEY = 'oerbanstore_wishlist_v1';
export const RESTOCK_STORAGE_KEY = 'oerbanstore_restock_v1';

export function createAddressId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `addr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadDirectBuySession(): { mode: CheckoutMode; item: CartItem | null } {
  try {
    const raw = sessionStorage.getItem(DIRECT_BUY_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { mode?: CheckoutMode; item?: CartItem | null };
      if (parsed.item && parsed.item.productId && Number(parsed.item.quantity) > 0) {
        return {
          mode: parsed.mode === 'direct' ? 'direct' : 'cart',
          item: parsed.item,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { mode: 'cart', item: null };
}

export function saveDirectBuySession(mode: CheckoutMode, item: CartItem | null): void {
  try {
    if (mode === 'direct' && item) {
      sessionStorage.setItem(DIRECT_BUY_SESSION_KEY, JSON.stringify({ mode, item }));
    } else {
      sessionStorage.removeItem(DIRECT_BUY_SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadStoredBuyerProfile(): BuyerProfile | null {
  try {
    const raw =
      localStorage.getItem(SAVED_ADDRESS_KEY) || localStorage.getItem(LEGACY_ADDRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.customerName && parsed.address) {
        return parsed as BuyerProfile;
      }
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function loadStoredAddresses(
  userId: string | undefined,
  fallbackProfile: BuyerProfile | null
): SavedAddress[] {
  try {
    const storageKey = `${ADDRESSES_STORAGE_PREFIX}${userId || 'guest'}`;
    const rawList = localStorage.getItem(storageKey);
    if (rawList) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as SavedAddress[];
      }
    }
    if (fallbackProfile && fallbackProfile.customerName && fallbackProfile.address) {
      return [
        { ...fallbackProfile, id: createAddressId(), label: 'Alamat Utama', isDefault: true },
      ];
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function loadStoredCartItems(): CartItem[] {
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
}

export function loadStoredStringArray(primaryKey: string, legacyKey?: string): string[] {
  try {
    const saved =
      localStorage.getItem(primaryKey) || (legacyKey ? localStorage.getItem(legacyKey) : null);
    return saved ? (JSON.parse(saved) as string[]) : [];
  } catch {
    return [];
  }
}

export function loadStoredLatestOrder(): OrderReceipt | null {
  try {
    const saved = localStorage.getItem(LATEST_ORDER_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.orderNumber && Array.isArray(parsed.items)) {
        return parsed as OrderReceipt;
      }
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function safeSetStorageJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export function safeRemoveStorageKeys(keys: string[]): void {
  try {
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    // ignore storage errors
  }
}
