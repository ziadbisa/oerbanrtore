import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  Upload,
} from 'lucide-react';
import { formatIDR } from '../data/catalog';
import { PAYMENT_DESTINATIONS } from '../data/paymentAccounts';
import { submitPaymentProofRpc } from '../services/supabaseApi';
import { OrderReceipt } from '../types';
import { uploadPaymentProofWebpImage } from '../utils/imageUpload';

interface PaymentProofPanelProps {
  order: OrderReceipt;
  userId?: string;
  onProofSubmitted: (updated: Partial<OrderReceipt>) => void;
  onOpenInvoice: () => void;
}

export function PaymentProofPanel({
  order,
  userId,
  onProofSubmitted,
  onOpenInvoice,
}: PaymentProofPanelProps) {
  const [copiedKey, setCopiedKey] = useState<'account' | 'code' | 'amount' | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStats, setUploadStats] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const destination = PAYMENT_DESTINATIONS[order.paymentMethod];
  const isPaid = order.paymentStatus === 'paid';
  const isAwaiting = order.paymentStatus === 'awaiting_verification';
  const isRejected = order.paymentStatus === 'rejected';
  const isTimeExpired = Boolean(
    order.status === 'pending_payment' &&
      !isAwaiting &&
      order.paymentExpiresAt &&
      new Date(order.paymentExpiresAt).getTime() <= Date.now()
  );
  const isExpired = order.status === 'expired' || order.status === 'cancelled' || isTimeExpired;

  const handleCopy = (value: string, key: 'account' | 'code' | 'amount') => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!userId || !order.id) {
      setError('Masuk dengan akun Anda terlebih dahulu untuk mengunggah bukti transfer.');
      return;
    }

    setError(null);
    setUploadStats(null);
    setUploading(true);
    try {
      const uploaded = await uploadPaymentProofWebpImage(file, userId, order.orderNumber);
      const result = await submitPaymentProofRpc(order.id, uploaded.publicUrl);
      const beforeKb = (uploaded.originalBytes / 1024).toFixed(0);
      const afterKb = (uploaded.compressedBytes / 1024).toFixed(0);
      setUploadStats(`Bukti terkompresi ke WebP: ${beforeKb} KB -> ${afterKb} KB`);
      onProofSubmitted({
        paymentStatus: result.paymentStatus,
        paymentProofUrl: result.paymentProofUrl,
        paymentProofUploadedAt: result.paymentProofUploadedAt,
        paymentRejectionReason: undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah bukti transfer.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Bank / Rekening Tujuan Transfer */}
      <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="font-mono text-[10px] uppercase text-text-muted">
              Rekening &amp; Info Transfer
            </span>
            <h3 className="font-display text-sm font-bold text-on-surface mt-0.5">
              {destination.title}
            </h3>
            <p className="text-xs text-on-surface-variant">{destination.bankOrProvider}</p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md font-mono text-[10px] font-bold uppercase shrink-0 ${
              isPaid
                ? 'bg-secondary/15 text-secondary'
                : isAwaiting
                  ? 'bg-volt-accent text-primary'
                  : 'bg-crimson-danger/10 text-crimson-danger'
            }`}
          >
            {isPaid
              ? 'LUNAS'
              : isAwaiting
                ? 'MENUNGGU VERIFIKASI'
                : isRejected
                  ? 'BUKTI DITOLAK'
                  : 'BELUM LUNAS'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="p-3 rounded-lg bg-surface-white border border-border-subtle/70 flex items-center justify-between gap-2">
            <div>
              <span className="block font-mono text-[10px] text-text-muted uppercase">
                No. Rekening / ID Tujuan
              </span>
              <span className="font-mono text-sm font-bold text-on-surface tabular-nums">
                {destination.accountNumber}
              </span>
              <span className="block text-[11px] text-on-surface-variant">
                a.n. {destination.accountHolder}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(destination.accountNumber, 'account')}
              className="h-8 px-2.5 rounded-md bg-surface-container hover:bg-primary hover:text-on-primary font-mono text-[10px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
            >
              {copiedKey === 'account' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedKey === 'account' ? 'Disalin' : 'Salin'}</span>
            </button>
          </div>

          <div className="p-3 rounded-lg bg-surface-white border border-border-subtle/70 flex items-center justify-between gap-2">
            <div>
              <span className="block font-mono text-[10px] text-text-muted uppercase">
                Nominal Transfer
              </span>
              <span className="font-mono text-sm font-bold text-primary tabular-nums">
                {formatIDR(order.totalAmount)}
              </span>
              <span className="block font-mono text-[10px] text-text-muted">
                Ref: {order.paymentCode}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(String(order.totalAmount), 'amount')}
              className="h-8 px-2.5 rounded-md bg-surface-container hover:bg-primary hover:text-on-primary font-mono text-[10px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
            >
              {copiedKey === 'amount' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedKey === 'amount' ? 'Disalin' : 'Salin'}</span>
            </button>
          </div>
        </div>

        <p className="text-xs text-on-surface-variant">{destination.instruction}</p>
      </div>

      {/* Upload Bukti Transfer (Compressed WebP Max 5MB) */}
      <div className="p-4 rounded-xl bg-surface-white border border-border-subtle flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="font-display text-sm font-bold text-on-surface">
              Upload Bukti Transfer
            </h3>
            <p className="text-[11px] text-on-surface-variant">
              Gambar otomatis dikompresi &amp; dikonversi ke WebP (maks 5 MB).
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenInvoice}
            className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high font-display text-xs font-bold text-on-surface inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Lihat Invoice / PDF</span>
          </button>
        </div>

        {isRejected && order.paymentRejectionReason && (
          <div className="p-3 rounded-lg bg-crimson-danger/10 text-crimson-danger text-xs font-medium flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Bukti ditolak admin: {order.paymentRejectionReason}. Silakan unggah ulang bukti yang valid.</span>
          </div>
        )}

        {isPaid && (
          <div className="p-3 rounded-lg bg-secondary/10 text-secondary text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Pembayaran sudah dikonfirmasi LUNAS oleh admin. Pesanan sedang diproses.</span>
          </div>
        )}

        {order.paymentProofUrl && (
          <div className="flex items-center gap-3 p-2.5 rounded-lg bg-surface-container-low border border-border-subtle/70">
            <a
              href={order.paymentProofUrl}
              target="_blank"
              rel="noreferrer"
              className="w-14 h-14 rounded-md overflow-hidden bg-surface-container shrink-0 block"
            >
              <img
                src={order.paymentProofUrl}
                alt={`Bukti transfer ${order.orderNumber}`}
                className="w-full h-full object-cover"
              />
            </a>
            <div className="min-w-0 flex-1 text-xs">
              <span className="font-semibold text-on-surface block">
                {isAwaiting
                  ? 'Bukti transfer terkirim — menunggu konfirmasi admin'
                  : isPaid
                    ? 'Bukti transfer terverifikasi'
                    : 'Bukti transfer sebelumnya'}
              </span>
              {uploadStats && (
                <span className="font-mono text-[10px] text-secondary block mt-0.5">
                  {uploadStats}
                </span>
              )}
              <a
                href={order.paymentProofUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-[11px] text-primary underline mt-0.5 inline-block"
              >
                Buka gambar penuh
              </a>
            </div>
          </div>
        )}

        {!isPaid && !isExpired && (
          <label
            className={`h-11 px-4 rounded-xl font-display text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
              uploading
                ? 'bg-surface-container text-text-muted cursor-wait'
                : 'bg-primary text-on-primary hover:bg-primary-container'
            }`}
          >
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Mengompres ke WebP &amp; Mengunggah...</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                <span>
                  {order.paymentProofUrl ? 'Unggah Ulang Bukti Transfer' : 'Pilih & Upload Bukti Transfer'}
                </span>
              </>
            )}
            <input
              type="file"
              accept="image/*"
              disabled={uploading}
              onChange={handleUploadProof}
              className="sr-only"
            />
          </label>
        )}

        {error && (
          <p className="text-xs font-semibold text-crimson-danger bg-crimson-danger/10 p-3 rounded-lg">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
