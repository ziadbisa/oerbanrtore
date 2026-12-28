export type StoreOperationalStatus = 'open' | 'closed' | 'maintenance';
export type StoreLayoutMode = 'editorial' | 'compact';

export interface StoreBannerSlide {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  imageUrl: string;
  isActive: boolean;
}

export interface PaymentMethodConfig {
  id: 'qris' | 'bca_va' | 'mandiri_va' | 'gopay' | 'shopeepay';
  label: string;
  enabled: boolean;
  note: string;
}

export interface AdminStoreSettings {
  storefront: {
    storeName: string;
    tagline: string;
    logoUrl: string;
    faviconUrl: string;
    whatsappCs: string;
    contactEmail: string;
    instagramHandle: string;
    tiktokHandle: string;
    themeAccent: 'obsidian' | 'emerald' | 'volt';
    layoutMode: StoreLayoutMode;
    operationalStatus: StoreOperationalStatus;
    maintenanceMessage: string;
    banners: StoreBannerSlide[];
  };
  orders: {
    paymentGatewayEnabled: boolean;
    paymentGatewayNote: string;
    manualQrisImageUrl: string;
    paymentMethods: PaymentMethodConfig[];
    regulerEnabled: boolean;
    regulerCost: number;
    instantEnabled: boolean;
    instantCost: number;
    freeShippingMinSubtotal: number;
    paymentDeadlineMinutes: number;
    autoCancelUnpaid: boolean;
    autoCompleteDays: number;
  };
  products: {
    activeCategories: string[];
    defaultSizes: string[];
    defaultColors: string;
    lowStockThreshold: number;
    hideOutOfStock: boolean;
    allowPreOrder: boolean;
    maxQtyPerItem: number;
  };
}

export const ADMIN_SETTINGS_STORAGE_KEY = 'oerbanstore_admin_settings_v1';

export const DEFAULT_ADMIN_SETTINGS: AdminStoreSettings = {
  storefront: {
    storeName: 'OERBANSTORE',
    tagline: 'Editorial Streetwear Indonesia · Info Size Super Jelas',
    logoUrl: '/favicon.ico',
    faviconUrl: '/favicon.ico',
    whatsappCs: '6281234567890',
    contactEmail: 'support@oerbanstore.id',
    instagramHandle: '@oerbanstore',
    tiktokHandle: '@oerbanstore',
    themeAccent: 'obsidian',
    layoutMode: 'editorial',
    operationalStatus: 'open',
    maintenanceMessage:
      'Toko sedang melakukan pembaruan stok koleksi terbaru. Kami akan segera kembali.',
    banners: [
      {
        id: 'hero-1',
        title: 'DROP 04 — HEAVYWEIGHT SERIES',
        subtitle: 'Kaos boxy 24s & outerwear utilitarian dengan panduan ukuran presisi.',
        ctaLabel: 'Jelajah Koleksi',
        imageUrl: '',
        isActive: true,
      },
      {
        id: 'promo-1',
        title: 'PROMO OERBAN10 · DISKON 10%',
        subtitle: 'Minimal belanja Rp 300.000 & gratis ongkir reguler mulai Rp 500.000.',
        ctaLabel: 'Pakai Promo',
        imageUrl: '',
        isActive: true,
      },
    ],
  },
  orders: {
    paymentGatewayEnabled: false,
    paymentGatewayNote:
      'Payment gateway otomatis (Midtrans) sedang dalam proses KYC. Pembayaran saat ini menggunakan transfer manual & verifikasi bukti oleh admin.',
    manualQrisImageUrl: '',
    paymentMethods: [
      { id: 'bca_va', label: 'Transfer Bank BCA', enabled: true, note: 'Transfer ke rekening BCA & upload bukti bayar' },
      { id: 'mandiri_va', label: 'Transfer Bank Mandiri', enabled: true, note: 'Transfer via Livin / ATM & upload bukti bayar' },
      { id: 'qris', label: 'QRIS Merchant', enabled: true, note: 'Bayar via QRIS merchant & upload bukti transaksi' },
      { id: 'gopay', label: 'GoPay', enabled: true, note: 'Transfer ke GoPay merchant & upload bukti bayar' },
      { id: 'shopeepay', label: 'ShopeePay', enabled: true, note: 'Transfer ke ShopeePay merchant & upload bukti bayar' },
    ],
    regulerEnabled: true,
    regulerCost: 20000,
    instantEnabled: true,
    instantCost: 35000,
    freeShippingMinSubtotal: 500000,
    paymentDeadlineMinutes: 60,
    autoCancelUnpaid: true,
    autoCompleteDays: 5,
  },
  products: {
    activeCategories: [
      'Semua',
      'Pria',
      'Wanita',
      'Baju',
      'Celana',
      'Sepatu',
      'Aksesori',
      'Skincare',
      'Parfum',
      'Tools',
      'Outerwear',
      'Tees',
      'Bottoms',
    ],
    defaultSizes: ['S', 'M', 'L', 'XL'],
    defaultColors: 'Obsidian Black, Washed Charcoal, Stone Grey, Olive Drab, Sand',
    lowStockThreshold: 2,
    hideOutOfStock: false,
    allowPreOrder: false,
    maxQtyPerItem: 10,
  },
};

export function mergeAdminSettings(
  partial?: Partial<AdminStoreSettings> | null
): AdminStoreSettings {
  if (!partial) return DEFAULT_ADMIN_SETTINGS;
  return {
    storefront: {
      ...DEFAULT_ADMIN_SETTINGS.storefront,
      ...(partial.storefront || {}),
      banners: Array.isArray(partial.storefront?.banners)
        ? partial.storefront.banners
        : DEFAULT_ADMIN_SETTINGS.storefront.banners,
    },
    orders: {
      ...DEFAULT_ADMIN_SETTINGS.orders,
      ...(partial.orders || {}),
      paymentMethods: Array.isArray(partial.orders?.paymentMethods)
        ? partial.orders.paymentMethods
        : DEFAULT_ADMIN_SETTINGS.orders.paymentMethods,
    },
    products: {
      ...DEFAULT_ADMIN_SETTINGS.products,
      ...(partial.products || {}),
      activeCategories: Array.isArray(partial.products?.activeCategories)
        ? partial.products.activeCategories
        : DEFAULT_ADMIN_SETTINGS.products.activeCategories,
      defaultSizes: Array.isArray(partial.products?.defaultSizes)
        ? partial.products.defaultSizes
        : DEFAULT_ADMIN_SETTINGS.products.defaultSizes,
    },
  };
}

export function loadAdminSettingsFromStorage(): AdminStoreSettings {
  try {
    const raw = window.localStorage.getItem(ADMIN_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_ADMIN_SETTINGS;
    return mergeAdminSettings(JSON.parse(raw) as Partial<AdminStoreSettings>);
  } catch {
    return DEFAULT_ADMIN_SETTINGS;
  }
}

export function saveAdminSettingsToStorage(settings: AdminStoreSettings): void {
  try {
    window.localStorage.setItem(ADMIN_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function validatePasswordChange(
  newPassword: string,
  confirmPassword: string
): { valid: true } | { valid: false; error: string } {
  if (newPassword.trim().length < 8) {
    return { valid: false, error: 'Kata sandi baru minimal 8 karakter.' };
  }
  if (newPassword !== confirmPassword) {
    return { valid: false, error: 'Konfirmasi kata sandi tidak cocok.' };
  }
  return { valid: true };
}
