import { CATALOG_PRODUCTS } from '../data/catalog';
import { supabase } from '../lib/supabase';
import {
  AdminAccountRecord,
  BuyerProfile,
  CartItem,
  CatalogCategory,
  GarmentSize,
  OrderReceipt,
  OrderStatus,
  PaymentMethodId,
  PaymentStatus,
  Product,
  PromoCodeRecord,
  PublicTrackedOrder,
  SavedAddress,
  ShippingMethodId,
  SizeMeasurement,
  UserProfile,
} from '../types';

const SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL'];

const LOCAL_IMAGE_MAP: Record<string, string> = Object.fromEntries(
  CATALOG_PRODUCTS.map((p) => [p.id, p.image])
);

export function resolveProductImage(imageUrl: string, productId?: string): string {
  if (!imageUrl) {
    return (productId && LOCAL_IMAGE_MAP[productId]) || CATALOG_PRODUCTS[0].image;
  }
  if (imageUrl.startsWith('local:')) {
    const key = imageUrl.slice('local:'.length);
    return LOCAL_IMAGE_MAP[key] || (productId && LOCAL_IMAGE_MAP[productId]) || CATALOG_PRODUCTS[0].image;
  }
  return imageUrl;
}

interface DbVariantRow {
  product_id: string;
  size: GarmentSize;
  stock: number;
  chest: number;
  length: number;
  shoulder: number;
  sleeve: number;
}

interface DbProductRow {
  id: string;
  slug: string;
  name: string;
  short_tag: string | null;
  tag_variant: 'volt' | 'primary' | 'secondary' | 'danger' | null;
  category: 'PRIA' | 'WANITA' | 'UNISEX';
  filter_tags: string[];
  price: number;
  rating: number | null;
  sold_count: number;
  batch_label: string | null;
  image_url: string;
  image_alt: string;
  fabric_spec: string;
  fit_silhouette: string;
  description: string;
  colorway: string;
  color_options?: string[] | null;
  is_active: boolean;
  product_variants?: DbVariantRow[];
}

function mapDbProduct(row: DbProductRow): Product {
  const variants = row.product_variants || [];
  const defaultMeasurements = CATALOG_PRODUCTS[0].measurements;

  const measurements = { ...defaultMeasurements } as Record<GarmentSize, SizeMeasurement>;
  const stockBySize: Record<GarmentSize, number> = { S: 0, M: 0, L: 0, XL: 0 };

  for (const sz of SIZES) {
    const v = variants.find((item) => item.size === sz);
    if (v) {
      stockBySize[sz] = v.stock;
      measurements[sz] = {
        size: sz,
        chest: v.chest,
        length: v.length,
        shoulder: v.shoulder,
        sleeve: v.sleeve,
      };
    }
  }

  const totalStock = SIZES.reduce((sum, sz) => sum + stockBySize[sz], 0);
  const soldOut = variants.length > 0 ? totalStock === 0 : false;
  const colorOptions =
    row.color_options && row.color_options.length > 0 ? row.color_options : [row.colorway];

  const rawTags = Array.isArray(row.filter_tags) && row.filter_tags.length > 0 ? row.filter_tags : ['Semua'];
  const mappedTags = rawTags.map((t) =>
    t === 'Head' || t === 'Perhiasan' || t === 'Asesoris' ? 'Aksesori' : t
  );
  const normalizedTags = Array.from(new Set(mappedTags)) as CatalogCategory[];
  if (
    (normalizedTags.includes('Outerwear') || normalizedTags.includes('Tees')) &&
    !normalizedTags.includes('Baju')
  ) {
    normalizedTags.push('Baju');
  }
  if (normalizedTags.includes('Bottoms') && !normalizedTags.includes('Celana')) {
    normalizedTags.push('Celana');
  }

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortTag: soldOut ? 'HABIS' : row.short_tag || undefined,
    tagVariant: soldOut ? 'danger' : row.tag_variant || 'primary',
    category: row.category,
    filterTags: normalizedTags,
    price: row.price,
    rating: row.rating !== null ? Number(row.rating) : null,
    soldCount: row.sold_count,
    batchLabel: row.batch_label || undefined,
    soldOut,
    isActive: row.is_active,
    stockBySize,
    image: resolveProductImage(row.image_url, row.id),
    imageAlt: row.image_alt,
    fabricSpec: row.fabric_spec,
    fitSilhouette: row.fit_silhouette,
    description: row.description,
    colorway: row.colorway,
    colorOptions,
    measurements,
  };
}

