import { supabase } from '../../lib/supabase';
import type {
  BuyerProfile,
  GarmentSize,
  OrderReceipt,
  OrderStatus,
  PaymentMethodId,
  PaymentStatus,
  PublicTrackedOrder,
  ShippingMethodId,
} from '../../types';
import { resolveProductImage } from './catalogApi';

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
  const match = trimmed.match(
    /\/storage\/v1\/object\/(?:public|authenticated|sign)\/payment-proofs\/([^?]+)/i
  );
  if (match?.[1]) {
    return decodeURIComponent(match[1]).replace(/^\/+/, '');
  }
  if (/^[0-9a-f-]{36}\/[a-zA-Z0-9._-]+\.webp$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export async function resolvePaymentProofSignedUrl(
  rawProofUrl?: string | null
): Promise<string | null> {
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

  if (
    /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/payment-proofs\//i.test(
      rawProofUrl
    )
  ) {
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
  landing_page_slug?: string | null;
  utm_source?: string | null;
  utm_campaign?: string | null;
  order_items?: Array<{
    product_id: string;
    product_name: string;
    size: GarmentSize;
    variant_color: string | null;
    quantity: number;
    unit_price: number;
    unit_cost_price?: number | null;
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
    landingPageSlug: row.landing_page_slug || undefined,
    utmSource: row.utm_source || undefined,
    utmCampaign: row.utm_campaign || undefined,
    items: (row.order_items || []).map((i) => ({
      productId: i.product_id,
      name: i.product_name,
      size: i.size,
      variantColor: i.variant_color || undefined,
      quantity: i.quantity,
      unitPrice: i.unit_price,
      unitCostPrice: typeof i.unit_cost_price === 'number' ? i.unit_cost_price : undefined,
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
