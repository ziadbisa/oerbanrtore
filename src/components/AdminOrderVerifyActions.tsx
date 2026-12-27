import { useState } from 'react';
import { CheckCircle2, ExternalLink, XCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { usePaymentProofUrl } from '../hooks/usePaymentProofUrl';
import { triggerOrderNotificationApi } from '../services/opsClient';
import { adminVerifyPaymentRpc } from '../services/supabaseApi';
import { OrderReceipt } from '../types';

interface AdminOrderVerifyActionsProps {
  order: OrderReceipt;
  onVerified: () => Promise<void> | void;
}

/**
 * Shared inline verification buttons for admin order queues and lists.
 * Keeps quick approve/reject actions available without removing detail view controls.
 */
export function AdminOrderVerifyActions({ order, onVerified }: AdminOrderVerifyActionsProps) {
  const { showToast } = useStore();
  const [busy, setBusy] = useState(false);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [reason, setReason] = useState('');

  const safeProofUrl = usePaymentProofUrl(order.paymentProofUrl);
  const hasProof =
    order.paymentStatus === 'awaiting_verification' || Boolean(order.paymentProofUrl);

  if (!order.id || order.paymentStatus === 'paid' || order.status === 'cancelled') {
    return null;
  }

  const handleVerify = async (approved: boolean) => {
    if (!order.id) return;
    if (!approved && !reason.trim()) {
      showToast('Isi alasan penolakan bukti terlebih dahulu.');
      return;
    }
    if (approved) {
      const confirmMsg = hasProof
        ? `Konfirmasi pembayaran pesanan ${order.orderNumber} sebagai LUNAS?`
        : `PERINGATAN: Pesanan ${order.orderNumber} BELUM memiliki foto bukti transfer! Yakin ingin menandai pesanan ini sebagai LUNAS?`;
      if (!window.confirm(confirmMsg)) {
        return;
      }
    }
    setBusy(true);
    try {
      await adminVerifyPaymentRpc(order.id, approved, approved ? undefined : reason.trim());
      void triggerOrderNotificationApi({
        orderId: order.id,
        orderNumber: order.orderNumber,
        eventType: approved ? 'payment_paid' : 'payment_rejected',
      });
      setShowRejectBox(false);
      setReason('');
      showToast(
        approved
          ? `Pembayaran ${order.orderNumber} dikonfirmasi Lunas.`
          : `Bukti pembayaran ${order.orderNumber} ditolak.`
      );
      await onVerified();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 w-full pt-2.5 border-t border-border-subtle/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {safeProofUrl ? (
          <a
            href={safeProofUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1"
          >
            Lihat Bukti Transfer <ExternalLink className="w-3.5 h-3.5" />
          </a>
        ) : (
          <span className="text-xs text-text-muted">Belum ada gambar bukti</span>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleVerify(true)}
            className="h-8 px-3 rounded-lg bg-emerald-primary text-white font-display text-[11px] font-bold inline-flex items-center gap-1 hover:opacity-90 disabled:opacity-60"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Konfirmasi Lunas (ACC)
          </button>
          {hasProof && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowRejectBox((prev) => !prev)}
              className="h-8 px-3 rounded-lg border border-crimson-danger/40 text-crimson-danger font-display text-[11px] font-bold inline-flex items-center gap-1 hover:bg-crimson-danger/5 disabled:opacity-60"
            >
              <XCircle className="w-3.5 h-3.5" />
              Tolak Bukti
            </button>
          )}
        </div>
      </div>

      {showRejectBox && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="text"
            aria-label="Alasan penolakan bukti pembayaran"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Tulis alasan penolakan (mis. nominal tidak sesuai)..."
            className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-surface-container-low border border-border-subtle text-xs"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => handleVerify(false)}
            className="h-9 px-3.5 rounded-lg bg-crimson-danger text-white font-display text-[11px] font-bold hover:opacity-90 disabled:opacity-60"
          >
            Kirim Penolakan
          </button>
        </div>
      )}
    </div>
  );
}
