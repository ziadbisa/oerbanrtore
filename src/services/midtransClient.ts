import { getSupabaseAccessToken } from '../lib/supabase';
import type { OrderStatus, PaymentMethodId, PaymentStatus } from '../types';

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

export interface MidtransSnapCallbackResult extends Record<string, unknown> {
  status_code?: string;
  transaction_status?: string;
  payment_type?: string;
  transaction_id?: string;
  order_id?: string;
  va_numbers?: Array<{ bank?: string; va_number?: string }>;
  permata_va_number?: string;
  biller_code?: string;
  bill_key?: string;
  pdf_url?: string;
  expiry_time?: string;
}

interface MidtransSnapCallbacks {
  onSuccess?: (result: MidtransSnapCallbackResult) => void;
  onPending?: (result: MidtransSnapCallbackResult) => void;
  onError?: (result: MidtransSnapCallbackResult) => void;
  onClose?: () => void;
}

interface MidtransSnapEmbedOptions extends MidtransSnapCallbacks {
  embedId: string;
}

declare global {
  interface Window {
    snap?: {
      pay: (snapToken: string, callbacks?: MidtransSnapCallbacks) => void;
      embed?: (snapToken: string, options: MidtransSnapEmbedOptions) => void;
      hide?: () => void;
    };
  }
}

export interface MidtransSessionResult {
  configured: boolean;
  orderNumber: string;
  midtransOrderId?: string;
  token: string;
  redirectUrl: string;
  clientKey: string;
  isProduction: boolean;
}

export interface MidtransSyncResult {
  synced: boolean;
  outcome: 'paid' | 'pending' | 'expired' | 'cancelled' | 'refunded';
  isProduction?: boolean;
  transactionStatus?: string;
  paymentType?: string;
  transactionId?: string;
  paymentDetails?: MidtransPaymentInstructions;
  message?: string;
  result?: {
    status?: OrderStatus;
    statusStep?: number;
    paymentStatus?: PaymentStatus;
    midtransTransactionStatus?: string;
    midtransPaymentType?: string;
    midtransTransactionId?: string;
  };
}

export interface MidtransSandboxSimulatorMeta {
  title: string;
  url: string;
  stepHint: string;
}

export function getMidtransSandboxSimulatorMeta(
  paymentMethod: PaymentMethodId,
  paymentType?: string
): MidtransSandboxSimulatorMeta {
  const normalizedType = (paymentType || '').trim().toLowerCase();
  if (normalizedType === 'qris' || paymentMethod === 'qris') {
    return {
      title: 'Buka Simulator QRIS Midtrans',
      url: 'https://simulator.sandbox.midtrans.com/openapi/qris/index',
      stepHint:
        'Salin URL gambar QRIS di atas (atau klik kanan Copy Image Address pada barcode), tempel di Simulator QRIS lalu klik Scan QR -> Pay.',
    };
  }
  if (normalizedType === 'echannel' || paymentMethod === 'mandiri_va') {
    return {
      title: 'Buka Simulator Mandiri Bill / VA',
      url: 'https://simulator.sandbox.midtrans.com/openapi/va/index?bank=mandiri',
      stepHint:
        'Masukkan Company Code (70012) dan Bill Key / Nomor VA Mandiri yang muncul, klik Inquire -> Pay.',
    };
  }
  if (paymentMethod === 'bca_va' || normalizedType === 'bank_transfer') {
    return {
      title: 'Buka Simulator BCA Virtual Account',
      url: 'https://simulator.sandbox.midtrans.com/bca/va/index',
      stepHint:
        'Salin Nomor Virtual Account BCA yang muncul, tempel di Simulator BCA VA lalu klik Inquire -> Pay.',
    };
  }
  return {
    title: 'Buka Portal Simulator Midtrans',
    url: 'https://simulator.sandbox.midtrans.com/',
    stepHint:
      'Pilih kanal e-wallet (GoPay / ShopeePay) di Portal Simulator Midtrans lalu selesaikan pembayaran simulasi.',
  };
}

