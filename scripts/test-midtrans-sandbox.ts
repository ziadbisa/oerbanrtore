import dotenv from 'dotenv';
import { computeMidtransSignature } from '../src/utils/midtrans.ts';
import {
  detectMidtransEnvironmentMismatch,
  handleMidtransWebhook,
} from '../server/midtransService.ts';

dotenv.config({ override: true });

function readEnv(key: string): string {
  return (process.env[key] || '').trim();
}

async function main() {
  const isProdRaw = readEnv('MIDTRANS_IS_PRODUCTION').toLowerCase();
  const isProduction = isProdRaw === 'true';
  const serverKey = isProduction
    ? readEnv('MIDTRANS_SERVER_KEY')
    : readEnv('MIDTRANS_SERVER_KEY_SB') || readEnv('MIDTRANS_SERVER_KEY');
  const clientKey = isProduction
    ? readEnv('MIDTRANS_CLIENT_KEY')
    : readEnv('MIDTRANS_CLIENT_KEY_SB') || readEnv('MIDTRANS_CLIENT_KEY');
  const serviceRoleKey = readEnv('SUPABASE_SERVICE_ROLE_KEY');

  console.log('=== OerbanStore Midtrans Sandbox Verification ===');
  console.log(`MIDTRANS_IS_PRODUCTION : ${isProdRaw || '(unset -> false)'}`);
  console.log(
    `ACTIVE SERVER KEY      : ${
      !serverKey || serverKey.includes('YOUR_')
        ? 'MISSING'
        : serverKey.startsWith('SB-Mid-')
          ? 'SANDBOX (SB-Mid-server-...)'
          : serverKey.startsWith('Mid-')
            ? 'PRODUCTION (Mid-server-...)'
            : 'SET (custom format)'
    }`
  );
  console.log(
    `ACTIVE CLIENT KEY      : ${
      !clientKey || clientKey.includes('YOUR_')
        ? 'MISSING'
        : clientKey.startsWith('SB-Mid-')
          ? 'SANDBOX (SB-Mid-client-...)'
          : clientKey.startsWith('Mid-')
            ? 'WARNING: starts with Mid-client-... (tanpa prefix SB-)'
            : 'SET (custom format)'
    }`
  );
  console.log(
    `SUPABASE_SERVICE_ROLE  : ${
      !serviceRoleKey || serviceRoleKey.includes('YOUR_') ? 'MISSING' : 'SET'
    }`
  );

  if (!serverKey || serverKey.includes('YOUR_')) {
    console.error('\n[FAIL] MIDTRANS_SERVER_KEY_SB / MIDTRANS_SERVER_KEY belum diisi di .env.');
    process.exit(1);
  }

  if (isProduction || serverKey.startsWith('Mid-')) {
    console.error(
      '\n[BLOCKED] Skrip ini khusus untuk uji Midtrans SANDBOX.\n' +
        'Saat ini .env masih memakai Server Key Production atau MIDTRANS_IS_PRODUCTION="true".\n' +
        'Set di .env dengan kunci dari https://dashboard.sandbox.midtrans.com/settings/config_info:\n' +
        '  MIDTRANS_SERVER_KEY_SB="SB-Mid-server-..."\n' +
        '  MIDTRANS_CLIENT_KEY_SB="SB-Mid-client-..."\n' +
        '  MIDTRANS_IS_PRODUCTION="false"'
    );
    process.exit(2);
  }

  if (clientKey && !clientKey.startsWith('SB-Mid-')) {
    console.warn(
      '\n[WARN] MIDTRANS_CLIENT_KEY_SB tidak berawalan "SB-Mid-client-".\n' +
        '       Snap popup di browser (snap.js) memerlukan Sandbox Client Key berawalan "SB-Mid-client-...".\n' +
        '       Pastikan prefix "SB-" tidak terpotong saat menyalin dari Dashboard Sandbox Midtrans!'
    );
  }

  const serverMismatch = detectMidtransEnvironmentMismatch({
    serverKey,
    isProduction,
  });
  if (serverMismatch) {
    console.error(`\n[FAIL] ${serverMismatch}`);
    process.exit(1);
  }

  // 1. Live Sandbox Snap API Test
  const probeOrderId = `OER-SB-PROBE-${Date.now()}`;
  const auth = Buffer.from(`${serverKey}:`).toString('base64');
  console.log(`\n[1/3] Menguji Midtrans Sandbox Snap API (${probeOrderId})...`);
  const snapRes = await fetch('https://app.sandbox.midtrans.com/snap/v1/transactions', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: probeOrderId,
        gross_amount: 10000,
      },
      item_details: [
        {
          id: 'PROBE-TEST',
          price: 10000,
          quantity: 1,
          name: 'OerbanStore Sandbox Test Item',
        },
      ],
      customer_details: {
        first_name: 'Sandbox Tester',
        email: 'tester@oerbanstore.my.id',
        phone: '081234567890',
      },
      enabled_payments: ['other_qris', 'bca_va', 'echannel', 'gopay', 'shopeepay'],
    }),
    signal: AbortSignal.timeout(15000),
  });

  const snapBody = (await snapRes.json().catch(() => ({}))) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  };

  if (!snapRes.ok || !snapBody.token || !snapBody.redirect_url) {
    console.error(
      `[FAIL] Midtrans Sandbox Snap menolak request (HTTP ${snapRes.status}):`,
      snapBody.error_messages || snapBody
    );
    process.exit(1);
  }
  console.log(`[PASS] Snap Token dibuat (HTTP ${snapRes.status})`);
  console.log(`       Snap Redirect URL: ${snapBody.redirect_url}`);

  // 2. Local Signed Webhook Probe Test (same payload format as Midtrans Dashboard Test Notification)
  console.log('\n[2/3] Menguji handler webhook lokal dengan SHA-512 signature...');
  const testOrderId = `payment_notif_test_SB_${Date.now()}`;
  const sig = computeMidtransSignature(testOrderId, '200', '10000.00', serverKey);
  const webhookRes = await handleMidtransWebhook({
    order_id: testOrderId,
    status_code: '200',
    gross_amount: '10000.00',
    signature_key: sig,
    transaction_status: 'settlement',
  });
  if (webhookRes.status !== 200) {
    console.error('[FAIL] Webhook probe gagal:', webhookRes);
    process.exit(1);
  }
  console.log('[PASS] Handler /api/midtrans-webhook memverifikasi signature SHA-512 -> HTTP 200 OK');

  // 3. Summary
  console.log('\n[3/3] Selesai! Midtrans SANDBOX siap dipakai untuk uji transaksi penuh.');
  console.log('      Buka Snap Redirect URL di atas, lalu simulasikan bayar via:');
  console.log('      https://simulator.sandbox.midtrans.com/');
}

main().catch((err) => {
  console.error('[ERROR]', err instanceof Error ? err.message : err);
  process.exit(1);
});
