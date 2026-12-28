import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileText,
  MessageCircle,
  RefreshCw,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';
import { SeoHead } from '../../components/SeoHead';
import { useStore } from '../../context/StoreContext';
import { usePaymentProofUrl } from '../../hooks/usePaymentProofUrl';
import { syncMidtransStatus } from '../../services/midtransClient';
import { triggerOrderNotificationApi } from '../../services/opsClient';
import {
  adminUpdateShippingTrackingRpc,
  adminVerifyPaymentRpc,
  deleteOrderAdmin,
  trackOrderByNumberDb,
  updateOrderStatusAdmin,
} from '../../services/supabaseApi';
import { OrderReceipt, OrderStatus } from '../../types';
import { normalizeIndonesianWhatsApp } from '../../utils/aiChatUtils';
import { formatIDR } from '../../utils/formatters';
import { formatVariantSizeLabel } from '../../utils/productVariants';

const COURIER_OPTIONS = [
  'JNE',
  'J&T Express',
  'SiCepat',
  'AnterAja',
  'GoSend',
  'GrabExpress',
  'Pos Indonesia',
  'Lainnya',
];

const ORDER_STATUS_OPTIONS: Array<{ status: OrderStatus; step: number; label: string }> = [
  { status: 'pending_payment', step: 0, label: 'Menunggu Pembayaran' },
  { status: 'packed', step: 1, label: 'Dikemas di Gudang' },
  { status: 'shipped', step: 2, label: 'Dalam Pengiriman' },
  { status: 'completed', step: 3, label: 'Selesai' },
  { status: 'cancelled', step: 0, label: 'Dibatalkan' },
  { status: 'expired', step: 0, label: 'Kedaluwarsa' },
];

