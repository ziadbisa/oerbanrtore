import { createHash, timingSafeEqual } from 'node:crypto';
import type { PaymentMethodId } from '../types.ts';

export type MidtransSnapEnabledPayment =
  | 'other_qris'
  | 'gopay'
  | 'shopeepay'
  | 'bca_va'
  | 'echannel';

const PAYMENT_CHANNEL_MAP: Record<PaymentMethodId, MidtransSnapEnabledPayment[]> = {
  qris: ['other_qris'],
  bca_va: ['bca_va'],
  mandiri_va: ['echannel'],
  gopay: ['gopay'],
  shopeepay: ['shopeepay'],
};

const CANONICAL_DEFAULT_ORIGIN = 'https://www.oerbanstore.my.id';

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
 * Strips retry suffixes (`-Rxxxx`) from a Midtrans `order_id` to get the base OerbanStore order number.
 */
export function normalizeBaseOrderNumber(midtransOrderId: string): string {
  return String(midtransOrderId || '')
    .replace(/-R\d+$/i, '')
    .trim()
    .toUpperCase();
}

/**
 * Returns true if an order's payment deadline has already elapsed.
 */
export function isOrderPaymentExpired(
  paymentExpiresAt?: string | null,
  nowMs: number = Date.now()
): boolean {
  if (!paymentExpiresAt) return false;
  const targetMs = new Date(paymentExpiresAt).getTime();
  if (!Number.isFinite(targetMs)) return false;
  return targetMs <= nowMs;
}

/**
 * Returns true if a Midtrans transaction_status represents a closed/failed Snap attempt
 * whose cached token must not be reused.
 */
export function isMidtransTerminalFailureStatus(transactionStatus?: string | null): boolean {
  const tx = (transactionStatus || '').trim().toLowerCase();
  return tx === 'expire' || tx === 'cancel' || tx === 'deny' || tx === 'failure';
}

/**
 * Strict allowlist for Midtrans `callbacks.finish` origin to prevent open redirects.
 * Only permits configured `VITE_SITE_URL`, the canonical Vercel deployment origin,
 * or localhost/127.0.0.1 when matching the request host.
 */
