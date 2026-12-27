import type { AppNotification, OrderReceipt, Product } from '../types.ts';

const ORDER_STATUS_LABEL: Record<string, string> = {
  pending_payment: 'Menunggu Pembayaran',
  packed: 'Sedang Dikemas Gudang JKT',
  shipped: 'Dalam Pengiriman',
  completed: 'Pesanan Selesai',
  cancelled: 'Dibatalkan',
  expired: 'Kedaluwarsa',
};

export interface BuildNotificationsParams {
  isAuthenticated: boolean;
  isAdmin: boolean;
  userOrders: OrderReceipt[];
  latestOrder: OrderReceipt | null;
  adminOrders?: OrderReceipt[];
  products: Product[];
  lowStockThreshold?: number;
  freeShippingMinSubtotal?: number;
}

/**
 * Computes the sanitized cart badge count from active catalog products only.
 */
export function computeSafeCartCount(
  cartItems: Array<{ productId: string; quantity: number }>,
  products: Array<{ id: string; isActive?: boolean }>
): number {
  if (!Array.isArray(cartItems) || cartItems.length === 0) return 0;
  return cartItems.reduce((sum, item) => {
    const qty = Number(item?.quantity) || 0;
    if (qty <= 0) return sum;
    const exists = products.some((p) => p.id === item.productId && p.isActive !== false);
    return exists ? sum + qty : sum;
  }, 0);
}

/**
 * Generates real, role-scoped notifications for guest, customer, and admin.
 */
export function buildRoleNotifications({
  isAuthenticated,
  isAdmin,
  userOrders,
  latestOrder,
  adminOrders = [],
  products,
  lowStockThreshold = 2,
  freeShippingMinSubtotal = 500000,
}: BuildNotificationsParams): AppNotification[] {
  const items: AppNotification[] = [];

  if (isAdmin) {
    const awaiting = adminOrders.filter(
      (o) => o.paymentStatus === 'awaiting_verification' || (Boolean(o.paymentProofUrl) && o.paymentStatus !== 'paid')
    );
    awaiting.slice(0, 5).forEach((order) => {
      items.push({
        id: `admin-verify-${order.orderNumber}`,
        title: `Verifikasi Pembayaran: ${order.orderNumber}`,
        message: `${order.customerName} telah mengirim bukti transfer. Konfirmasi lunas segera.`,
        category: 'order',
        createdAt: order.createdAt,
        linkTo: `/admin/pesanan/${order.orderNumber}`,
      });
    });

    const unpaid = adminOrders.filter(
      (o) => o.paymentStatus === 'unpaid' && o.status === 'pending_payment'
    );
    if (unpaid.length > 0) {
      items.push({
        id: `admin-unpaid-count-${unpaid.length}`,
        title: `${unpaid.length} Pesanan Menunggu Pembayaran`,
        message: 'Pantau pesanan baru sebelum batas waktu 1 jam berakhir.',
        category: 'order',
        createdAt: 'Live',
        linkTo: '/admin/pesanan',
      });
    }

    const safeLowThreshold = Math.max(0, lowStockThreshold);
    const lowStockProducts = products.filter(
      (p) =>
        p.isActive !== false &&
        p.stockBySize &&
        Object.values(p.stockBySize).some((qty) => qty <= safeLowThreshold)
    );
    lowStockProducts.slice(0, 4).forEach((prod) => {
      const lowSizes = Object.entries(prod.stockBySize || {})
        .filter(([, qty]) => qty <= safeLowThreshold)
        .map(([sz, qty]) => `${sz}:${qty}`)
        .join(', ');
      items.push({
        id: `admin-stock-${prod.id}-${lowSizes}`,
        title: `Stok Menipis: ${prod.name}`,
        message: `Sisa stok ukuran (${lowSizes}). Segera perbarui stok katalog.`,
        category: 'stock',
        createdAt: 'Katalog',
        linkTo: `/admin/produk/${prod.id}/edit`,
      });
    });

    if (items.length === 0) {
      items.push({
        id: 'admin-system-ready',
        title: 'Admin Console Siap',
        message: 'Tidak ada antrean verifikasi atau stok kritis saat ini.',
        category: 'system',
        createdAt: 'Sistem',
        linkTo: '/admin/dashboard',
      });
    }

    return items;
  }

  // Customer or Guest order status notifications
  const ordersToNotify = isAuthenticated
    ? userOrders.slice(0, 4)
    : latestOrder
      ? [latestOrder]
      : [];

  ordersToNotify.forEach((order) => {
    const statusLabel = ORDER_STATUS_LABEL[order.status || 'pending_payment'] || 'Diproses';
    const isRejected = order.paymentStatus === 'rejected';
    const isAwaiting = order.paymentStatus === 'awaiting_verification';

    items.push({
      id: `cust-order-${order.orderNumber}-${order.status}-${order.paymentStatus || 'unpaid'}`,
      title: isRejected
        ? `Bukti Transfer Ditolak (${order.orderNumber})`
        : isAwaiting
          ? `Menunggu Verifikasi Admin (${order.orderNumber})`
          : `${statusLabel} (${order.orderNumber})`,
      message: isRejected
        ? order.paymentRejectionReason || 'Unggah ulang foto bukti transfer yang jelas.'
        : isAwaiting
          ? 'Bukti transfer Anda sedang diperiksa tim admin.'
          : order.status === 'pending_payment'
            ? 'Segera selesaikan pembayaran & kirim bukti dalam batas 1 jam.'
            : `Pesanan atas nama ${order.customerName} berstatus ${statusLabel.toLowerCase()}.`,
      category: 'order',
      createdAt: order.createdAt,
      linkTo: isAuthenticated ? `/pesanan/${order.orderNumber}` : `/lacak-pesanan/${order.orderNumber}`,
    });
  });

  // Promo & store system notifications for Guest & Customer
  items.push({
    id: 'store-promo-oerban10',
    title: 'Promo OERBAN10 Diskon 10%',
    message: 'Gunakan kode OERBAN10 di keranjang untuk belanja minimal Rp 300.000.',
    category: 'promo',
    createdAt: 'Promo Aktif',
    linkTo: '/koleksi',
  });

  items.push({
    id: 'store-system-shipping',
    title: 'Gratis Ongkir & Tukar Size 7 Hari',
    message: `Bebas ongkir reguler min. Rp ${freeShippingMinSubtotal.toLocaleString('id-ID')} dan garansi tukar ukuran pakaian 7 hari.`,
    category: 'system',
    createdAt: 'Info Toko',
    linkTo: '/panduan-ukuran',
  });

  return items;
}