export async function fetchCatalogProducts(): Promise<{
  products: Product[];
  source: 'supabase' | 'fallback';
}> {
  if (!supabase) {
    return { products: CATALOG_PRODUCTS, source: 'fallback' };
  }

  const { data, error } = await supabase
    .from('products')
    .select('*, product_variants(*)')
    .eq('is_active', true)
    .order('sold_count', { ascending: false });

  if (error || !data || data.length === 0) {
    return { products: CATALOG_PRODUCTS, source: 'fallback' };
  }

  const dbProducts = (data as DbProductRow[]).map(mapDbProduct);

  return {
    products: dbProducts,
    source: 'supabase',
  };
}

export async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) return null;

  return {
    id: data.id,
    email: data.email,
    role: data.role,
    isOwner: Boolean(data.is_owner),
    customerName: data.customer_name || undefined,
    phone: data.phone || undefined,
    address: data.address || undefined,
    province: data.province || undefined,
    city: data.city || undefined,
    district: data.district || undefined,
    postalCode: data.postal_code || undefined,
    notes: data.notes || undefined,
  };
}

export async function saveUserBuyerProfile(
  userId: string,
  profile: BuyerProfile
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('profiles')
    .update({
      customer_name: profile.customerName,
      phone: profile.phone,
      address: profile.address,
      province: profile.province,
      city: profile.city,
      district: profile.district,
      postal_code: profile.postalCode,
      notes: profile.notes || null,
    })
    .eq('id', userId);

  if (error) throw error;
}

export async function fetchUserCart(userId: string): Promise<CartItem[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('cart_items')
    .select('product_id, size, selected_color, quantity, selected')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error || !data) return [];

  return data.map((row) => ({
    productId: row.product_id,
    size: row.size as GarmentSize,
    selectedColor: row.selected_color || undefined,
    quantity: row.quantity,
    selected: row.selected,
  }));
}

export async function upsertCartItemDb(userId: string, item: CartItem): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('cart_items').upsert(
    {
      user_id: userId,
      product_id: item.productId,
      size: item.size,
      selected_color: item.selectedColor || '',
      quantity: item.quantity,
      selected: item.selected,
    },
    { onConflict: 'user_id,product_id,size,selected_color' }
  );
  if (error) throw error;
}

export async function removeCartItemDb(
  userId: string,
  productId: string,
  size: GarmentSize,
  selectedColor?: string
): Promise<void> {
  if (!supabase) return;
  let query = supabase
    .from('cart_items')
    .delete()
    .eq('user_id', userId)
    .eq('product_id', productId)
    .eq('size', size);

  if (selectedColor !== undefined) {
    query = query.eq('selected_color', selectedColor);
  }
  const { error } = await query;
  if (error) throw error;
}

export async function setAllCartSelectedDb(userId: string, selected: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('cart_items')
    .update({ selected })
    .eq('user_id', userId);
  if (error) throw error;
}

export async function fetchUserWishlists(userId: string): Promise<string[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('wishlists')
    .select('product_id')
    .eq('user_id', userId);
  if (error || !data) return [];
  return data.map((r) => r.product_id);
}

export async function toggleWishlistDb(
  userId: string,
  productId: string,
  add: boolean
): Promise<void> {
  if (!supabase) return;
  if (add) {
    await supabase
      .from('wishlists')
      .upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id' });
  } else {
    await supabase
      .from('wishlists')
      .delete()
      .eq('user_id', userId)
      .eq('product_id', productId);
  }
}

export async function fetchUserRestockAlerts(userId: string): Promise<string[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('restock_alerts')
    .select('product_id')
    .eq('user_id', userId);
  if (error || !data) return [];
  return data.map((r) => r.product_id);
}

export async function toggleRestockAlertDb(
  userId: string,
  productId: string,
  add: boolean
): Promise<void> {
  if (!supabase) return;
  if (add) {
    await supabase
      .from('restock_alerts')
      .upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id' });
  } else {
    await supabase
      .from('restock_alerts')
      .delete()
      .eq('user_id', userId)
      .eq('product_id', productId);
  }
}

