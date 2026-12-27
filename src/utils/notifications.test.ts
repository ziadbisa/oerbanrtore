import assert from 'node:assert/strict';
import test from 'node:test';
import type { OrderReceipt, Product } from '../types.ts';
import { buildRoleNotifications, computeSafeCartCount } from './notifications.ts';

const SAMPLE_PRODUCTS: Product[] = [
  {
    id: 'boxy-tee-charcoal',
    slug: 'heavyweight-boxy-tee-charcoal',
    name: 'Heavyweight Boxy Tee - Charcoal',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Tees'],
    price: 189000,
    rating: 4.9,
    soldCount: 78,
    image: '/sample-1.webp',
    imageAlt: 'Tee',
    fabricSpec: '24s',
    fitSilhouette: 'Boxy',
    description: 'Sample',
    colorway: 'Charcoal',
    isActive: true,
    stockBySize: { S: 1, M: 5, L: 5, XL: 5 },
    measurements: {
      S: { size: 'S', chest: 52, length: 68, shoulder: 50, sleeve: 22 },
      M: { size: 'M', chest: 55, length: 71, shoulder: 53, sleeve: 23 },
      L: { size: 'L', chest: 58, length: 74, shoulder: 56, sleeve: 24 },
      XL: { size: 'XL', chest: 62, length: 77, shoulder: 59, sleeve: 25 },
    },
  },
  {
    id: 'utility-jacket-stone',
    slug: 'cropped-utility-jacket-stone-grey',
    name: 'Cropped Utility Jacket - Stone Grey',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Outerwear'],
    price: 349000,
    rating: 5.0,
    soldCount: 142,
    image: '/sample-2.webp',
    imageAlt: 'Jacket',
    fabricSpec: 'Twill',
    fitSilhouette: 'Cropped',
    description: 'Sample',
    colorway: 'Stone Grey',
    isActive: true,
    stockBySize: { S: 5, M: 5, L: 5, XL: 5 },
    measurements: {
      S: { size: 'S', chest: 54, length: 58, shoulder: 48, sleeve: 59 },
      M: { size: 'M', chest: 57, length: 61, shoulder: 50, sleeve: 61 },
      L: { size: 'L', chest: 60, length: 64, shoulder: 53, sleeve: 63 },
      XL: { size: 'XL', chest: 63, length: 66, shoulder: 55, sleeve: 64 },
    },
  },
];

test('computeSafeCartCount returns 0 when cart is empty or holds stale/inactive products', () => {
  assert.equal(computeSafeCartCount([], SAMPLE_PRODUCTS), 0);
  assert.equal(
    computeSafeCartCount([{ productId: 'non-existent-sku', quantity: 2 }], SAMPLE_PRODUCTS),
    0
  );
  assert.equal(
    computeSafeCartCount(
      [
        { productId: SAMPLE_PRODUCTS[0].id, quantity: 0 },
        { productId: SAMPLE_PRODUCTS[1].id, quantity: 2 },
      ],
      SAMPLE_PRODUCTS
    ),
    2
  );
});

test('buildRoleNotifications returns guest promo/system items and admin verify/stock items', () => {
  const guestNotifs = buildRoleNotifications({
    isAuthenticated: false,
    isAdmin: false,
    userOrders: [],
    latestOrder: null,
    products: SAMPLE_PRODUCTS,
  });
  assert.equal(guestNotifs.some((n) => n.category === 'promo'), true);
  assert.equal(guestNotifs.some((n) => n.category === 'system'), true);

  const sampleAdminOrder: OrderReceipt = {
    id: 'ord-1',
    orderNumber: 'OER-2026-9999',
    createdAt: '14 Des 2026',
    customerName: 'Budi',
    phone: '081234567890',
    address: 'Jl. Sudirman',
    city: 'Jakarta',
    postalCode: '12190',
    paymentMethod: 'qris',
    paymentCode: 'QRIS-1',
    shippingMethod: 'reguler',
    shippingCost: 0,
    discountAmount: 0,
    totalAmount: 189000,
    items: [],
    status: 'pending_payment',
    statusStep: 0,
    paymentStatus: 'awaiting_verification',
  };

  const adminNotifs = buildRoleNotifications({
    isAuthenticated: true,
    isAdmin: true,
    userOrders: [],
    latestOrder: null,
    adminOrders: [sampleAdminOrder],
    products: SAMPLE_PRODUCTS,
  });

  assert.equal(adminNotifs.some((n) => n.id === 'admin-verify-OER-2026-9999'), true);
  assert.equal(adminNotifs.some((n) => n.category === 'stock'), true);
});

test('buildRoleNotifications respects custom lowStockThreshold and freeShippingMinSubtotal', () => {
  const customGuest = buildRoleNotifications({
    isAuthenticated: false,
    isAdmin: false,
    userOrders: [],
    latestOrder: null,
    products: SAMPLE_PRODUCTS,
    freeShippingMinSubtotal: 750000,
  });
  const shippingNotif = customGuest.find((n) => n.id === 'store-system-shipping');
  assert.ok(shippingNotif?.message.includes('750.000'));

  // With threshold 5, both sample products have at least one size <= 5; with threshold 1, only 1 does
  const adminHighThreshold = buildRoleNotifications({
    isAuthenticated: true,
    isAdmin: true,
    userOrders: [],
    latestOrder: null,
    adminOrders: [],
    products: SAMPLE_PRODUCTS,
    lowStockThreshold: 5,
  });
  const stockNotifsHigh = adminHighThreshold.filter((n) => n.category === 'stock');
  assert.equal(stockNotifsHigh.length, 2);

  const adminLowThreshold = buildRoleNotifications({
    isAuthenticated: true,
    isAdmin: true,
    userOrders: [],
    latestOrder: null,
    adminOrders: [],
    products: SAMPLE_PRODUCTS,
    lowStockThreshold: 1,
  });
  const stockNotifsLow = adminLowThreshold.filter((n) => n.category === 'stock');
  assert.equal(stockNotifsLow.length, 1);
});
