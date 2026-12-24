import { createHash, timingSafeEqual } from 'node:crypto';
import type { PaymentMethodId } from '../types.ts';

export type MidtransSnapEnabledPayment =
  | 'other_qris'
  | 'gopay'
  | 'shopeepay'
  | 'bca_va'
  | 'echannel';

const PAYMENT_CHANNEL_MAP: Record<PaymentMethodId, MidtransSnapEnabledPayment[]> = {
  qris: ['other_qris', 'gopay'],
  bca_va: ['bca_va'],
  mandiri_va: ['echannel'],
  gopay: ['gopay'],
  shopeepay: ['shopeepay'],
};

/**
 * Maps OerbanStore payment method identifiers to Midtrans Snap `enabled_payments`.
 */
export function mapPaymentMethodToMidtransChannels(
  method?: PaymentMethodId | string | null
): MidtransSnapEnabledPayment[] {
  if (method && method in PAYMENT_CHANNEL_MAP) {
    return PAYMENT_CHANNEL_MAP[method as PaymentMethodId];
  }
  return ['other_qris', 'bca_va', 'echannel', 'gopay', 'shopeepay'];
}

/**
 * Formats an epoch/Date into Midtrans `custom_expiry.start_time` (`yyyy-MM-dd HH:mm:ss +0700`).
 */
export function formatMidtransTimestampWib(dateInput: Date | number = new Date()): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const wibMs = date.getTime() + 7 * 60 * 60 * 1000;
  const wib = new Date(wibMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())} ${pad(
    wib.getUTCHours()
  )}:${pad(wib.getUTCMinutes())}:${pad(wib.getUTCSeconds())} +0700`;
}

/**
 * Computes remaining payment window in minutes (clamped between 5 and 60 minutes).
 */
export function computeRemainingExpiryMinutes(
  paymentExpiresAt?: string | null,
  nowMs: number = Date.now()
): number {
  if (!paymentExpiresAt) return 60;
  const targetMs = new Date(paymentExpiresAt).getTime();
  if (!Number.isFinite(targetMs)) return 60;
  const diffMins = Math.ceil((targetMs - nowMs) / 60000);
  return Math.max(5, Math.min(60, diffMins));
}

/**
 * Computes the official Midtrans SHA-512 webhook signature:
 * SHA512(order_id + status_code + gross_amount + serverKey)
 */
export function computeMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string | number,
  serverKey: string
): string {
  const payload = `${orderId}${statusCode}${grossAmount}${serverKey}`;
  return createHash('sha512').update(payload, 'utf8').digest('hex');
}

/**
 * Constant-time verification of Midtrans webhook `signature_key`.
 */
export function verifyMidtransWebhookSignature(params: {
  orderId: string;
  statusCode: string;
  grossAmount: string | number;
  signatureKey: string;
  serverKey: string;
}): boolean {
  const { orderId, statusCode, grossAmount, signatureKey, serverKey } = params;
  if (!orderId || !statusCode || grossAmount === undefined || !signatureKey || !serverKey) {
    return false;
  }
  const expected = computeMidtransSignature(orderId, statusCode, grossAmount, serverKey);
  const actualBuf = Buffer.from(signatureKey.trim().toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Normalizes Midtrans `gross_amount` strings (e.g. `"209000.00"`) into integer IDR.
 */
export function parseMidtransGrossAmount(grossAmount: string | number | undefined): number {
  const num = Number(grossAmount);
  if (!Number.isFinite(num) || num < 0) return -1;
  return Math.round(num);
}

/**
 * Maps Midtrans transaction_status + fraud_status to OerbanStore payment/order state.
 */
export function mapMidtransStatusToOrderOutcome(
  transactionStatus?: string | null,
  fraudStatus?: string | null
): 'paid' | 'pending' | 'expired' | 'cancelled' {
  const tx = (transactionStatus || '').trim().toLowerCase();
  const fraud = (fraudStatus || 'accept').trim().toLowerCase();

  if (tx === 'settlement' || (tx === 'capture' && fraud === 'accept')) {
    return 'paid';
  }
  if (tx === 'expire') {
    return 'expired';
  }
  if (tx === 'cancel' || tx === 'deny') {
    return 'cancelled';
  }
  return 'pending';
}