export async function validatePromoViaRpc(
  code: string,
  subtotal: number
): Promise<{
  valid: boolean;
  code?: string;
  discountAmount: number;
  message: string;
}> {
  if (!supabase) {
    return { valid: false, discountAmount: 0, message: 'Supabase belum terhubung.' };
  }
  const { data, error } = await supabase.rpc('validate_promo_code', {
    p_code: code,
    p_subtotal: subtotal,
  });
  if (error || !data) {
    return { valid: false, discountAmount: 0, message: 'Gagal memeriksa kode promo.' };
  }
  return {
    valid: Boolean(data.valid),
    code: data.code,
    discountAmount: Number(data.discount_amount || 0),
    message: String(data.message || ''),
  };
}

export async function createOrderViaRpc(params: {
  profile: BuyerProfile;
  paymentMethod: PaymentMethodId;
  shippingMethod: ShippingMethodId;
  promoCode: string;
  items: Array<{ productId: string; size: GarmentSize; variantColor?: string; quantity: number }>;
  clearCartKeys: string[];
}): Promise<OrderReceipt> {
  if (!supabase) {
    throw new Error('Supabase belum terkonfigurasi.');
  }

  const { data, error } = await supabase.rpc('create_order', {
    p_customer_name: params.profile.customerName,
    p_phone: params.profile.phone,
    p_email: params.profile.email || '',
    p_address: params.profile.address,
    p_province: params.profile.province,
    p_city: params.profile.city,
    p_district: params.profile.district,
    p_postal_code: params.profile.postalCode,
    p_notes: params.profile.notes || '',
    p_payment_method: params.paymentMethod,
    p_shipping_method: params.shippingMethod,
    p_promo_code: params.promoCode || '',
    p_items: params.items.map((i) => ({
      product_id: i.productId,
      size: i.size,
      variant_color: i.variantColor || '',
      quantity: i.quantity,
    })),
    p_clear_cart_keys: params.clearCartKeys,
  });

  if (error) {
    throw new Error(error.message || 'Gagal membuat pesanan.');
  }

  const receipt = data as OrderReceipt;
  return {
    ...receipt,
    paymentStatus: receipt.paymentStatus || 'unpaid',
    items: (receipt.items || []).map((i) => ({
      ...i,
      image: resolveProductImage(i.image, i.productId),
    })),
  };
}

export async function submitPaymentProofRpc(
  orderId: string,
  proofUrl: string
): Promise<{
  paymentStatus: PaymentStatus;
  paymentProofUrl: string;
  paymentProofUploadedAt: string;
}> {
  if (!supabase) throw new Error('Supabase belum terkonfigurasi.');
  const { data, error } = await supabase.rpc('submit_payment_proof', {
    p_order_id: orderId,
    p_proof_url: proofUrl,
  });
  if (error) {
    throw new Error(error.message || 'Gagal mengirim bukti transfer.');
  }
  return data;
}

export async function adminVerifyPaymentRpc(
  orderId: string,
  approved: boolean,
  reason?: string
): Promise<{
  paymentStatus: PaymentStatus;
  status?: OrderStatus;
  statusStep?: number;
}> {
  if (!supabase) throw new Error('Supabase belum terkonfigurasi.');
  const { data, error } = await supabase.rpc('admin_verify_payment', {
    p_order_id: orderId,
    p_approved: approved,
    p_reason: reason || null,
  });
  if (error) {
    throw new Error(error.message || 'Gagal memverifikasi pembayaran.');
  }
  return data;
}

export async function expireOverdueOrderRpc(orderId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc('expire_overdue_order', {
    p_order_id: orderId,
  });
  if (error || !data) return false;
  return Boolean(data.expired);
}

export async function expireAllOverdueOrdersAdminRpc(): Promise<number> {
  if (!supabase) return 0;
  const { data, error } = await supabase.rpc('expire_all_overdue_orders');
  if (error) return 0;
  return Number(data || 0);
}

