import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_ADMIN_SETTINGS,
  mergeAdminSettings,
  validatePasswordChange,
} from './adminSettings.ts';

test('mergeAdminSettings preserves defaults while applying partial updates', () => {
  const merged = mergeAdminSettings({
    storefront: {
      ...DEFAULT_ADMIN_SETTINGS.storefront,
      storeName: 'URBANSTORE ID',
      operationalStatus: 'maintenance',
    },
    products: {
      ...DEFAULT_ADMIN_SETTINGS.products,
      lowStockThreshold: 5,
    },
  });

  assert.equal(merged.storefront.storeName, 'URBANSTORE ID');
  assert.equal(merged.storefront.operationalStatus, 'maintenance');
  assert.equal(merged.products.lowStockThreshold, 5);
  assert.equal(merged.orders.freeShippingMinSubtotal, 500000);
  assert.equal(merged.orders.paymentGatewayEnabled, false);

  const enabledGateway = mergeAdminSettings({
    orders: {
      ...DEFAULT_ADMIN_SETTINGS.orders,
      paymentGatewayEnabled: true,
    },
  });
  assert.equal(enabledGateway.orders.paymentGatewayEnabled, true);
});

test('validatePasswordChange enforces minimum length and matching confirmation', () => {
  assert.deepEqual(validatePasswordChange('short', 'short'), {
    valid: false,
    error: 'Kata sandi baru minimal 8 karakter.',
  });
  assert.deepEqual(validatePasswordChange('         ', '         '), {
    valid: false,
    error: 'Kata sandi baru minimal 8 karakter.',
  });
  assert.deepEqual(validatePasswordChange('StrongPass123', 'Mismatch123'), {
    valid: false,
    error: 'Konfirmasi kata sandi tidak cocok.',
  });
  assert.deepEqual(validatePasswordChange('StrongPass123', 'StrongPass123'), {
    valid: true,
  });
});
