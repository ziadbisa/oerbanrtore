import { createClient } from '@supabase/supabase-js';
import { formatIDR } from '../src/utils/formatters.ts';
import { normalizeIndonesianWhatsApp } from '../src/utils/aiChatUtils.ts';
import { DEFAULT_SITE_ORIGIN } from '../src/utils/seo.ts';
import { resolveEnvValue } from './httpUtils.ts';

export type OrderNotificationEventType = 'payment_paid' | 'shipping_shipped' | 'payment_rejected';

export interface NotificationChannelResult {
  channel: 'email' | 'whatsapp';
  status: 'sent' | 'skipped' | 'failed';
  provider: string;
  recipient?: string;
  error?: string;
}

export interface OrderNotificationDispatchResult {
  orderNumber: string;
  eventType: OrderNotificationEventType;
  channels: NotificationChannelResult[];
}

interface OrderRecordForNotification {
  id: string;
  order_number: string;
  customer_name: string;
  phone: string;
  email: string | null;
  total_amount: number;
  status: string;
  payment_status: string | null;
  payment_rejection_reason: string | null;
  courier_name: string | null;
  tracking_number: string | null;
  user_id: string | null;
}

const NOTIF_TIMEOUT_MS = 8000;

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getServiceClient() {
  const url = resolveEnvValue(['SUPABASE_URL', 'supabase_project_url', 'VITE_SUPABASE_URL']);
  const serviceKey = resolveEnvValue(['SUPABASE_SERVICE_ROLE_KEY']);
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getSiteOrigin(): string {
  return (resolveEnvValue(['VITE_SITE_URL', 'APP_URL']) || DEFAULT_SITE_ORIGIN).replace(/\/+$/, '');
}

export function buildOrderNotificationContent(params: {
  eventType: OrderNotificationEventType;
  orderNumber: string;
  customerName: string;
  totalAmount: number;
  courierName?: string | null;
  trackingNumber?: string | null;
  rejectionReason?: string | null;
  siteOrigin?: string;
}): {
  subject: string;
  whatsappText: string;
  emailHtml: string;
  emailText: string;
} {
  const origin = (params.siteOrigin || getSiteOrigin()).replace(/\/+$/, '');
  const trackUrl = `${origin}/lacak-pesanan/${encodeURIComponent(params.orderNumber)}`;
  const orderDetailUrl = `${origin}/pesanan/${encodeURIComponent(params.orderNumber)}`;
  const amountLabel = formatIDR(Math.round(Number(params.totalAmount) || 0));
  const safeName = params.customerName.trim() || 'Pelanggan OerbanStore';

  if (params.eventType === 'shipping_shipped') {
    const courier = (params.courierName || 'Kurir Partner').trim();
    const awb = (params.trackingNumber || '-').trim();
    const subject = `Pesanan ${params.orderNumber} Sedang Dikirim (${courier})`;
    const whatsappText = [
      `Halo ${safeName}, pesanan Anda di OerbanStore sudah dikirim!`,
      '',
      `No. Pesanan: ${params.orderNumber}`,
      `Kurir: ${courier}`,
      `No. Resi (AWB): ${awb}`,
      '',
      `Lacak status paket Anda di sini:`,
      trackUrl,
      '',
      'Terima kasih telah berbelanja di OerbanStore.',
    ].join('\n');

    const emailHtml = `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1c1b1b;line-height:1.6;">
        <h2 style="margin:0 0 12px;font-size:20px;">Pesanan Anda Sedang Dalam Pengiriman</h2>
        <p>Halo <strong>${escapeHtml(safeName)}</strong>,</p>
        <p>Kabar baik! Pesanan <strong>${escapeHtml(params.orderNumber)}</strong> telah diserahkan ke pihak kurir.</p>
        <div style="background:#f7f3f2;border:1px solid #e5e5e5;border-radius:12px;padding:16px;margin:16px 0;">
          <p style="margin:0 0 6px;"><strong>Kurir:</strong> ${escapeHtml(courier)}</p>
          <p style="margin:0 0 6px;"><strong>Nomor Resi (AWB):</strong> <code style="font-size:14px;">${escapeHtml(awb)}</code></p>
          <p style="margin:0;"><strong>Total Pesanan:</strong> ${escapeHtml(amountLabel)}</p>
        </div>
        <p><a href="${escapeHtml(trackUrl)}" style="display:inline-block;background:#000000;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:10px;font-weight:bold;">Lacak Pengiriman</a></p>
        <p style="font-size:12px;color:#595962;margin-top:20px;">OerbanStore Indonesia — Multi-Category Lifestyle Store</p>
      </div>
    `.trim();

    return { subject, whatsappText, emailHtml, emailText: whatsappText };
  }

  if (params.eventType === 'payment_rejected') {
    const reason =
      (params.rejectionReason || '').trim() ||
      'Bukti pembayaran belum dapat diverifikasi. Mohon unggah ulang bukti transfer yang jelas.';
    const subject = `Tindakan Diperlukan: Bukti Bayar ${params.orderNumber} Ditolak`;
    const whatsappText = [
      `Halo ${safeName}, bukti pembayaran untuk pesanan ${params.orderNumber} belum dapat kami verifikasi.`,
      '',
      `Catatan Admin: ${reason}`,
      '',
      `Silakan unggah ulang bukti pembayaran atau selesaikan pembayaran melalui:`,
      orderDetailUrl,
    ].join('\n');

    const emailHtml = `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1c1b1b;line-height:1.6;">
        <h2 style="margin:0 0 12px;font-size:20px;color:#b91c1c;">Bukti Pembayaran Memerlukan Perbaikan</h2>
        <p>Halo <strong>${escapeHtml(safeName)}</strong>,</p>
        <p>Bukti transfer untuk pesanan <strong>${escapeHtml(params.orderNumber)}</strong> (${escapeHtml(amountLabel)}) belum dapat disetujui.</p>
        <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:16px;margin:16px 0;">
          <p style="margin:0;"><strong>Alasan:</strong> ${escapeHtml(reason)}</p>
        </div>
        <p><a href="${escapeHtml(orderDetailUrl)}" style="display:inline-block;background:#000000;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:10px;font-weight:bold;">Lihat Detail Pesanan</a></p>
        <p style="font-size:12px;color:#595962;margin-top:20px;">OerbanStore Indonesia</p>
      </div>
    `.trim();

    return { subject, whatsappText, emailHtml, emailText: whatsappText };
  }

  const subject = `Pembayaran Lunas — Pesanan ${params.orderNumber} Sedang Dikemas`;
  const whatsappText = [
    `Halo ${safeName}, pembayaran Anda di OerbanStore telah kami terima (LUNAS)!`,
    '',
    `No. Pesanan: ${params.orderNumber}`,
    `Total Dibayar: ${amountLabel}`,
    `Status: Sedang Dikemas di Gudang Jakarta`,
    '',
    `Cek detail pesanan & invoice digital Anda:`,
    orderDetailUrl,
    '',
    'Kami akan mengirimkan nomor resi segera setelah paket diserahkan ke kurir.',
  ].join('\n');

  const emailHtml = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1c1b1b;line-height:1.6;">
      <h2 style="margin:0 0 12px;font-size:20px;color:#006e2d;">Pembayaran Dikonfirmasi Lunas</h2>
      <p>Halo <strong>${escapeHtml(safeName)}</strong>,</p>
      <p>Terima kasih! Pembayaran untuk pesanan <strong>${escapeHtml(params.orderNumber)}</strong> telah terverifikasi dan tim gudang kami mulai mengemas pesanan Anda.</p>
      <div style="background:#f7f3f2;border:1px solid #e5e5e5;border-radius:12px;padding:16px;margin:16px 0;">
        <p style="margin:0 0 6px;"><strong>No. Pesanan:</strong> ${escapeHtml(params.orderNumber)}</p>
        <p style="margin:0 0 6px;"><strong>Total Dibayar:</strong> ${escapeHtml(amountLabel)}</p>
        <p style="margin:0;"><strong>Status:</strong> Lunas · Sedang Dikemas</p>
      </div>
      <p><a href="${escapeHtml(orderDetailUrl)}" style="display:inline-block;background:#000000;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:10px;font-weight:bold;">Lihat Pesanan &amp; Invoice</a></p>
      <p style="font-size:12px;color:#595962;margin-top:20px;">OerbanStore Indonesia — Multi-Category Lifestyle Store</p>
    </div>
  `.trim();

  return { subject, whatsappText, emailHtml, emailText: whatsappText };
}

async function sendEmailViaResend(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<NotificationChannelResult> {
  const apiKey = resolveEnvValue(['RESEND_API_KEY']);
  if (!apiKey) {
    return {
      channel: 'email',
      status: 'skipped',
      provider: 'resend',
      recipient: params.to,
      error: 'RESEND_API_KEY belum dikonfigurasi.',
    };
  }

  const from =
    resolveEnvValue(['NOTIFICATION_FROM_EMAIL']) || 'OerbanStore <onboarding@resend.dev>';

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
      signal: AbortSignal.timeout(NOTIF_TIMEOUT_MS),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return {
        channel: 'email',
        status: 'failed',
        provider: 'resend',
        recipient: params.to,
        error: `Resend HTTP ${res.status}: ${errBody.slice(0, 180)}`,
      };
    }

    return {
      channel: 'email',
      status: 'sent',
      provider: 'resend',
      recipient: params.to,
    };
  } catch (err) {
    return {
      channel: 'email',
      status: 'failed',
      provider: 'resend',
      recipient: params.to,
      error: err instanceof Error ? err.message : 'Koneksi Resend gagal.',
    };
  }
}

async function sendWhatsAppNotification(params: {
  phone: string;
  message: string;
}): Promise<NotificationChannelResult> {
  const normalizedPhone = normalizeIndonesianWhatsApp(params.phone);
  if (!normalizedPhone) {
    return {
      channel: 'whatsapp',
      status: 'skipped',
      provider: 'none',
      error: 'Nomor WhatsApp pelanggan tidak valid.',
    };
  }

  const fonnteToken = resolveEnvValue(['FONNTE_API_TOKEN']);
  if (fonnteToken) {
    try {
      const res = await fetch('https://api.fonnte.com/send', {
        method: 'POST',
        headers: {
          Authorization: fonnteToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          target: normalizedPhone,
          message: params.message,
          countryCode: '62',
        }),
        signal: AbortSignal.timeout(NOTIF_TIMEOUT_MS),
      });

      const body = (await res.json().catch(() => ({}))) as { status?: boolean; reason?: string };
      if (!res.ok || body.status === false) {
        return {
          channel: 'whatsapp',
          status: 'failed',
          provider: 'fonnte',
          recipient: normalizedPhone,
          error: body.reason || `Fonnte HTTP ${res.status}`,
        };
      }

      return {
        channel: 'whatsapp',
        status: 'sent',
        provider: 'fonnte',
        recipient: normalizedPhone,
      };
    } catch (err) {
      return {
        channel: 'whatsapp',
        status: 'failed',
        provider: 'fonnte',
        recipient: normalizedPhone,
        error: err instanceof Error ? err.message : 'Koneksi Fonnte gagal.',
      };
    }
  }

  const waCloudToken = resolveEnvValue(['WHATSAPP_CLOUD_ACCESS_TOKEN']);
  const waPhoneId = resolveEnvValue(['WHATSAPP_CLOUD_PHONE_NUMBER_ID']);
  if (waCloudToken && waPhoneId) {
    try {
      const res = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(waPhoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${waCloudToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: normalizedPhone,
            type: 'text',
            text: { preview_url: true, body: params.message },
          }),
          signal: AbortSignal.timeout(NOTIF_TIMEOUT_MS),
        }
      );

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        return {
          channel: 'whatsapp',
          status: 'failed',
          provider: 'whatsapp_cloud',
          recipient: normalizedPhone,
          error: `WA Cloud HTTP ${res.status}: ${errBody.slice(0, 180)}`,
        };
      }

      return {
        channel: 'whatsapp',
        status: 'sent',
        provider: 'whatsapp_cloud',
        recipient: normalizedPhone,
      };
    } catch (err) {
      return {
        channel: 'whatsapp',
        status: 'failed',
        provider: 'whatsapp_cloud',
        recipient: normalizedPhone,
        error: err instanceof Error ? err.message : 'Koneksi WhatsApp Cloud gagal.',
      };
    }
  }

  return {
    channel: 'whatsapp',
    status: 'skipped',
    provider: 'none',
    recipient: normalizedPhone,
    error: 'FONNTE_API_TOKEN atau WHATSAPP_CLOUD_ACCESS_TOKEN belum dikonfigurasi.',
  };
}

/**
 * Dispatches idempotent transactional Email & WhatsApp notifications for an order event.
 * Never throws so callers (Midtrans webhook / Admin actions) remain resilient.
 */
export async function dispatchOrderNotification(params: {
  orderId?: string;
  orderNumber?: string;
  eventType: OrderNotificationEventType;
  forceResend?: boolean;
}): Promise<OrderNotificationDispatchResult | null> {
  const serviceClient = getServiceClient();
  if (!serviceClient) {
    return null;
  }

  let query = serviceClient
    .from('orders')
    .select(
      'id, order_number, customer_name, phone, email, total_amount, status, payment_status, payment_rejection_reason, courier_name, tracking_number, user_id'
    );

  if (params.orderId) {
    query = query.eq('id', params.orderId);
  } else if (params.orderNumber) {
    query = query.eq('order_number', params.orderNumber.trim().toUpperCase());
  } else {
    return null;
  }

  const { data: orderData, error: orderErr } = await query.maybeSingle();
  if (orderErr || !orderData) {
    return null;
  }

  const order = orderData as unknown as OrderRecordForNotification;

  // Fallback to profile email if order.email was empty
  let targetEmail = (order.email || '').trim();
  if (!targetEmail && order.user_id) {
    const { data: profileData } = await serviceClient
      .from('profiles')
      .select('email')
      .eq('id', order.user_id)
      .maybeSingle();
    if (profileData?.email) {
      targetEmail = String(profileData.email).trim();
    }
  }

  // Idempotency guard: skip channels already marked 'sent' for this order + event unless forced
  const alreadySentChannels = new Set<string>();
  if (!params.forceResend) {
    const { data: priorLogs } = await serviceClient
      .from('order_notification_logs')
      .select('channel')
      .eq('order_id', order.id)
      .eq('event_type', params.eventType)
      .eq('status', 'sent');
    if (Array.isArray(priorLogs)) {
      priorLogs.forEach((row) => {
        if (row.channel) alreadySentChannels.add(String(row.channel));
      });
    }
  }

  const content = buildOrderNotificationContent({
    eventType: params.eventType,
    orderNumber: order.order_number,
    customerName: order.customer_name,
    totalAmount: order.total_amount,
    courierName: order.courier_name,
    trackingNumber: order.tracking_number,
    rejectionReason: order.payment_rejection_reason,
  });

  const channelResults: NotificationChannelResult[] = [];

  if (targetEmail && !alreadySentChannels.has('email')) {
    const emailRes = await sendEmailViaResend({
      to: targetEmail,
      subject: content.subject,
      html: content.emailHtml,
      text: content.emailText,
    });
    channelResults.push(emailRes);
  } else if (alreadySentChannels.has('email')) {
    channelResults.push({
      channel: 'email',
      status: 'skipped',
      provider: 'idempotent',
      recipient: targetEmail || undefined,
      error: 'Sudah pernah terkirim sebelumnya.',
    });
  }

  if (order.phone && !alreadySentChannels.has('whatsapp')) {
    const waRes = await sendWhatsAppNotification({
      phone: order.phone,
      message: content.whatsappText,
    });
    channelResults.push(waRes);
  } else if (alreadySentChannels.has('whatsapp')) {
    channelResults.push({
      channel: 'whatsapp',
      status: 'skipped',
      provider: 'idempotent',
      recipient: order.phone,
      error: 'Sudah pernah terkirim sebelumnya.',
    });
  }

  // Persist audit logs (best-effort; migration 018 creates order_notification_logs)
  const logRows = channelResults
    .filter((r) => r.provider !== 'idempotent')
    .map((r) => ({
      order_id: order.id,
      order_number: order.order_number,
      event_type: params.eventType,
      channel: r.channel,
      provider: r.provider,
      recipient: r.recipient || '',
      status: r.status,
      error_message: r.error ? r.error.slice(0, 500) : null,
    }));

  if (logRows.length > 0) {
    await serviceClient.from('order_notification_logs').insert(logRows).then(
      () => {},
      () => {}
    );
  }

  return {
    orderNumber: order.order_number,
    eventType: params.eventType,
    channels: channelResults,
  };
}