function extractPaymentProofObjectPath(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('storage:payment-proofs:')) {
    return trimmed.slice('storage:payment-proofs:'.length).replace(/^\/+/, '');
  }
  const match = trimmed.match(/\/storage\/v1\/object\/(?:public|authenticated|sign)\/payment-proofs\/([^?]+)/i);
  if (match?.[1]) {
    return decodeURIComponent(match[1]).replace(/^\/+/, '');
  }
  if (/^[0-9a-f-]{36}\/[a-zA-Z0-9._-]+\.webp$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export async function resolvePaymentProofSignedUrl(rawProofUrl?: string | null): Promise<string | null> {
  if (!rawProofUrl) return null;
  const objectPath = extractPaymentProofObjectPath(rawProofUrl);
  if (!objectPath || !supabase) {
    return null;
  }

  const { data, error } = await supabase.storage
    .from('payment-proofs')
    .createSignedUrl(objectPath, 300);

  if (!error && data?.signedUrl) {
    return data.signedUrl;
  }

  // Fallback only if legacy bucket is still public and path belongs to Supabase storage
  if (/^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/payment-proofs\//i.test(rawProofUrl)) {
    return rawProofUrl;
  }
  return null;
}

interface DbOrderRow {
  id: string;
  user_id: string;
  order_number: string;
  created_at: string;
  payment_expires_at: string | null;
  customer_name: string;
  phone: string;
  address: string;
  province: string | null;
  city: string;
  district: string | null;
  postal_code: string;
  notes: string | null;
  payment_method: PaymentMethodId;
  payment_code: string;
  shipping_method: ShippingMethodId;
  shipping_cost: number;
  discount_amount: number;
  subtotal_amount: number | null;
  total_amount: number;
  status: OrderStatus;
  status_step: number;
  payment_status: PaymentStatus | null;
  payment_proof_url: string | null;
  payment_proof_uploaded_at: string | null;
  payment_confirmed_at: string | null;
  payment_rejection_reason: string | null;
  midtrans_token: string | null;
  midtrans_redirect_url: string | null;
  midtrans_transaction_status: string | null;
  midtrans_payment_type?: string | null;
  midtrans_transaction_id?: string | null;
  midtrans_order_id?: string | null;
  courier_name?: string | null;
  tracking_number?: string | null;
  shipped_at?: string | null;
  order_items?: Array<{
    product_id: string;
    product_name: string;
    size: GarmentSize;
    variant_color: string | null;
    quantity: number;
    unit_price: number;
    image_url: string;
  }>;
}

function mapDbOrder(row: DbOrderRow): OrderReceipt {
  return {
    id: row.id,
    userId: row.user_id,
    orderNumber: row.order_number,
    createdAt: new Date(row.created_at).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    createdAtIso: row.created_at,
    paymentExpiresAt: row.payment_expires_at || undefined,
    customerName: row.customer_name,
    phone: row.phone,
    address: row.address,
    province: row.province || undefined,
    city: row.city,
    district: row.district || undefined,
    postalCode: row.postal_code,
    notes: row.notes || undefined,
    paymentMethod: row.payment_method,
    paymentCode: row.payment_code,
    shippingMethod: row.shipping_method,
    shippingCost: row.shipping_cost,
    discountAmount: row.discount_amount,
    subtotalAmount: row.subtotal_amount ?? undefined,
    totalAmount: row.total_amount,
    status: row.status,
    statusStep: row.status_step,
    paymentStatus: row.payment_status || 'unpaid',
    paymentProofUrl: row.payment_proof_url || undefined,
    paymentProofUploadedAt: row.payment_proof_uploaded_at || undefined,
    paymentConfirmedAt: row.payment_confirmed_at || undefined,
    paymentRejectionReason: row.payment_rejection_reason || undefined,
    midtransToken: row.midtrans_token || undefined,
    midtransRedirectUrl: row.midtrans_redirect_url || undefined,
    midtransTransactionStatus: row.midtrans_transaction_status || undefined,
    midtransPaymentType: row.midtrans_payment_type || undefined,
    midtransTransactionId: row.midtrans_transaction_id || undefined,
    midtransOrderId: row.midtrans_order_id || undefined,
    courierName: row.courier_name || undefined,
    trackingNumber: row.tracking_number || undefined,
    shippedAt: row.shipped_at || undefined,
    items: (row.order_items || []).map((i) => ({
      productId: i.product_id,
      name: i.product_name,
      size: i.size,
      variantColor: i.variant_color || undefined,
      quantity: i.quantity,
      unitPrice: i.unit_price,
      image: resolveProductImage(i.image_url, i.product_id),
    })),
  };
}

export async function fetchUserOrders(userId: string): Promise<OrderReceipt[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error || !data) return [];
  return (data as DbOrderRow[]).map(mapDbOrder);
}

