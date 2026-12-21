import type { GarmentSize, OrderReceipt, PaymentMethodId, Product } from '../types.ts';
import { neutralizeCsvFormula } from './security.ts';

export type ReportPeriod = 'today' | '7d' | '30d' | 'month' | 'all' | 'custom';

export interface DailySalesPoint {
  dateKey: string;
  label: string;
  revenue: number;
  ordersCount: number;
}

export interface ProductSalesPerformance {
  productId: string;
  name: string;
  qtySold: number;
  revenue: number;
  remainingStock: number | null;
}

export interface SizePerformance {
  size: GarmentSize;
  qty: number;
  percent: number;
}

export interface PaymentBreakdownItem {
  method: PaymentMethodId;
  label: string;
  count: number;
  percent: number;
}

export interface CityPerformanceItem {
  city: string;
  ordersCount: number;
  revenue: number;
}

export interface SalesReportMetrics {
  paidRevenue: number;
  totalOrders: number;
  paidOrdersCount: number;
  awaitingVerificationCount: number;
  pendingPaymentCount: number;
  expiredOrCancelledCount: number;
  paymentConversionRate: number;
  aov: number;
  pendingPotentialRevenue: number;
  totalItemsSold: number;
  totalPromoDiscount: number;
  promoOrdersCount: number;
  dailySeries: DailySalesPoint[];
  topProducts: ProductSalesPerformance[];
  sizeBreakdown: SizePerformance[];
  criticalBestSellers: Array<{ id: string; name: string; lowSizes: string[]; qtySold: number }>;
  slowMovingProducts: Array<{ id: string; name: string; totalStock: number }>;
  paymentBreakdown: PaymentBreakdownItem[];
  shippingBreakdown: {
    regulerCount: number;
    instantCount: number;
    regulerPercent: number;
    instantPercent: number;
  };
  topCities: CityPerformanceItem[];
  autoInsights: string[];
}

const PAYMENT_LABELS: Record<PaymentMethodId, string> = {
  qris: 'QRIS Instant',
  bca_va: 'BCA Virtual Account',
  mandiri_va: 'Mandiri VA',
  gopay: 'GoPay',
  shopeepay: 'ShopeePay',
};

const SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL'];

export function getOrderTimestampMs(order: OrderReceipt): number | null {
  if (order.createdAtIso) {
    const t = new Date(order.createdAtIso).getTime();
    if (!Number.isNaN(t)) return t;
  }
  const direct = new Date(order.createdAt).getTime();
  if (!Number.isNaN(direct)) return direct;
  return null;
}

export function filterOrdersByPeriod(
  orders: OrderReceipt[],
  period: ReportPeriod,
  nowMs: number = Date.now(),
  customStart?: string,
  customEnd?: string
): OrderReceipt[] {
  if (period === 'all') return orders;

  const now = new Date(nowMs);
  let startMs = 0;
  let endMs = Number.MAX_SAFE_INTEGER;

  if (period === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    startMs = start.getTime();
  } else if (period === '7d') {
    startMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  } else if (period === '30d') {
    startMs = nowMs - 30 * 24 * 60 * 60 * 1000;
  } else if (period === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    startMs = start.getTime();
  } else if (period === 'custom') {
    if (customStart) {
      const s = new Date(`${customStart}T00:00:00`).getTime();
      if (!Number.isNaN(s)) startMs = s;
    }
    if (customEnd) {
      const e = new Date(`${customEnd}T23:59:59.999`).getTime();
      if (!Number.isNaN(e)) endMs = e;
    }
  }

  return orders.filter((order) => {
    const ts = getOrderTimestampMs(order);
    if (ts === null) return true;
    return ts >= startMs && ts <= endMs;
  });
}

/**
 * Filters orders to those containing a specific product and scopes line items
 * & order amount to that product for accurate per-product sales reporting.
 */
export function filterOrdersForProduct(
  orders: OrderReceipt[],
  productId: string
): OrderReceipt[] {
  if (!productId) return orders;
  return orders
    .map((order) => {
      const matchingItems = order.items.filter((i) => i.productId === productId);
      if (matchingItems.length === 0) return null;
      const productTotal = matchingItems.reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0
      );
      return {
        ...order,
        items: matchingItems,
        totalAmount: productTotal,
      };
    })
    .filter((o): o is OrderReceipt => o !== null);
}

