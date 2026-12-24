import { getSupabaseAccessToken } from '../lib/supabase';
import type { OrderStatus, PaymentStatus } from '../types';

declare global {
  interface Window {
    snap?: {
      pay: (
        snapToken: string,
        callbacks?: {
          onSuccess?: (result: Record<string, unknown>) => void;
          onPending?: (result: Record<string, unknown>) => void;
          onError?: (result: Record<string, unknown>) => void;
          onClose?: () => void;
        }
      ) => void;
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
  transactionStatus?: string;
  paymentType?: string;
  transactionId?: string;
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