export async function trackOrderByNumberDb(orderNumber: string): Promise<OrderReceipt | null> {
  if (!supabase) return null;
  const normalized = orderNumber.trim().toUpperCase();
  if (!normalized) return null;

  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('order_number', normalized)
    .maybeSingle();

  if (error || !data) return null;
  return mapDbOrder(data as DbOrderRow);
}

export async function trackOrderPublicRpc(
  orderNumber: string,
  phoneLast4: string
): Promise<PublicTrackedOrder | null> {
  if (!supabase) return null;
  const cleanOrder = orderNumber.trim().toUpperCase();
  const cleanLast4 = phoneLast4.replace(/\D/g, '');
  if (!cleanOrder || cleanLast4.length !== 4) return null;

  const { data, error } = await supabase.rpc('track_order_public', {
    p_order_number: cleanOrder,
    p_phone_last4: cleanLast4,
  });

  if (error || !data) return null;
  return data as PublicTrackedOrder;
}

export async function customerCancelOrderRpc(
  orderId: string,
  reason?: string
): Promise<{ cancelled: boolean; status: OrderStatus; statusStep: number }> {
  if (!supabase) throw new Error('Supabase belum terkonfigurasi.');
  const { data, error } = await supabase.rpc('customer_cancel_order', {
    p_order_id: orderId,
    p_reason: reason || null,
  });
  if (error) {
    const lower = (error.message || '').toLowerCase();
    if (lower.includes('could not find the function') || lower.includes('schema cache')) {
      throw new Error(
        'Migrasi 017 belum dijalankan di Supabase. Jalankan supabase/migrations/017_phase2_tracking_cancel_cron.sql di SQL Editor.'
      );
    }
    throw new Error(error.message || 'Gagal membatalkan pesanan.');
  }
  return data as { cancelled: boolean; status: OrderStatus; statusStep: number };
}

export async function adminUpdateShippingTrackingRpc(
  orderId: string,
  courierName: string,
  trackingNumber: string,
  markShipped: boolean = true
): Promise<{
  courierName: string;
  trackingNumber: string;
  shippedAt: string;
  status: OrderStatus;
  statusStep: number;
}> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { data, error } = await supabase.rpc('admin_update_shipping_tracking', {
    p_order_id: orderId,
    p_courier_name: courierName,
    p_tracking_number: trackingNumber,
    p_mark_shipped: markShipped,
  });
  if (error) {
    const lower = (error.message || '').toLowerCase();
    if (lower.includes('could not find the function') || lower.includes('schema cache')) {
      throw new Error(
        'Migrasi 017 belum dijalankan di Supabase. Jalankan supabase/migrations/017_phase2_tracking_cancel_cron.sql di SQL Editor.'
      );
    }
    throw new Error(error.message || 'Gagal menyimpan nomor resi pengiriman.');
  }
  return data as {
    courierName: string;
    trackingNumber: string;
    shippedAt: string;
    status: OrderStatus;
    statusStep: number;
  };
}

// ============================================================================
// Admin API
// ============================================================================

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('products')
    .select('*, product_variants(*)')
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return (data as DbProductRow[]).map(mapDbProduct);
}

export async function fetchProductByIdAdmin(productId: string): Promise<Product | null> {
  if (!supabase || !productId.trim()) return null;
  const { data, error } = await supabase
    .from('products')
    .select('*, product_variants(*)')
    .eq('id', productId.trim())
    .maybeSingle();

  if (error || !data) return null;
  return mapDbProduct(data as DbProductRow);
}

export async function updateVariantStockAdmin(
  productId: string,
  size: GarmentSize,
  stock: number
): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase
    .from('product_variants')
    .update({ stock: Math.max(0, stock) })
    .eq('product_id', productId)
    .eq('size', size);

  if (error) throw error;
}

export async function updateProductAdmin(
  productId: string,
  patch: { price?: number; is_active?: boolean; short_tag?: string | null }
): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.from('products').update(patch).eq('id', productId);
  if (error) throw error;
}