export function resolveAllowedMidtransFinishOrigin(params: {
  requestedOrigin?: string | null;
  configuredSiteUrl?: string | null;
  requestHost?: string | null;
}): string {
  const allowedOrigins = new Set<string>([CANONICAL_DEFAULT_ORIGIN]);

  if (params.configuredSiteUrl) {
    try {
      const parsed = new URL(params.configuredSiteUrl);
      if (parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        allowedOrigins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed env value
    }
  }

  const host = (params.requestHost || '').trim().toLowerCase();
  if (host) {
    const isLocalHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
    const isCustomDomain = /^(www\.)?oerbanstore\.my\.id$/.test(host);
    const isAllowedVercelPreview = /^oerbanrtore(-[a-z0-9-]+)?\.vercel\.app$/.test(host);
    if (isLocalHost) {
      allowedOrigins.add(`http://${host}`);
    } else if (isCustomDomain || isAllowedVercelPreview) {
      allowedOrigins.add(`https://${host}`);
    }
  }

  if (params.requestedOrigin) {
    try {
      const candidate = new URL(params.requestedOrigin).origin;
      if (allowedOrigins.has(candidate)) {
        return candidate;
      }
    } catch {
      // Fall through to canonical default
    }
  }

  if (params.configuredSiteUrl) {
    try {
      const parsed = new URL(params.configuredSiteUrl);
      if (allowedOrigins.has(parsed.origin)) {
        return parsed.origin;
      }
    } catch {
      // Fall through
    }
  }

  return CANONICAL_DEFAULT_ORIGIN;
}

/**
 * Formats an epoch/Date into Midtrans `expiry.start_time` (`yyyy-MM-dd HH:mm:ss +0700`).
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
 * Computes remaining payment window in minutes (clamped between 1 and maxMinutes, default 60).
 */
export function computeRemainingExpiryMinutes(
  paymentExpiresAt?: string | null,
  nowMs: number = Date.now(),
  maxMinutes: number = 60
): number {
  if (!paymentExpiresAt) return Math.min(60, maxMinutes);
  const targetMs = new Date(paymentExpiresAt).getTime();
  if (!Number.isFinite(targetMs)) return Math.min(60, maxMinutes);
  const diffMins = Math.ceil((targetMs - nowMs) / 60000);
  return Math.max(1, Math.min(maxMinutes, diffMins));
}

/**
 * Computes Midtrans Snap `page_expiry` duration in minutes per docs.midtrans.com bounds
 * (minimum 5 minutes, maximum 7 days = 10080 minutes).
 */
export function computeMidtransPageExpiryMinutes(
  paymentExpiresAt?: string | null,
  nowMs: number = Date.now()
): number {
  const MIN_PAGE_EXPIRY_MINS = 5;
  const MAX_PAGE_EXPIRY_MINS = 7 * 24 * 60;
  if (!paymentExpiresAt) return 24 * 60;
  const targetMs = new Date(paymentExpiresAt).getTime();
  if (!Number.isFinite(targetMs)) return 24 * 60;
  const diffMins = Math.ceil((targetMs - nowMs) / 60000);
  return Math.max(MIN_PAGE_EXPIRY_MINS, Math.min(MAX_PAGE_EXPIRY_MINS, diffMins));
}

export interface MidtransPaymentInstructions {
  paymentType?: string;
  vaBank?: string;
  vaNumber?: string;
  billerCode?: string;
  billKey?: string;
  qrCodeUrl?: string;
  pdfUrl?: string;
  expiryTime?: string;
}

export interface MidtransStatusPayloadLike {
  payment_type?: string | null;
  transaction_id?: string | null;
  va_numbers?: Array<{ bank?: string | null; va_number?: string | null }> | null;
  permata_va_number?: string | null;
  biller_code?: string | null;
  bill_key?: string | null;
  actions?: Array<{ name?: string | null; url?: string | null }> | null;
  pdf_url?: string | null;
  expiry_time?: string | null;
}

const SAFE_MIDTRANS_TX_ID_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

/**
 * Extracts real Virtual Account, Mandiri Bill, and QRIS barcode instructions from
 * Midtrans Get Status API / Snap callback payloads per docs.midtrans.com.
 */
export function extractMidtransPaymentInstructions(
  payload: MidtransStatusPayloadLike | null | undefined,
  isProduction: boolean
): MidtransPaymentInstructions | undefined {
  if (!payload || typeof payload !== 'object') return undefined;

  const paymentType = (payload.payment_type || '').trim().toLowerCase() || undefined;
  let vaBank: string | undefined;
  let vaNumber: string | undefined;

  if (Array.isArray(payload.va_numbers)) {
    const firstVa = payload.va_numbers.find(
      (entry) => entry && typeof entry.va_number === 'string' && entry.va_number.trim()
    );
    if (firstVa?.va_number) {
      vaNumber = firstVa.va_number.trim();
      vaBank = firstVa.bank?.trim().toUpperCase() || 'VIRTUAL ACCOUNT';
    }
  }

  if (!vaNumber && typeof payload.permata_va_number === 'string' && payload.permata_va_number.trim()) {
    vaBank = 'PERMATA';
    vaNumber = payload.permata_va_number.trim();
  }

  const billerCode =
    typeof payload.biller_code === 'string' && payload.biller_code.trim()
      ? payload.biller_code.trim()
      : undefined;
  const billKey =
    typeof payload.bill_key === 'string' && payload.bill_key.trim()
      ? payload.bill_key.trim()
      : undefined;
  if (!vaBank && billerCode && billKey) {
    vaBank = 'MANDIRI';
  }

  let qrCodeUrl: string | undefined;
  if (Array.isArray(payload.actions)) {
    const qrAction = payload.actions.find(
      (a) =>
        a &&
        typeof a.url === 'string' &&
        /^https:\/\/[a-z0-9.-]+\.midtrans\.com\//i.test(a.url.trim()) &&
        /qr-code/i.test(`${a.name || ''} ${a.url}`)
    );
    if (qrAction?.url) {
      qrCodeUrl = qrAction.url.trim();
    }
  }

  const txId = typeof payload.transaction_id === 'string' ? payload.transaction_id.trim() : '';
  if (!qrCodeUrl && paymentType === 'qris' && SAFE_MIDTRANS_TX_ID_REGEX.test(txId)) {
    const base = isProduction
      ? 'https://api.midtrans.com/v2'
      : 'https://api.sandbox.midtrans.com/v2';
    qrCodeUrl = `${base}/qris/${txId}/qr-code`;
  }

  const pdfUrl =
    typeof payload.pdf_url === 'string' &&
    /^https:\/\/app(\.sandbox)?\.midtrans\.com\//i.test(payload.pdf_url.trim())
      ? payload.pdf_url.trim()
      : undefined;

  const expiryTime =
    typeof payload.expiry_time === 'string' && payload.expiry_time.trim()
      ? payload.expiry_time.trim()
      : undefined;

  if (!vaNumber && !billKey && !qrCodeUrl && !pdfUrl) {
    return undefined;
  }

  return {
    paymentType,
    vaBank,
    vaNumber,
    billerCode,
    billKey,
    qrCodeUrl,
    pdfUrl,
    expiryTime,
  };
}

/**
 * Checks whether a cached Midtrans Snap redirect URL matches the currently active environment
 * (Sandbox vs Production) so cross-environment tokens are never reused.
 */
export function isMidtransRedirectUrlForEnvironment(
  redirectUrl: string | null | undefined,
  isProduction: boolean
): boolean {
  if (!redirectUrl) return false;
  return isProduction
    ? /^https:\/\/app\.midtrans\.com\//i.test(redirectUrl.trim())
    : /^https:\/\/app\.sandbox\.midtrans\.com\//i.test(redirectUrl.trim());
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
): 'paid' | 'pending' | 'expired' | 'cancelled' | 'refunded' {
  const tx = (transactionStatus || '').trim().toLowerCase();
  const fraud = (fraudStatus || 'accept').trim().toLowerCase();

  if (tx === 'settlement' || (tx === 'capture' && fraud === 'accept')) {
    return 'paid';
  }
  if (tx === 'expire') {
    return 'expired';
  }
  if (tx === 'cancel' || tx === 'deny' || tx === 'failure') {
    return 'cancelled';
  }
  if (tx === 'refund' || tx === 'partial_refund' || tx === 'chargeback') {
    return 'refunded';
  }
  return 'pending';
}
