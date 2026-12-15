import assert from 'node:assert/strict';
import test from 'node:test';
import type { OrderReceipt, Product } from '../types.ts';
import {
  buildSalesReportCsv,
  computeSalesReportMetrics,
  filterOrdersByPeriod,
  filterOrdersForProduct,
} from './salesReport.ts';

const SAMPLE_PRODUCTS: Product[] = [
  {
    id: 'tee-1',
    slug: 'boxy-tee',
    name: 'Heavyweight Boxy Tee',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Tees'],
    price: 200000,
    rating: 5.0,
    soldCount: 10,
    image: '/a.webp',
    imageAlt: 'Tee',
    fabricSpec: '24s',
    fitSilhouette: 'Boxy',
    description: 'Desc',
    colorway: 'Black',
    isActive: true,
    stockBySize: { S: 5, M: 1, L: 4, XL: 4 },
    measurements: {
      S: { size: 'S', chest: 52, length: 68, shoulder: 50, sleeve: 22 },
      M: { size: 'M', chest: 55, length: 71, shoulder: 53, sleeve: 23 },
      L: { size: 'L', chest: 58, length: 74, shoulder: 56, sleeve: 24 },
      XL: { size: 'XL', chest: 62, length: 77, shoulder: 59, sleeve: 25 },
    },
  },
  {
    id: 'jacket-2',
    slug: 'utility-jacket',
    name: 'Utility Jacket',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Outerwear'],
    price: 350000,
    rating: 5.0,
    soldCount: 0,
    image: '/b.webp',
    imageAlt: 'Jacket',
    fabricSpec: 'Twill',
    fitSilhouette: 'Cropped',
    description: 'Desc',
    colorway: 'Stone',
    isActive: true,
    stockBySize: { S: 3, M: 3, L: 3, XL: 3 },
    measurements: {
      S: { size: 'S', chest: 54, length: 58, shoulder: 48, sleeve: 59 },
      M: { size: 'M', chest: 57, length: 61, shoulder: 50, sleeve: 61 },
      L: { size: 'L', chest: 60, length: 64, shoulder: 53, sleeve: 63 },
      XL: { size: 'XL', chest: 63, length: 66, shoulder: 55, sleeve: 64 },
    },
  },
];

const SAMPLE_ORDERS: OrderReceipt[] = [
  {
    id: 'o1',
    orderNumber: 'OER-2026-0001',
    createdAt: '15 Des 2026',
    createdAtIso: '2026-12-15T10:00:00.000Z',
    customerName: 'Andi',
    phone: '081234567890',
    address: 'Jl. Merdeka',
    city: 'Jakarta Selatan',
    province: 'DKI Jakarta',
    postalCode: '12190',
    paymentMethod: 'qris',
    paymentCode: 'QRIS-1',
    shippingMethod: 'reguler',
    shippingCost: 0,
    discountAmount: 20000,
    totalAmount: 380000,
    items: [
      {
        productId: 'tee-1',
        name: 'Heavyweight Boxy Tee',
        size: 'L',
        quantity: 2,
        unitPrice: 200000,
        image: '/a.webp',
      },
    ],
    status: 'packed',
    statusStep: 1,
    paymentStatus: 'paid',
  },
  {
    id: 'o2',
    orderNumber: 'OER-2026-0002',
    createdAt: '01 Des 2026',
    createdAtIso: '2026-12-01T10:00:00.000Z',
    customerName: 'Sinta',
    phone: '081299998888',
    address: 'Jl. Dago',
    city: 'Kota Bandung',
    province: 'Jawa Barat',
    postalCode: '40135',
    paymentMethod: 'bca_va',
    paymentCode: 'BCA-2',
    shippingMethod: 'instant',
    shippingCost: 35000,
    discountAmount: 0,
    totalAmount: 235000,
    items: [],
    status: 'expired',
    statusStep: 0,
    paymentStatus: 'unpaid',
  },
];

test('filterOrdersByPeriod and computeSalesReportMetrics aggregate KPIs and insights accurately', () => {
  const nowMs = new Date('2026-12-15T12:00:00.000Z').getTime();
  const last7Days = filterOrdersByPeriod(SAMPLE_ORDERS, '7d', nowMs);
  assert.equal(last7Days.length, 1);

  const metrics = computeSalesReportMetrics(SAMPLE_ORDERS, SAMPLE_PRODUCTS, 2);
  assert.equal(metrics.paidRevenue, 380000);
  assert.equal(metrics.totalOrders, 2);
  assert.equal(metrics.paidOrdersCount, 1);
  assert.equal(metrics.expiredOrCancelledCount, 1);
  assert.equal(metrics.paymentConversionRate, 50);
  assert.equal(metrics.aov, 380000);
  assert.equal(metrics.totalItemsSold, 2);
  assert.equal(metrics.criticalBestSellers.length, 1);
  assert.equal(metrics.slowMovingProducts.length, 1);
  assert.equal(metrics.topCities[0].ordersCount, 1);
  assert.ok(metrics.autoInsights.length >= 3);
});

test('buildSalesReportCsv generates BOM-prefixed CSV with order rows', () => {
  const csv = buildSalesReportCsv(SAMPLE_ORDERS);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.match(csv, /OER-2026-0001/);
  assert.match(csv, /Jakarta Selatan/);
});

test('filterOrdersForProduct scopes orders and revenue to the selected product', () => {
  const scoped = filterOrdersForProduct(SAMPLE_ORDERS, 'tee-1');
  assert.equal(scoped.length, 1);
  assert.equal(scoped[0].totalAmount, 400000);
});