export async function fetchAllOrdersAdmin(limit: number = 500): Promise<OrderReceipt[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return (data as DbOrderRow[]).map(mapDbOrder);
}

/**
 * Lightweight bounded query used by StoreContext for Admin NotificationBell
 * so visiting storefront pages never loads the entire order history.
 */
export async function fetchAdminNotificationOrders(limit: number = 30): Promise<OrderReceipt[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .or('status.eq.pending_payment,payment_status.eq.awaiting_verification')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return (data as DbOrderRow[]).map(mapDbOrder);
}

export async function fetchOrdersPageAdmin(params: {
  page: number;
  pageSize: number;
  paymentFilter?: 'all' | 'awaiting_verification' | 'unpaid' | 'paid' | 'refunded';
  query?: string;
}): Promise<{ orders: OrderReceipt[]; totalCount: number }> {
  if (!supabase) return { orders: [], totalCount: 0 };
  const page = Math.max(1, params.page);
  const pageSize = Math.min(100, Math.max(5, params.pageSize));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let req = supabase
    .from('orders')
    .select('*, order_items(*)', { count: 'exact' })
    .order('created_at', { ascending: false });

  if (params.paymentFilter && params.paymentFilter !== 'all') {
    req = req.eq('payment_status', params.paymentFilter);
  }

  const cleanQuery = (params.query || '').trim().replace(/[%_,()]/g, '');
  if (cleanQuery) {
    req = req.or(
      `order_number.ilike.%${cleanQuery}%,customer_name.ilike.%${cleanQuery}%,phone.ilike.%${cleanQuery}%`
    );
  }

  const { data, count, error } = await req.range(from, to);
  if (error || !data) return { orders: [], totalCount: 0 };
  return {
    orders: (data as DbOrderRow[]).map(mapDbOrder),
    totalCount: typeof count === 'number' ? count : data.length,
  };
}

export async function updateOrderStatusAdmin(
  orderId: string,
  status: OrderStatus,
  statusStep: number
): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.rpc('admin_update_order_status', {
    p_order_id: orderId,
    p_status: status,
    p_status_step: statusStep,
  });

  if (error) {
    const lower = (error.message || '').toLowerCase();
    if (lower.includes('could not find the function') || lower.includes('schema cache')) {
      throw new Error(
        'Migrasi 016 belum dijalankan di Supabase. Jalankan supabase/migrations/016_phase1_security_integrity_fixes.sql di SQL Editor agar update status pesanan menjaga integritas stok.'
      );
    }
    throw new Error(error.message || 'Gagal memperbarui status pesanan.');
  }
}

export async function fetchPromoCodesAdmin(): Promise<PromoCodeRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('promo_codes')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return data.map((row) => ({
    code: row.code,
    discountPercent: row.discount_percent,
    minSubtotal: row.min_subtotal,
    isActive: row.is_active,
  }));
}

export async function upsertPromoCodeAdmin(promo: PromoCodeRecord): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.from('promo_codes').upsert(
    {
      code: promo.code.trim().toUpperCase(),
      discount_percent: promo.discountPercent,
      min_subtotal: promo.minSubtotal,
      is_active: promo.isActive,
    },
    { onConflict: 'code' }
  );
  if (error) throw error;
}

export async function deletePromoCodeAdmin(code: string): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.from('promo_codes').delete().eq('code', code);
  if (error) throw error;
}

export async function deleteOrderAdmin(orderId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.rpc('admin_delete_order', {
    p_order_id: orderId,
  });
  if (error) {
    const lower = (error.message || '').toLowerCase();
    if (lower.includes('could not find the function') || lower.includes('schema cache')) {
      throw new Error(
        'Migrasi 016 belum dijalankan di Supabase. Jalankan supabase/migrations/016_phase1_security_integrity_fixes.sql di SQL Editor agar penghapusan pesanan mengembalikan stok secara atomik.'
      );
    }
    throw new Error(error.message || 'Gagal menghapus pesanan.');
  }
}

