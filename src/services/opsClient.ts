import { getSupabaseAccessToken } from '../lib/supabase';
import {
  LiveCourierRateOption,
  RegionalShippingQuote,
  calculateRegionalShippingQuote,
} from '../utils/shippingZones';

export interface ShippingRatesResponse {
  quote: RegionalShippingQuote;
  liveRates: LiveCourierRateOption[];
  biteshipConfigured: boolean;
}

export async function fetchShippingRatesApi(params: {
  province?: string;
  city?: string;
  postalCode?: string;
  subtotal: number;
  itemCount: number;
  regulerBaseCost?: number;
  instantBaseCost?: number;
  freeShippingMinSubtotal?: number;
}): Promise<ShippingRatesResponse> {
  const fallbackQuote = calculateRegionalShippingQuote(params);
  try {
    const res = await fetch('/api/ops?action=shipping-rates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      return { quote: fallbackQuote, liveRates: [], biteshipConfigured: false };
    }
    const data = (await res.json()) as Partial<ShippingRatesResponse>;
    return {
      quote: data.quote || fallbackQuote,
      liveRates: Array.isArray(data.liveRates) ? data.liveRates : [],
      biteshipConfigured: Boolean(data.biteshipConfigured),
    };
  } catch {
    return { quote: fallbackQuote, liveRates: [], biteshipConfigured: false };
  }
}

export interface TriggerOrderNotificationResult {
  dispatched: boolean;
  channels: Array<{
    channel: 'email' | 'whatsapp';
    status: 'sent' | 'skipped' | 'failed';
    provider: string;
    error?: string;
  }>;
  message?: string;
}

export async function triggerOrderNotificationApi(params: {
  orderId?: string;
  orderNumber?: string;
  eventType: 'payment_paid' | 'shipping_shipped' | 'payment_rejected';
  forceResend?: boolean;
}): Promise<TriggerOrderNotificationResult | null> {
  try {
    const token = await getSupabaseAccessToken();
    if (!token) return null;

    const res = await fetch('/api/ops?action=notify-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });

    if (!res.ok) return null;
    return (await res.json()) as TriggerOrderNotificationResult;
  } catch {
    return null;
  }
}