export function computeSalesReportMetrics(
  orders: OrderReceipt[],
  products: Product[],
  lowStockThreshold: number = 2
): SalesReportMetrics {
  const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
  const awaitingVerificationCount = orders.filter(
    (o) => o.paymentStatus === 'awaiting_verification'
  ).length;
  const pendingOrders = orders.filter(
    (o) =>
      o.paymentStatus !== 'paid' &&
      o.status !== 'cancelled' &&
      o.status !== 'expired'
  );
  const expiredOrCancelledCount = orders.filter(
    (o) => o.status === 'expired' || o.status === 'cancelled'
  ).length;

  const paidRevenue = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const pendingPotentialRevenue = pendingOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const paidOrdersCount = paidOrders.length;
  const totalOrders = orders.length;
  const paymentConversionRate =
    totalOrders > 0 ? Math.round((paidOrdersCount / totalOrders) * 100) : 0;
  const aov = paidOrdersCount > 0 ? Math.round(paidRevenue / paidOrdersCount) : 0;

  const totalPromoDiscount = paidOrders.reduce((sum, o) => sum + (o.discountAmount || 0), 0);
  const promoOrdersCount = paidOrders.filter((o) => (o.discountAmount || 0) > 0).length;

  // Daily trend (based on paid orders + total orders per day)
  const dailyMap = new Map<string, DailySalesPoint>();
  orders.forEach((order) => {
    const ts = getOrderTimestampMs(order);
    const d = ts !== null ? new Date(ts) : new Date();
    const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const label = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
    const existing = dailyMap.get(dateKey) || { dateKey, label, revenue: 0, ordersCount: 0 };
    existing.ordersCount += 1;
    if (order.paymentStatus === 'paid') {
      existing.revenue += order.totalAmount;
    }
    dailyMap.set(dateKey, existing);
  });
  const dailySeries = Array.from(dailyMap.values()).sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey)
  );

  // Product & Size breakdown (from paid orders so revenue reflects confirmed sales)
  const productPerfMap = new Map<string, { name: string; qtySold: number; revenue: number }>();
  const sizeCounts: Record<GarmentSize, number> = { S: 0, M: 0, L: 0, XL: 0 };
  let totalItemsSold = 0;

  paidOrders.forEach((order) => {
    order.items.forEach((item) => {
      totalItemsSold += item.quantity;
      if (item.size in sizeCounts) {
        sizeCounts[item.size] += item.quantity;
      }
      const prev = productPerfMap.get(item.productId) || {
        name: item.name,
        qtySold: 0,
        revenue: 0,
      };
      prev.qtySold += item.quantity;
      prev.revenue += item.unitPrice * item.quantity;
      productPerfMap.set(item.productId, prev);
    });
  });

  const topProducts: ProductSalesPerformance[] = Array.from(productPerfMap.entries())
    .map(([productId, stats]) => {
      const prod = products.find((p) => p.id === productId);
      const remainingStock = prod?.stockBySize
        ? Object.values(prod.stockBySize).reduce((s, n) => s + n, 0)
        : null;
      return {
        productId,
        name: prod?.name || stats.name,
        qtySold: stats.qtySold,
        revenue: stats.revenue,
        remainingStock,
      };
    })
    .sort((a, b) => b.revenue - a.revenue || b.qtySold - a.qtySold);

  const sizeBreakdown: SizePerformance[] = SIZES.map((size) => ({
    size,
    qty: sizeCounts[size],
    percent: totalItemsSold > 0 ? Math.round((sizeCounts[size] / totalItemsSold) * 100) : 0,
  }));

  // Critical best sellers & slow-moving stock
  const criticalBestSellers: SalesReportMetrics['criticalBestSellers'] = [];
  const slowMovingProducts: SalesReportMetrics['slowMovingProducts'] = [];

  products
    .filter((p) => p.isActive !== false)
    .forEach((prod) => {
      const soldStats = productPerfMap.get(prod.id);
      const qtySold = soldStats?.qtySold || 0;
      const totalStock = prod.stockBySize
        ? Object.values(prod.stockBySize).reduce((s, n) => s + n, 0)
        : 0;

      if (prod.stockBySize) {
        const lowSizes = Object.entries(prod.stockBySize)
          .filter(([, qty]) => qty <= lowStockThreshold)
          .map(([sz, qty]) => `${sz}:${qty}`);
        if (lowSizes.length > 0 && (qtySold > 0 || prod.soldCount > 0)) {
          criticalBestSellers.push({
            id: prod.id,
            name: prod.name,
            lowSizes,
            qtySold: qtySold || prod.soldCount,
          });
        }
      }

      if (qtySold === 0 && totalStock > 0) {
        slowMovingProducts.push({
          id: prod.id,
          name: prod.name,
          totalStock,
        });
      }
    });

  // Payment method distribution (all valid orders)
  const paymentCounts = new Map<PaymentMethodId, number>();
  orders.forEach((o) => {
    paymentCounts.set(o.paymentMethod, (paymentCounts.get(o.paymentMethod) || 0) + 1);
  });
  const paymentBreakdown: PaymentBreakdownItem[] = (Object.keys(PAYMENT_LABELS) as PaymentMethodId[])
    .map((method) => {
      const count = paymentCounts.get(method) || 0;
      return {
        method,
        label: PAYMENT_LABELS[method],
        count,
        percent: totalOrders > 0 ? Math.round((count / totalOrders) * 100) : 0,
      };
    })
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count);

  // Shipping & City breakdown
  const regulerCount = orders.filter((o) => o.shippingMethod === 'reguler').length;
  const instantCount = orders.filter((o) => o.shippingMethod === 'instant').length;
  const regulerPercent = totalOrders > 0 ? Math.round((regulerCount / totalOrders) * 100) : 0;
  const instantPercent = totalOrders > 0 ? Math.round((instantCount / totalOrders) * 100) : 0;

  const cityMap = new Map<string, CityPerformanceItem>();
  orders.forEach((o) => {
    const cityKey = o.city.trim() || 'Lainnya';
    const prev = cityMap.get(cityKey) || { city: cityKey, ordersCount: 0, revenue: 0 };
    prev.ordersCount += 1;
    if (o.paymentStatus === 'paid') prev.revenue += o.totalAmount;
    cityMap.set(cityKey, prev);
  });
  const topCities = Array.from(cityMap.values())
    .sort((a, b) => b.ordersCount - a.ordersCount || b.revenue - a.revenue)
    .slice(0, 6);

  // Automated data-driven insights
  const autoInsights: string[] = [];
  if (totalOrders === 0) {
    autoInsights.push('Belum ada transaksi pada periode yang dipilih.');
  } else {
    autoInsights.push(
      `Tingkat konfirmasi pembayaran sebesar ${paymentConversionRate}% (${paidOrdersCount} lunas dari ${totalOrders} pesanan masuk).`
    );
    const topSize = [...sizeBreakdown].sort((a, b) => b.qty - a.qty)[0];
    if (topSize && topSize.qty > 0) {
      autoInsights.push(
        `Ukuran terlaris adalah Size ${topSize.size} (${topSize.percent}% dari total ${totalItemsSold} item terjual).`
      );
    }
    if (criticalBestSellers.length > 0) {
      autoInsights.push(
        `${criticalBestSellers.length} produk laris memiliki ukuran dengan stok <= ${lowStockThreshold} pcs (prioritas restock: ${criticalBestSellers[0].name}).`
      );
    }
    if (expiredOrCancelledCount > 0) {
      const dropRate = Math.round((expiredOrCancelledCount / totalOrders) * 100);
      autoInsights.push(
        `${expiredOrCancelledCount} pesanan (${dropRate}%) kedaluwarsa/dibatalkan — pertimbangkan pengingat bayar atau promo minimum belanja.`
      );
    }
    if (topCities[0]) {
      autoInsights.push(
        `Kota dengan permintaan tertinggi adalah ${topCities[0].city} (${topCities[0].ordersCount} pesanan).`
      );
    }
  }

  return {
    paidRevenue,
    totalOrders,
    paidOrdersCount,
    awaitingVerificationCount,
    pendingPaymentCount: pendingOrders.length,
    expiredOrCancelledCount,
    paymentConversionRate,
    aov,
    pendingPotentialRevenue,
    totalItemsSold,
    totalPromoDiscount,
    promoOrdersCount,
    dailySeries,
    topProducts,
    sizeBreakdown,
    criticalBestSellers,
    slowMovingProducts,
    paymentBreakdown,
    shippingBreakdown: {
      regulerCount,
      instantCount,
      regulerPercent,
      instantPercent,
    },
    topCities,
    autoInsights,
  };
}

export function escapeCsvCell(value: string | number): string {
  const str = neutralizeCsvFormula(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSalesReportCsv(orders: OrderReceipt[]): string {
  const headers = [
    'No. Order',
    'Tanggal',
    'Nama Pembeli',
    'Telepon',
    'Kota',
    'Provinsi',
    'Metode Bayar',
    'Kurir',
    'Status Pembayaran',
    'Status Pesanan',
    'Diskon Promo (IDR)',
    'Ongkos Kirim (IDR)',
    'Total Tagihan (IDR)',
  ];

  const rows = orders.map((o) =>
    [
      o.orderNumber,
      o.createdAt,
      o.customerName,
      o.phone,
      o.city,
      o.province || '',
      o.paymentMethod.toUpperCase(),
      o.shippingMethod,
      o.paymentStatus || 'unpaid',
      o.status || 'pending_payment',
      o.discountAmount || 0,
      o.shippingCost || 0,
      o.totalAmount,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}
