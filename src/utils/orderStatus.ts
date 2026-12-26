import type { OrderStatus, PaymentStatus } from '../types.ts';

export interface OrderStatusMeta {
  status: OrderStatus;
  label: string;
  shortLabel: string;
  step: number;
  badgeClass: string;
}

export const ORDER_STATUS_META: Record<OrderStatus, OrderStatusMeta> = {
  pending_payment: {
    status: 'pending_payment',
    label: 'Menunggu Pembayaran',
    shortLabel: 'Menunggu Bayar',
    step: 0,
    badgeClass: 'bg-amber-500/15 text-amber-800 border-amber-500/30',
  },
  packed: {
    status: 'packed',
    label: 'Dikemas di Gudang',
    shortLabel: 'Dikemas',
    step: 1,
    badgeClass: 'bg-sky-500/15 text-sky-800 border-sky-500/30',
  },
  shipped: {
    status: 'shipped',
    label: 'Dalam Pengiriman',
    shortLabel: 'Dikirim',
    step: 2,
    badgeClass: 'bg-indigo-500/15 text-indigo-800 border-indigo-500/30',
  },
  completed: {
    status: 'completed',
    label: 'Pesanan Selesai',
    shortLabel: 'Selesai',
    step: 3,
    badgeClass: 'bg-emerald-primary/15 text-emerald-primary border-emerald-primary/30',
  },
  cancelled: {
    status: 'cancelled',
    label: 'Pesanan Dibatalkan',
    shortLabel: 'Dibatalkan',
    step: 0,
    badgeClass: 'bg-crimson-danger/10 text-crimson-danger border-crimson-danger/25',
  },
  expired: {
    status: 'expired',
    label: 'Kedaluwarsa (Lewat 1 Jam)',
    shortLabel: 'Kedaluwarsa',
    step: 0,
    badgeClass: 'bg-surface-container-high text-text-muted border-border-subtle',
  },
};

export interface PaymentStatusMeta {
  status: PaymentStatus;
  label: string;
  badgeClass: string;
}

export const PAYMENT_STATUS_META: Record<PaymentStatus, PaymentStatusMeta> = {
  paid: {
    status: 'paid',
    label: 'Lunas',
    badgeClass: 'bg-emerald-primary/15 text-emerald-primary border-emerald-primary/30',
  },
  awaiting_verification: {
    status: 'awaiting_verification',
    label: 'Menunggu Verifikasi',
    badgeClass: 'bg-amber-500/15 text-amber-800 border-amber-500/30',
  },
  rejected: {
    status: 'rejected',
    label: 'Bukti Ditolak',
    badgeClass: 'bg-crimson-danger/10 text-crimson-danger border-crimson-danger/25',
  },
  refunded: {
    status: 'refunded',
    label: 'Dana Dikembalikan (Refund)',
    badgeClass: 'bg-purple-500/15 text-purple-800 border-purple-500/30',
  },
  unpaid: {
    status: 'unpaid',
    label: 'Belum Lunas',
    badgeClass: 'bg-crimson-danger/10 text-crimson-danger border-crimson-danger/25',
  },
};

export function getOrderStatusMeta(status?: OrderStatus): OrderStatusMeta {
  return ORDER_STATUS_META[status || 'pending_payment'] || ORDER_STATUS_META.pending_payment;
}

export function getPaymentStatusMeta(status?: PaymentStatus): PaymentStatusMeta {
  return PAYMENT_STATUS_META[status || 'unpaid'] || PAYMENT_STATUS_META.unpaid;
}