export interface ProductUpsertPayload {
  id: string;
  slug: string;
  name: string;
  shortTag?: string;
  tagVariant: 'volt' | 'primary' | 'secondary' | 'danger';
  category: 'PRIA' | 'WANITA' | 'UNISEX';
  filterTags: CatalogCategory[];
  price: number;
  batchLabel?: string;
  image: string;
  imageAlt: string;
  fabricSpec: string;
  fitSilhouette: string;
  description: string;
  colorway: string;
  colorOptions?: string[];
  isActive: boolean;
  stockBySize: Record<GarmentSize, number>;
  measurements: Record<GarmentSize, SizeMeasurement>;
}

function buildProductRecordFields(payload: ProductUpsertPayload) {
  const colorOptions =
    payload.colorOptions && payload.colorOptions.length > 0
      ? payload.colorOptions
      : [payload.colorway];

  return {
    slug: payload.slug,
    name: payload.name,
    short_tag: payload.shortTag?.trim() || null,
    tag_variant: payload.tagVariant,
    category: payload.category,
    filter_tags: payload.filterTags,
    price: payload.price,
    batch_label: payload.batchLabel?.trim() || null,
    image_url: payload.image,
    image_alt: payload.imageAlt || payload.name,
    fabric_spec: payload.fabricSpec,
    fit_silhouette: payload.fitSilhouette,
    description: payload.description,
    colorway: payload.colorway,
    color_options: colorOptions,
    is_active: payload.isActive,
  };
}

function buildProductVariantRows(payload: ProductUpsertPayload) {
  return SIZES.map((sz) => ({
    product_id: payload.id,
    size: sz,
    stock: Math.max(0, payload.stockBySize[sz] ?? 0),
    chest: payload.measurements[sz].chest,
    length: payload.measurements[sz].length,
    shoulder: payload.measurements[sz].shoulder,
    sleeve: payload.measurements[sz].sleeve,
  }));
}

export async function createProductAdmin(payload: ProductUpsertPayload): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');

  const { error: prodErr } = await supabase.from('products').insert({
    id: payload.id,
    ...buildProductRecordFields(payload),
    rating: 5.0,
    sold_count: 0,
  });

  if (prodErr) {
    throw new Error(prodErr.message);
  }

  const { error: varErr } = await supabase
    .from('product_variants')
    .insert(buildProductVariantRows(payload));
  if (varErr) {
    throw new Error(varErr.message);
  }
}

export async function updateProductFullAdmin(payload: ProductUpsertPayload): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');

  const [prodRes, varRes] = await Promise.all([
    supabase.from('products').update(buildProductRecordFields(payload)).eq('id', payload.id),
    supabase
      .from('product_variants')
      .upsert(buildProductVariantRows(payload), { onConflict: 'product_id,size' }),
  ]);

  if (prodRes.error) {
    throw new Error(prodRes.error.message);
  }
  if (varRes.error) {
    throw new Error(varRes.error.message);
  }
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.from('products').delete().eq('id', productId);
  if (error) {
    if (error.code === '23503' || error.message.toLowerCase().includes('foreign key')) {
      throw new Error(
        'Produk sudah memiliki riwayat pesanan sehingga tidak bisa dihapus. Ubah status menjadi Nonaktif saja.'
      );
    }
    throw new Error(error.message);
  }
}

export async function clearUserCartDb(userId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('cart_items').delete().eq('user_id', userId);
}

// ============================================================================
// Multi-Address CRUD (graceful fallback if 007_multi_addresses.sql not run)
// ============================================================================

interface DbUserAddressRow {
  id: string;
  label: string;
  customer_name: string;
  phone: string;
  email: string | null;
  address: string;
  province: string;
  city: string;
  district: string;
  postal_code: string;
  notes: string | null;
  is_default: boolean;
}

function mapDbUserAddress(row: DbUserAddressRow): SavedAddress {
  return {
    id: row.id,
    label: row.label || 'Alamat Utama',
    customerName: row.customer_name,
    phone: row.phone,
    email: row.email || undefined,
    address: row.address,
    province: row.province,
    city: row.city,
    district: row.district,
    postalCode: row.postal_code,
    notes: row.notes || undefined,
    isDefault: Boolean(row.is_default),
  };
}

export async function fetchUserAddresses(userId: string): Promise<SavedAddress[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('user_addresses')
    .select('*')
    .eq('user_id', userId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true });

  if (error || !data) return null;
  return (data as DbUserAddressRow[]).map(mapDbUserAddress);
}

