import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isSafeInternalPath,
  neutralizeCsvFormula,
  resolveSafePostAuthRedirect,
  sanitizeSafeAssetUrl,
} from './security.ts';
import { buildSalesReportCsv } from './salesReport.ts';

test('isSafeInternalPath allows internal relative routes and blocks open-redirect vectors', () => {
  assert.equal(isSafeInternalPath('/'), true);
  assert.equal(isSafeInternalPath('/koleksi?kategori=Pria'), true);
  assert.equal(isSafeInternalPath('/produk/acid-hoodie-sand?size=L'), true);

  assert.equal(isSafeInternalPath(''), false);
  assert.equal(isSafeInternalPath(null), false);
  assert.equal(isSafeInternalPath('//evil.example.com/phish'), false);
  assert.equal(isSafeInternalPath('/\\evil.example.com'), false);
  assert.equal(isSafeInternalPath('https://evil.example.com'), false);
  assert.equal(isSafeInternalPath('javascript:alert(1)'), false);
  assert.equal(isSafeInternalPath('/koleksi\nSet-Cookie: x=1'), false);
});

test('resolveSafePostAuthRedirect enforces role separation and prevents open redirect', () => {
  assert.equal(resolveSafePostAuthRedirect('/checkout', false), '/checkout');
  assert.equal(resolveSafePostAuthRedirect('/admin/settings', false), '/');
  assert.equal(resolveSafePostAuthRedirect('//evil.example.com', false), '/');
  assert.equal(resolveSafePostAuthRedirect('/login', false), '/');

  assert.equal(resolveSafePostAuthRedirect('/admin/pesanan', true), '/admin/pesanan');
  assert.equal(resolveSafePostAuthRedirect('/checkout', true), '/admin/dashboard');
  assert.equal(resolveSafePostAuthRedirect('https://evil.example.com', true), '/admin/dashboard');
});

test('sanitizeSafeAssetUrl allows https, localhost, and internal paths while rejecting unsafe schemes', () => {
  assert.equal(
    sanitizeSafeAssetUrl('https://dxvxprbkruyqnlqtlgmz.supabase.co/storage/v1/object/public/proof.webp'),
    'https://dxvxprbkruyqnlqtlgmz.supabase.co/storage/v1/object/public/proof.webp'
  );
  assert.equal(sanitizeSafeAssetUrl('/assets/product.webp'), '/assets/product.webp');
  assert.equal(sanitizeSafeAssetUrl('http://localhost:3000/test.webp'), 'http://localhost:3000/test.webp');

  assert.equal(sanitizeSafeAssetUrl('javascript:alert(document.cookie)'), null);
  assert.equal(sanitizeSafeAssetUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeSafeAssetUrl('http://evil.example.com/tracker.png'), null);
});

test('neutralizeCsvFormula and buildSalesReportCsv block spreadsheet formula injection', () => {
  assert.equal(neutralizeCsvFormula('=CMD|\' /C calc\'!A0'), '\'=CMD|\' /C calc\'!A0');
  assert.equal(neutralizeCsvFormula('+SUM(A1:A2)'), '\'+SUM(A1:A2)');
  assert.equal(neutralizeCsvFormula('@IMPORTXML("http://evil")'), '\'@IMPORTXML("http://evil")');
  assert.equal(neutralizeCsvFormula(-25000), '-25000');
  assert.equal(neutralizeCsvFormula('-15000'), '-15000');

  const csv = buildSalesReportCsv([
    {
      orderNumber: 'OER-2026-9999',
      createdAt: '20 Des 2026, 15:00',
      customerName: '=HYPERLINK("http://evil.com","Klik")',
      phone: '+628123456789',
      address: 'Jl. Sudirman',
      city: '@Jakarta',
      postalCode: '12190',
      paymentMethod: 'qris',
      paymentCode: 'QRIS-1',
      shippingMethod: 'reguler',
      shippingCost: 20000,
      discountAmount: 0,
      totalAmount: 209000,
      status: 'pending_payment',
      statusStep: 0,
      items: [],
    },
  ]);

  assert.ok(csv.includes('"\'=HYPERLINK(""http://evil.com"",""Klik"")"'));
  assert.ok(csv.includes("'+628123456789"));
  assert.ok(csv.includes("'@Jakarta"));
});
