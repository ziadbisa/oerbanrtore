export type ActiveTab = 'lookbook' | 'garment' | 'cart' | 'pay';

export type GarmentSize = 'S' | 'M' | 'L' | 'XL';

export type CatalogCategory = 'Semua' | 'Pria' | 'Wanita' | 'Outerwear' | 'Tees' | 'Bottoms';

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
  rating: number | null;
  soldCount: number;
  batchLabel?: string;
  soldOut?: boolean;
  image: string;
  imageAlt: string;
  fabricSpec: string;
  fitSilhouette: string;
  description: string;
  colorway: string;
  measurements: Record<GarmentSize, SizeMeasurement>;
}

export interface CartItem {
  productId: string;
  size: GarmentSize;
  quantity: number;
  selected: boolean;
}

export interface BuyerProfile {
  customerName: string;
  phone: string;
  email?: string;
  address: string;
  city: string;
  postalCode: string;
  notes?: string;
}

export type CheckoutMode = 'cart' | 'direct';

export type PaymentMethodId = 'qris' | 'bca_va' | 'mandiri_va' | 'gopay' | 'shopeepay';

export type ShippingMethodId = 'instant' | 'reguler';

export interface OrderReceipt {
  orderNumber: string;
  createdAt: string;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  paymentMethod: PaymentMethodId;
  paymentCode: string;
  shippingMethod: ShippingMethodId;
  shippingCost: number;
  discountAmount: number;
  totalAmount: number;
  items: Array<{
    productId: string;
    name: string;
    size: GarmentSize;
    quantity: number;
    unitPrice: number;
    image: string;
  }>;
  statusStep: number; // 0: Menunggu Pembayaran, 1: Dikemas di Gudang JKT, 2: Dalam Pengiriman
}

export type UtilityModalType =
  | 'search'
  | 'profile'
  | 'size-guide'
  | 'returns'
  | 'track-order'
  | null;