export async function upsertUserAddressDb(
  userId: string,
  addr: SavedAddress
): Promise<SavedAddress | null> {
  if (!supabase) return null;
  if (addr.isDefault) {
    await supabase
      .from('user_addresses')
      .update({ is_default: false })
      .eq('user_id', userId);
  }

  const { data, error } = await supabase
    .from('user_addresses')
    .upsert({
      id: addr.id,
      user_id: userId,
      label: addr.label,
      customer_name: addr.customerName,
      phone: addr.phone,
      email: addr.email || null,
      address: addr.address,
      province: addr.province,
      city: addr.city,
      district: addr.district,
      postal_code: addr.postalCode,
      notes: addr.notes || null,
      is_default: addr.isDefault,
    })
    .select('*')
    .maybeSingle();

  if (error || !data) return null;
  return mapDbUserAddress(data as DbUserAddressRow);
}

export async function deleteUserAddressDb(userId: string, addressId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('user_addresses').delete().eq('user_id', userId).eq('id', addressId);
}

export async function setDefaultUserAddressDb(userId: string, addressId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('user_addresses').update({ is_default: false }).eq('user_id', userId);
  await supabase
    .from('user_addresses')
    .update({ is_default: true })
    .eq('user_id', userId)
    .eq('id', addressId);
}

export async function fetchStoreSettingsDb(): Promise<Record<string, unknown> | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('store_settings')
    .select('settings')
    .eq('id', 'default')
    .maybeSingle();

  if (error || !data) return null;
  return (data.settings as Record<string, unknown>) || null;
}

export async function saveStoreSettingsDb(settings: unknown): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('store_settings').upsert({
    id: 'default',
    settings,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    const lower = (error.message || '').toLowerCase();
    const isMissingTable =
      error.code === '42P01' ||
      lower.includes('does not exist') ||
      lower.includes('could not find the table');
    if (!isMissingTable) {
      throw new Error(error.message);
    }
  }
}

// ============================================================================
// Owner (Super Admin) — Admin Account Management RPCs
// ============================================================================

function formatOwnerRpcError(message: string | undefined, fallback: string): string {
  const msg = message || fallback;
  const lower = msg.toLowerCase();
  if (lower.includes('schema cache') || lower.includes('could not find the function')) {
    return 'Migrasi Owner belum dijalankan di Supabase. Jalankan supabase/migrations/010_owner_super_admin.sql di Supabase SQL Editor lalu refresh.';
  }
  return msg;
}

export async function fetchAdminAccountsOwnerRpc(): Promise<AdminAccountRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('owner_list_admin_accounts');
  if (error) {
    throw new Error(formatOwnerRpcError(error.message, 'Gagal memuat daftar admin.'));
  }
  return Array.isArray(data) ? (data as AdminAccountRecord[]) : [];
}

export async function addAdminByEmailOwnerRpc(email: string): Promise<AdminAccountRecord> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { data, error } = await supabase.rpc('owner_add_admin_by_email', {
    p_email: email.trim(),
  });
  if (error) {
    throw new Error(formatOwnerRpcError(error.message, 'Gagal menambahkan akun admin.'));
  }
  return data as AdminAccountRecord;
}

export interface AppErrorLogEntry {
  id: string;
  source: string;
  level: string;
  message: string;
  route: string | null;
  createdAt: string;
}

export async function fetchRecentErrorLogsAdmin(limit = 5): Promise<AppErrorLogEntry[]> {
  if (!supabase) return [];
  const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('app_error_logs')
    .select('id, source, level, message, route, created_at')
    .gte('created_at', sinceIso)
    .order('created_at', { ascending: false })
    .limit(Math.max(1, Math.min(20, limit)));

  if (error || !Array.isArray(data)) return [];
  return data.map((row) => ({
    id: String(row.id),
    source: String(row.source || 'frontend'),
    level: String(row.level || 'error'),
    message: String(row.message || ''),
    route: row.route ? String(row.route) : null,
    createdAt: row.created_at
      ? new Date(String(row.created_at)).toLocaleString('id-ID', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '',
  }));
}

export async function removeAdminOwnerRpc(userId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.rpc('owner_remove_admin', {
    p_user_id: userId,
  });
  if (error) {
    throw new Error(formatOwnerRpcError(error.message, 'Gagal menghapus akses admin.'));
  }
}