export function AdminOrderDetailPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const navigate = useNavigate();
  const { products, storeSettings, showToast, loadCatalog } = useStore();

  const [order, setOrder] = useState<OrderReceipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [rejectReason, setRejectReason] = useState('');
  const [courierName, setCourierName] = useState('JNE');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [savingTracking, setSavingTracking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [syncingMidtrans, setSyncingMidtrans] = useState(false);
  const safeProofUrl = usePaymentProofUrl(order?.paymentProofUrl);

  const handleSyncMidtransAdmin = async () => {
    if (!order) return;
    setSyncingMidtrans(true);
    try {
      const res = await syncMidtransStatus(order.orderNumber);
      showToast(
        res.synced
          ? `Midtrans disinkronkan: ${res.transactionStatus || res.outcome}`
          : res.message || 'Belum ada transaksi Midtrans untuk pesanan ini.'
      );
      await loadOrder();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyinkronkan status Midtrans.');
    } finally {
      setSyncingMidtrans(false);
    }
  };

  const loadOrder = async () => {
    setLoading(true);
    try {
      const found = orderNumber ? await trackOrderByNumberDb(orderNumber) : null;
      setOrder(found);
      if (found?.courierName) setCourierName(found.courierName);
      if (found?.trackingNumber) setTrackingNumber(found.trackingNumber);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrder();
  }, [orderNumber]);

  const handleVerifyPayment = async (approved: boolean) => {
    if (!order?.id) return;
    if (!approved && !rejectReason.trim()) {
      showToast('Isi alasan penolakan terlebih dahulu.');
      return;
    }
    if (approved && !order.paymentProofUrl) {
      const confirmed = window.confirm(
        `PERINGATAN: Pesanan ${order.orderNumber} BELUM memiliki foto bukti transfer! Yakin ingin menandai pesanan ini sebagai LUNAS?`
      );
      if (!confirmed) return;
    }
    setBusy(true);
    try {
      await adminVerifyPaymentRpc(order.id, approved, approved ? undefined : rejectReason.trim());
      const notifRes = await triggerOrderNotificationApi({
        orderId: order.id,
        orderNumber: order.orderNumber,
        eventType: approved ? 'payment_paid' : 'payment_rejected',
      });
      const sentChannels =
        notifRes?.channels
          .filter((c) => c.status === 'sent')
          .map((c) => (c.channel === 'email' ? 'Email' : 'WhatsApp')) || [];
      const notifSuffix =
        sentChannels.length > 0 ? ` Notifikasi ${sentChannels.join(' & ')} terkirim.` : '';
      showToast(
        approved
          ? `Pembayaran dikonfirmasi Lunas & pesanan siap dikemas.${notifSuffix}`
          : `Bukti pembayaran ditolak.${notifSuffix}`
      );
      await Promise.all([loadOrder(), loadCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order?.id) return;
    if (!courierName.trim() || !trackingNumber.trim()) {
      showToast('Isi nama kurir dan nomor resi pengiriman terlebih dahulu.');
      return;
    }
    setSavingTracking(true);
    try {
      const shouldMarkShipped = order.status === 'packed' || order.status === 'pending_payment';
      await adminUpdateShippingTrackingRpc(
        order.id,
        courierName.trim(),
        trackingNumber.trim(),
        shouldMarkShipped
      );
      const notifRes = await triggerOrderNotificationApi({
        orderId: order.id,
        orderNumber: order.orderNumber,
        eventType: 'shipping_shipped',
        forceResend: true,
      });
      const sentChannels =
        notifRes?.channels
          .filter((c) => c.status === 'sent')
          .map((c) => (c.channel === 'email' ? 'Email' : 'WhatsApp')) || [];
      const notifSuffix =
        sentChannels.length > 0 ? ` Info resi otomatis terkirim via ${sentChannels.join(' & ')}.` : '';
      showToast(`Nomor resi ${courierName} (${trackingNumber.trim()}) berhasil disimpan.${notifSuffix}`);
      await loadOrder();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan nomor resi.');
    } finally {
      setSavingTracking(false);
    }
  };

  const handleStatusChange = async (newStatus: OrderStatus) => {
    if (!order?.id) return;
    const option = ORDER_STATUS_OPTIONS.find((o) => o.status === newStatus);
    if (!option) return;
    setBusy(true);
    try {
      await updateOrderStatusAdmin(order.id, option.status, option.step);
      await Promise.all([loadOrder(), loadCatalog()]);
      showToast(`Status pesanan ${order.orderNumber} diperbarui ke "${option.label}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOrder = async () => {
    if (!order?.id) return;
    if (!window.confirm(`Hapus permanen pesanan ${order.orderNumber}?`)) return;
    setBusy(true);
    try {
      await deleteOrderAdmin(order.id);
      await loadCatalog();
      showToast(`Pesanan ${order.orderNumber} berhasil dihapus.`);
      navigate('/admin/pesanan', { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus pesanan.');
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-surface-white rounded-2xl p-10 text-center text-sm text-on-surface-variant">
        Memuat detail pesanan...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="bg-surface-white rounded-2xl p-10 text-center flex flex-col items-center gap-3">
        <p className="text-sm text-on-surface-variant">Pesanan {orderNumber} tidak ditemukan.</p>
        <Link to="/admin/pesanan" className="text-xs font-bold underline">
          Kembali ke Daftar Pesanan
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <SeoHead title={`Pesanan ${order.orderNumber} — Admin OerbanStore`} noindex />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/pesanan"
            aria-label="Kembali"
            className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle flex items-center justify-center text-on-surface hover:bg-surface-container shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block">
              Detail Pesanan Admin · {order.createdAt}
            </span>
            <h1 className="font-mono text-xl sm:text-2xl font-bold text-on-surface">
              {order.orderNumber}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/pesanan/${order.orderNumber}/invoice`}
            className="h-10 px-4 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-container"
          >
            <FileText className="w-4 h-4" />
            Lihat Invoice
          </Link>
          <button
            type="button"
            disabled={busy}
            onClick={handleDeleteOrder}
            className="h-10 px-4 rounded-xl border border-crimson-danger/40 text-crimson-danger font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-crimson-danger/5"
          >
            <Trash2 className="w-4 h-4" />
            Hapus Pesanan
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Proof Verification + Status Update */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-on-surface">
                Verifikasi Pembayaran &amp; Midtrans
              </h2>
              <button
                type="button"
                disabled={syncingMidtrans || busy}
                onClick={handleSyncMidtransAdmin}
                className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high font-display text-xs font-bold text-on-surface inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingMidtrans ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{syncingMidtrans ? 'Menyinkronkan...' : 'Sinkronkan Midtrans'}</span>
              </button>
            </div>

            <div className="text-xs text-on-surface-variant flex flex-wrap gap-3">
              <span>
                Status Pembayaran:{' '}
                <strong className="text-on-surface uppercase">
                  {order.paymentStatus || 'unpaid'}
                </strong>
              </span>
              <span>·</span>
              <span>
                Metode: <strong className="text-on-surface uppercase">{order.paymentMethod}</strong>
              </span>
            </div>

            {(order.midtransTransactionStatus ||
              order.midtransPaymentType ||
              order.midtransTransactionId ||
              order.midtransOrderId) && (
              <div className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-1.5 text-xs">
                <div className="flex items-center gap-2 font-display font-bold text-on-surface">
                  <CreditCard className="w-4 h-4" aria-hidden="true" />
                  <span>Metadata Transaksi Midtrans</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-on-surface-variant">
                  <span>
                    Status Midtrans:{' '}
                    <strong className="font-mono text-on-surface uppercase">
                      {order.midtransTransactionStatus || '-'}
                    </strong>
                  </span>
                  <span>
                    Channel:{' '}
                    <strong className="font-mono text-on-surface uppercase">
                      {order.midtransPaymentType?.replace(/_/g, ' ') || '-'}
                    </strong>
                  </span>
                  {order.midtransTransactionId && (
                    <span className="sm:col-span-2 truncate">
                      Transaction ID:{' '}
                      <strong className="font-mono text-on-surface">
                        {order.midtransTransactionId}
                      </strong>
                    </span>
                  )}
                  {order.midtransOrderId && order.midtransOrderId !== order.orderNumber && (
                    <span className="sm:col-span-2">
                      Midtrans Order ID:{' '}
                      <strong className="font-mono text-on-surface">
                        {order.midtransOrderId}
                      </strong>
                    </span>
                  )}
                </div>
                {order.midtransTransactionStatus &&
                  ['refund', 'partial_refund', 'chargeback', 'challenge', 'deny'].includes(
                    order.midtransTransactionStatus.toLowerCase()
                  ) && (
                    <div className="mt-1 p-2.5 rounded-lg bg-crimson-danger/10 text-crimson-danger text-[11px] font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Perhatian: Status Midtrans adalah &ldquo;{order.midtransTransactionStatus}
                        &rdquo;. Periksa mutasi di Midtrans MAP Dashboard sebelum mengirim barang.
                      </span>
                    </div>
                  )}
              </div>
            )}

            {(() => {
              const isPaidViaMidtrans = Boolean(
                order.paymentStatus === 'paid' &&
                  (order.midtransTransactionId ||
                    order.midtransPaymentType ||
                    order.midtransTransactionStatus === 'settlement' ||
                    order.midtransTransactionStatus === 'capture')
              );
              const isAwaitingAutoGateway = Boolean(
                order.paymentStatus !== 'paid' &&
                  (order.midtransToken ||
                    order.midtransOrderId ||
                    storeSettings.orders.paymentGatewayEnabled)
              );
              return safeProofUrl ? (
                <div className="flex flex-col gap-3">
                  <a
                    href={safeProofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-xl overflow-hidden border border-border-subtle max-w-sm bg-surface-container-low"
                  >
                    <img
                      src={safeProofUrl}
                      alt={`Bukti transfer ${order.orderNumber}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-56 object-contain"
                    />
                  </a>
                  <a
                    href={safeProofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-on-surface inline-flex items-center gap-1 hover:underline"
                  >
                    Buka Gambar Ukuran Penuh <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : isPaidViaMidtrans ? (
                <div className="p-4 rounded-xl bg-emerald-primary/10 border border-emerald-primary/25 text-xs text-emerald-primary font-semibold">
                  Pembayaran sudah diverifikasi otomatis oleh Midtrans (tidak memerlukan bukti
                  transfer manual).
                </div>
              ) : isAwaitingAutoGateway ? (
                <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle/70 text-xs text-on-surface-variant">
                  Pesanan menggunakan <strong>Pembayaran Otomatis Midtrans</strong> (QRIS / VA /
                  E-Wallet — pembeli tidak perlu mengunggah bukti manual). Klik{' '}
                  <strong>Sinkronkan Midtrans</strong> di atas untuk mengecek status pembayaran terbaru.
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-surface-container-low text-xs text-on-surface-variant">
                  Pembeli belum mengunggah foto bukti transfer manual.
                </div>
              );
            })()}

            {order.paymentStatus !== 'paid' && (
              <div className="pt-3 border-t border-border-subtle/60 flex flex-col gap-3">
                {Boolean(order.paymentProofUrl) && (
                  <input
                    type="text"
                    aria-label="Alasan penolakan bukti pembayaran (opsional)"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Alasan penolakan (wajib jika menolak bukti)"
                    className="h-10 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-xs"
                  />
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerifyPayment(true)}
                    className="h-10 px-4 rounded-xl bg-emerald-primary text-white font-display text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Konfirmasi Lunas Manual (ACC)
                  </button>
                  {Boolean(order.paymentProofUrl) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleVerifyPayment(false)}
                      className="h-10 px-4 rounded-xl border border-crimson-danger/40 text-crimson-danger font-display text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 hover:bg-crimson-danger/5"
                    >
                      <XCircle className="w-4 h-4" />
                      Tolak Bukti
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-3">
            <label
              htmlFor="admin-order-status"
              className="font-display text-base font-bold text-on-surface"
            >
              Update Status Pengiriman
            </label>
            <select
              id="admin-order-status"
              value={order.status || 'pending_payment'}
              disabled={busy}
              onChange={(e) => handleStatusChange(e.target.value as OrderStatus)}
              className="h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm font-semibold text-on-surface"
            >
              {ORDER_STATUS_OPTIONS.map((opt) => (
                <option key={opt.status} value={opt.status}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <form
            onSubmit={handleSaveTracking}
            className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-3"
          >
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-on-surface" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-on-surface">
                Kurir &amp; Nomor Resi (AWB)
              </h2>
            </div>

            {order.courierName && order.trackingNumber && (
              <div className="p-3 rounded-xl bg-emerald-primary/10 border border-emerald-primary/25 text-xs text-emerald-primary">
                Resi aktif: <strong className="font-mono">{order.courierName}</strong> ·{' '}
                <strong className="font-mono">{order.trackingNumber}</strong>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Ekspedisi / Kurir
                </span>
                <select
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  disabled={savingTracking || busy}
                  className="h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold text-on-surface"
                >
                  {COURIER_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Nomor Resi (AWB)
                </span>
                <input
                  type="text"
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  disabled={savingTracking || busy}
                  placeholder="Contoh: JP1234567890"
                  maxLength={80}
                  className="h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-xs text-on-surface"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={savingTracking || busy || !trackingNumber.trim()}
                className="h-10 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container transition-colors disabled:opacity-50"
              >
                {savingTracking
                  ? 'Menyimpan Resi...'
                  : order.status === 'packed'
                    ? 'Simpan Resi & Tandai Dikirim'
                    : 'Simpan Nomor Resi'}
              </button>

              {(() => {
                const customerWa = normalizeIndonesianWhatsApp(order.phone);
                if (!customerWa || !order.trackingNumber) return null;
                const trackUrl = `${window.location.origin}/lacak-pesanan/${encodeURIComponent(order.orderNumber)}`;
                const waText = encodeURIComponent(
                  `Halo ${order.customerName}, pesanan ${order.orderNumber} di OerbanStore sudah dikirim!\nKurir: ${order.courierName || courierName}\nNo. Resi: ${order.trackingNumber}\nLacak paket: ${trackUrl}`
                );
                return (
                  <a
                    href={`https://wa.me/${customerWa}?text=${waText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-4 rounded-xl border border-emerald-primary/40 text-emerald-primary font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-emerald-primary/5"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Kirim Resi via WA Manual</span>
                  </a>
                );
              })()}
            </div>
          </form>
        </div>

        {/* Right: Customer Info & Items */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-2 text-xs">
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-on-surface">
              Data Penerima
            </h2>
            <p className="font-bold text-sm text-on-surface">
              {order.customerName} · {order.phone}
            </p>
            <p className="text-on-surface-variant leading-relaxed">
              {order.address}
              {order.district ? `, Kec. ${order.district}` : ''}, {order.city}
              {order.province ? `, ${order.province}` : ''} {order.postalCode}
            </p>
            {order.notes && <p className="italic text-text-muted">Catatan: {order.notes}</p>}
          </div>

          <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-3 text-xs">
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-on-surface">
              Daftar Produk
            </h2>
            {order.items.map((item, idx) => (
              <div key={`${item.productId}-${idx}`} className="flex justify-between gap-3">
                <div>
                  <span className="font-bold text-on-surface block">{item.name}</span>
                  <span className="text-on-surface-variant">
                    {item.variantColor ? `${item.variantColor} · ` : ''}
                    {formatVariantSizeLabel(
                      products.find((p) => p.id === item.productId),
                      item.size
                    )}{' '}
                    × {item.quantity}
                  </span>
                </div>
                <span className="font-mono font-bold text-on-surface">
                  {formatIDR(item.unitPrice * item.quantity)}
                </span>
              </div>
            ))}
            <div className="pt-3 border-t border-border-subtle/60 flex justify-between items-baseline">
              <span className="font-display text-sm font-bold text-on-surface">Total Tagihan</span>
              <span className="font-display text-lg font-bold text-on-surface">
                {formatIDR(order.totalAmount)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
