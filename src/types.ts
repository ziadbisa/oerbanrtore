export type ActiveTab =
  | 'urban'
  | 'store'
  | 'lookbook'
  | 'garment'
  | 'orchestra'
  | 'wishlist'
  | 'cart'
  | 'pay'
  | 'orders'
  | 'auth'
  | 'settings'
  | 'size'
  | 'admin';

export type PaymentStatus = 'unpaid' | 'awaiting_verification' | 'paid' | 'rejected' | 'refunded';

export type UserRole = 'customer' | 'admin';

export type GarmentSize = 'S' | 'M' | 'L' | 'XL';

export type CatalogCategory =
  | 'Semua'
  | 'Pria'
  | 'Wanita'
  | 'Outerwear'
  | 'Tees'
  | 'Bottoms'
  | 'Baju'
  | 'Celana'
  | 'Sepatu'
  | 'Aksesori'
  | 'Skincare'
  | 'Parfum'
  | 'Tools';

export interface StyleOrchestraSectionItem {
  title: string;
  recommendation: string;
  tip: string;
}

export interface StyleOrchestraRequestPayload {
  imageDataUrl?: string;
  heightCm?: number;
  weightKg?: number;
  genderPreference?: 'pria' | 'wanita' | 'unisex';
  dailyActivity?: string;
  skinOrHairNote?: string;
  styleGoal?: string;
  clientKey?: string;
}

export interface StyleOrchestraResult {
  harmonyTheme: string;
  visualObservation: string;
  recommendedSize: string | null;
  sections: {
    haircut: StyleOrchestraSectionItem;
    skincare: StyleOrchestraSectionItem;
    hat: StyleOrchestraSectionItem;
    top: StyleOrchestraSectionItem;
    bottom: StyleOrchestraSectionItem;
    shoes?: StyleOrchestraSectionItem;
    accessories: StyleOrchestraSectionItem;
    perfume?: StyleOrchestraSectionItem;
  };
  curationNote: string;
  matchedProductSlugs: string[];
  model: string;
  quota: {
    used: number;
    max: number;
    remaining: number;
    resetAt: number;
  };
}

export interface SavedOrchestraProfile {
  photoDataUrl: string | null;
  heightCm: number;
  weightKg: number;
  genderPreference: 'pria' | 'wanita' | 'unisex';
  recommendedSize: string | null;
  harmonyTheme?: string;
  visualObservation?: string;
  matchedProductSlugs?: string[];
  updatedAt: string;
}

export interface LookStylistCatalogItem {
  id: string;
  slug: string;
  name: string;
  category: 'PRIA' | 'WANITA' | 'UNISEX';
  filterTags: CatalogCategory[];
  price: number;
  colorway: string;
  fabricSpec: string;
  fitSilhouette: string;
  soldOut?: boolean;
}

export interface LookVisualReferenceItem {
  productId: string;
  name: string;
  categoryRole: string;
  colorway: string;
  imageDataUrl?: string;
  isModestyFallback?: boolean;
}

export interface LookStylistRequestPayload {
  targetProductId: string;
  gender: 'pria' | 'wanita';
  heightCm: number;
  weightKg: number;
  memberPhotoDataUrl?: string;
  orchestraTheme?: string;
  catalog?: LookStylistCatalogItem[];
  skipImageGeneration?: boolean;
  renderOnly?: boolean;
  wornItems?: LookVisualReferenceItem[];
  excludedCategories?: string[];
}

export interface LookStylistResult {
  recommendedProductIds: string[];
  recommendedSize: string;
  stylistNote: string;
  generatedImageDataUrl: string | null;
  imageSource: 'member_orchestra' | 'ai_generated' | 'studio_fallback';
  model: string;
}

export type OrderStatus =
  | 'pending_payment'
  | 'packed'
  | 'shipped'
  | 'completed'
  | 'cancelled'
  | 'expired';