export function extractPaymentInstructionsFromSnapCallback(
  result: MidtransSnapCallbackResult | undefined,
  isProduction: boolean
): MidtransPaymentInstructions | undefined {
  if (!result || typeof result !== 'object') return undefined;
  const paymentType =
    typeof result.payment_type === 'string' ? result.payment_type.trim().toLowerCase() : undefined;

  let vaBank: string | undefined;
  let vaNumber: string | undefined;
  if (Array.isArray(result.va_numbers) && result.va_numbers[0]?.va_number) {
    vaNumber = String(result.va_numbers[0].va_number).trim();
    vaBank = String(result.va_numbers[0].bank || 'VIRTUAL ACCOUNT').trim().toUpperCase();
  } else if (typeof result.permata_va_number === 'string' && result.permata_va_number.trim()) {
    vaBank = 'PERMATA';
    vaNumber = result.permata_va_number.trim();
  }

  const billerCode =
    typeof result.biller_code === 'string' && result.biller_code.trim()
      ? result.biller_code.trim()
      : undefined;
  const billKey =
    typeof result.bill_key === 'string' && result.bill_key.trim()
      ? result.bill_key.trim()
      : undefined;
  if (!vaBank && billerCode && billKey) {
    vaBank = 'MANDIRI';
  }

  const txId = typeof result.transaction_id === 'string' ? result.transaction_id.trim() : '';
  const qrCodeUrl =
    paymentType === 'qris' && /^[a-zA-Z0-9_-]{8,128}$/.test(txId)
      ? `${
          isProduction ? 'https://api.midtrans.com/v2' : 'https://api.sandbox.midtrans.com/v2'
        }/qris/${txId}/qr-code`
      : undefined;

  const pdfUrl =
    typeof result.pdf_url === 'string' &&
    /^https:\/\/app(\.sandbox)?\.midtrans\.com\//i.test(result.pdf_url.trim())
      ? result.pdf_url.trim()
      : undefined;

  const expiryTime =
    typeof result.expiry_time === 'string' && result.expiry_time.trim()
      ? result.expiry_time.trim()
      : undefined;

  if (!vaNumber && !billKey && !qrCodeUrl && !pdfUrl) return undefined;
  return { paymentType, vaBank, vaNumber, billerCode, billKey, qrCodeUrl, pdfUrl, expiryTime };
}

let loadedSnapUrl: string | null = null;

export function loadMidtransSnapScript(clientKey: string, isProduction: boolean): Promise<boolean> {
  if (typeof window === 'undefined' || !clientKey) {
    return Promise.resolve(false);
  }
  const targetSrc = isProduction
    ? 'https://app.midtrans.com/snap/snap.js'
    : 'https://app.sandbox.midtrans.com/snap/snap.js';

  if (window.snap && loadedSnapUrl === targetSrc) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const existing = document.getElementById('midtrans-snap-script') as HTMLScriptElement | null;
    if (existing && existing.src === targetSrc && window.snap) {
      loadedSnapUrl = targetSrc;
      resolve(true);
      return;
    }
    if (existing) {
      existing.remove();
    }

    const script = document.createElement('script');
    script.id = 'midtrans-snap-script';
    script.src = targetSrc;
    script.setAttribute('data-client-key', clientKey);
    script.async = true;
    script.onload = () => {
      loadedSnapUrl = targetSrc;
      resolve(Boolean(window.snap));
    };
    script.onerror = () => {
      resolve(false);
    };
    document.body.appendChild(script);
  });
}

export async function createMidtransSession(
  orderNumber: string,
  forceRefresh = false
): Promise<MidtransSessionResult> {
  const token = await getSupabaseAccessToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('/api/midtrans-create-transaction', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      orderNumber,
      forceRefresh,
      origin: typeof window !== 'undefined' ? window.location.origin : undefined,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<MidtransSessionResult> & {
    error?: string;
  };
  if (!res.ok || !data.token || !data.redirectUrl) {
    throw new Error(data.error || 'Gagal menyiapkan pembayaran Midtrans.');
  }

  return data as MidtransSessionResult;
}

export async function syncMidtransStatus(orderNumber: string): Promise<MidtransSyncResult> {
  const token = await getSupabaseAccessToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('/api/midtrans-sync-status', {
    method: 'POST',
    headers,
    body: JSON.stringify({ orderNumber }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<MidtransSyncResult> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengecek status pembayaran Midtrans.');
  }
  return data as MidtransSyncResult;
}