export interface SizeMeasurement {
  size: GarmentSize;
  chest: number; // cm (lebar dada / pinggang)
  length: number; // cm (panjang baju / celana)
  shoulder: number; // cm
  sleeve: number; // cm
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  shortTag?: string;
  tagVariant?: 'volt' | 'primary' | 'secondary' | 'danger';
  category: 'PRIA' | 'WANITA' | 'UNISEX';
  filterTags: CatalogCategory[];
  price: number;
  costPrice?: number;
  rating: number | null;
  soldCount: number;
  batchLabel?: string;
  soldOut?: boolean;
  isActive?: boolean;
  stockBySize?: Record<GarmentSize, number>;
  image: string;
  imageAlt: string;
  fabricSpec: string;
  fitSilhouette: string;
  description: string;
  colorway: string;
  colorOptions?: string[];
  measurements: Record<GarmentSize, SizeMeasurement>;
}

export interface CartItem {
  productId: string;
  size: GarmentSize;
  selectedColor?: string;
  quantity: number;
  selected: boolean;
}

export interface BuyerProfile {
  customerName: string;
  phone: string;
  email?: string;
  address: string;
  province: string;
  city: string;
  district: string;
  postalCode: string;
  notes?: string;
}

export interface SavedAddress extends BuyerProfile {
  id: string;
  label: string;
  isDefault: boolean;
}

export type NotificationCategory = 'order' | 'promo' | 'stock' | 'system';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  createdAt: string;
  linkTo?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  isOwner?: boolean;
  customerName?: string;
  phone?: string;
  address?: string;
  province?: string;
  city?: string;
  district?: string;
  postalCode?: string;
  notes?: string;
}

export interface AdminAccountRecord {
  id: string;
  email: string;
  customerName?: string;
  role: UserRole;
  isOwner: boolean;
  createdAt?: string;
}

export type CheckoutMode = 'cart' | 'direct';

export type PaymentMethodId = 'qris' | 'bca_va' | 'mandiri_va' | 'gopay' | 'shopeepay';

export type ShippingMethodId = 'instant' | 'reguler';

export interface OrderReceipt {
  id?: string;
  userId?: string;
  orderNumber: string;
  createdAt: string;
  createdAtIso?: string;
  paymentExpiresAt?: string;
  customerName: string;
  phone: string;
  address: string;
  province?: string;
  city: string;
  district?: string;
  postalCode: string;
  notes?: string;
  paymentMethod: PaymentMethodId;
  paymentCode: string;
  shippingMethod: ShippingMethodId;
  shippingCost: number;
  discountAmount: number;
  subtotalAmount?: number;
  totalAmount: number;
  items: Array<{
    productId: string;
    name: string;
    size: GarmentSize;
    variantColor?: string;
    quantity: number;
    unitPrice: number;
    unitCostPrice?: number;
    image: string;
  }>;
  landingPageSlug?: string;
  utmSource?: string;
  utmCampaign?: string;
  status?: OrderStatus;
  statusStep: number; // 0: Menunggu Pembayaran, 1: Dikemas, 2: Dalam Pengiriman, 3: Selesai
  paymentStatus?: PaymentStatus;
  paymentProofUrl?: string;
  paymentProofUploadedAt?: string;
  paymentConfirmedAt?: string;
  paymentRejectionReason?: string;
  midtransToken?: string;
  midtransRedirectUrl?: string;
  midtransTransactionStatus?: string;
  midtransPaymentType?: string;
  midtransTransactionId?: string;
  midtransOrderId?: string;
  courierName?: string;
  trackingNumber?: string;
  shippedAt?: string;
}

export interface PublicTrackedOrder {
  orderNumber: string;
  createdAt: string;
  paymentExpiresAt?: string;
  customerName: string;
  city: string;
  shippingMethod: ShippingMethodId;
  courierName?: string;
  trackingNumber?: string;
  shippedAt?: string;
  totalAmount: number;
  status: OrderStatus;
  statusStep: number;
  paymentStatus: PaymentStatus;
  items: Array<{
    productId: string;
    name: string;
    size: GarmentSize;
    variantColor?: string;
    quantity: number;
  }>;
}

export interface PromoCodeRecord {
  code: string;
  discountPercent: number;
  minSubtotal: number;
  isActive: boolean;
}

export const GARMENT_SIZES: readonly GarmentSize[] = ['S', 'M', 'L', 'XL'];
