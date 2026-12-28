import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, FileText, Printer } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { PAYMENT_DESTINATIONS } from '../data/paymentAccounts';
import { trackOrderByNumberDb } from '../services/supabaseApi';
import { OrderReceipt } from '../types';
import { formatIDR } from '../utils/formatters';
import { formatVariantSizeLabel } from '../utils/productVariants';

function computeSubtotal(order: OrderReceipt): number {
  if (typeof order.subtotalAmount === 'number') return order.subtotalAmount;
  return order.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
}

export function OrderInvoicePage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { products, userOrders, latestOrder, storeSettings } = useStore();

  const localMatch =
    userOrders.find((o) => o.orderNumber.toUpperCase() === orderNumber?.toUpperCase()) ||
    (latestOrder?.orderNumber.toUpperCase() === orderNumber?.toUpperCase() ? latestOrder : null);

  const [fetchedOrder, setFetchedOrder] = useState<OrderReceipt | null>(null);
  const [loading, setLoading] = useState(!localMatch);

  useEffect(() => {
    if (localMatch || !orderNumber) {
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    trackOrderByNumberDb(orderNumber)
      .then((found) => {
        if (mounted) setFetchedOrder(found);
      })
      .catch(() => {
        if (mounted) setFetchedOrder(null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [localMatch, orderNumber]);

  const order = localMatch || fetchedOrder;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-sm text-on-surface-variant">
        Memuat invoice...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center gap-4">
        <FileText className="w-10 h-10 text-text-muted" />
        <h1 className="font-display text-xl font-bold text-on-surface">Invoice Tidak Ditemukan</h1>
        <Link
          to={isAdmin ? '/admin/pesanan' : '/pesanan'}
          className="h-10 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider inline-flex items-center"
        >
          Kembali
        </Link>
      </div>
    );
  }

  const isPaid = order.paymentStatus === 'paid';
  const isClosed = order.status === 'expired' || order.status === 'cancelled';
  const isMidtransPaid = Boolean(
    isPaid &&
      (order.midtransTransactionId ||
        order.midtransPaymentType ||
        order.midtransTransactionStatus === 'settlement' ||
        order.midtransTransactionStatus === 'capture')
  );
  const usesAutomaticGateway = Boolean(
    isMidtransPaid ||
      order.midtransToken ||
      order.midtransOrderId ||
      (storeSettings.orders.paymentGatewayEnabled && !order.paymentProofUrl)
  );
  const subtotal = computeSubtotal(order);
  const destination = PAYMENT_DESTINATIONS[order.paymentMethod];

  return (
    <div className="min-h-screen bg-surface-container-low py-6 px-4 sm:px-6 print:bg-white print:p-0">
      <SeoHead title={`Invoice #INV-${order.orderNumber} — OerbanStore`} noindex />
      {/* Toolbar (hidden when printing PDF) */}
      <div className="max-w-3xl mx-auto mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={() => navigate(isAdmin ? `/admin/pesanan/${order.orderNumber}` : `/pesanan/${order.orderNumber}`)}
          className="h-10 px-4 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold text-on-surface hover:bg-surface-container inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Detail Pesanan
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="h-10 px-5 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container inline-flex items-center gap-2 shadow-sm"
        >
          <Printer className="w-4 h-4" />
          <Download className="w-4 h-4" />
          Download / Cetak Invoice PDF
        </button>
      </div>

      {/* Printable A4 Sheet */}
      <article className="max-w-3xl mx-auto bg-white rounded-2xl border border-border-subtle/70 p-6 sm:p-10 shadow-sm print:shadow-none print:border-0 print:rounded-none print:p-0">
        <header className="flex flex-wrap justify-between items-start gap-4 border-b-2 border-primary pb-5 mb-6">
          <div>
            <div className="font-display text-2xl font-bold tracking-[0.14em] text-on-surface">
              OERBANSTORE
            </div>
            <p className="text-xs text-text-muted mt-1">
              Multi-Category Lifestyle Store Indonesia
            </p>
            <h1 className="mt-3 font-mono text-sm font-bold text-on-surface">
              INVOICE #INV-{order.orderNumber}
            </h1>
            <div className="text-xs text-on-surface-variant">Tanggal: {order.createdAt}</div>
          </div>

          <div className="text-right">
            <span
              className={`inline-block border-2 font-display font-bold text-sm tracking-widest px-3.5 py-1.5 rounded-lg ${
                isPaid
                  ? 'border-emerald-primary text-emerald-primary bg-emerald-primary/5'
                  : isClosed
                    ? 'border-border-strong text-text-muted bg-surface-container-low'
                    : 'border-crimson-danger text-crimson-danger bg-crimson-danger/5'
              }`}
            >
              {isPaid
                ? 'LUNAS'
                : order.status === 'cancelled'
                  ? 'DIBATALKAN'
                  : order.status === 'expired'
                    ? 'KEDALUWARSA'
                    : 'BELUM LUNAS'}
            </span>
            <div className="text-xs text-on-surface-variant mt-2">
              No. Order: <strong className="font-mono text-on-surface">{order.orderNumber}</strong>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <div className="p-4 rounded-xl bg-surface-container-low">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block mb-1">
              Ditagihkan & Dikirim Kepada
            </span>
            <div className="font-bold text-sm text-on-surface">{order.customerName}</div>
            <div className="text-xs text-on-surface-variant">{order.phone}</div>
            <div className="text-xs text-on-surface-variant mt-1">
              {order.address}
              {order.district ? `, Kec. ${order.district}` : ''}, {order.city}
              {order.province ? `, ${order.province}` : ''} {order.postalCode}
            </div>
            {order.notes && (
              <div className="text-[11px] text-text-muted mt-1">Catatan: {order.notes}</div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-surface-container-low">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block mb-1">
              Informasi Pembayaran
            </span>
            <div className="font-bold text-sm text-on-surface">
              {isMidtransPaid
                ? `Midtrans (${(order.midtransPaymentType || order.paymentMethod).replace(/_/g, ' ').toUpperCase()})`
                : usesAutomaticGateway
                  ? `Midtrans Otomatis (${order.paymentMethod.replace(/_/g, ' ').toUpperCase()})`
                  : destination?.title || order.paymentMethod.toUpperCase()}
            </div>
            {isMidtransPaid && order.midtransTransactionId ? (
              <div className="text-xs text-on-surface-variant mt-1">
                ID Transaksi Midtrans:{' '}
                <span className="font-mono">{order.midtransTransactionId}</span>
              </div>
            ) : usesAutomaticGateway ? (
              <div className="text-xs text-on-surface-variant mt-1">
                Verifikasi Otomatis via Midtrans Snap (tanpa upload bukti transfer)
              </div>
            ) : (
              <div className="text-xs text-on-surface-variant mt-1">
                Rekening/Tujuan: {destination?.accountNumber || order.paymentCode}
              </div>
            )}
            <div className="text-xs text-on-surface-variant">
              Kode Referensi: <span className="font-mono">{order.paymentCode}</span>
            </div>
            <div className="text-xs text-on-surface-variant">
              Kurir:{' '}
              {order.shippingMethod === 'instant' ? 'Instant Same-Day' : 'Reguler Next-Day'}
            </div>
            {order.courierName && order.trackingNumber && (
              <div className="text-xs text-on-surface-variant">
                Resi ({order.courierName}):{' '}
                <span className="font-mono font-bold text-on-surface">{order.trackingNumber}</span>
              </div>
            )}
          </div>
        </div>

        <table className="w-full border-collapse mb-6 text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-primary text-[11px] uppercase tracking-wider text-text-muted">
              <th className="text-left py-2.5 px-2">Item Produk</th>
              <th className="text-center py-2.5 px-2">Qty</th>
              <th className="text-right py-2.5 px-2">Harga Satuan</th>
              <th className="text-right py-2.5 px-2">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, idx) => (
              <tr key={`${item.productId}-${idx}`} className="border-b border-border-subtle/70">
                <td className="py-3 px-2">
                  <div className="font-bold text-on-surface">{item.name}</div>
                  <div className="text-xs text-text-muted">
                    {item.variantColor ? `${item.variantColor} · ` : ''}
                    {formatVariantSizeLabel(
                      products.find((p) => p.id === item.productId),
                      item.size
                    )}
                  </div>
                </td>
                <td className="py-3 px-2 text-center font-mono">{item.quantity}</td>
                <td className="py-3 px-2 text-right font-mono">{formatIDR(item.unitPrice)}</td>
                <td className="py-3 px-2 text-right font-mono font-bold text-on-surface">
                  {formatIDR(item.unitPrice * item.quantity)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="w-full sm:w-72 ml-auto flex flex-col gap-1.5 text-xs sm:text-sm">
          <div className="flex justify-between text-on-surface-variant">
            <span>Subtotal Produk</span>
            <span className="font-mono">{formatIDR(subtotal)}</span>
          </div>
          {order.discountAmount > 0 && (
            <div className="flex justify-between text-emerald-primary">
              <span>Diskon Promo</span>
              <span className="font-mono">- {formatIDR(order.discountAmount)}</span>
            </div>
          )}
          <div className="flex justify-between text-on-surface-variant">
            <span>Ongkos Kirim</span>
            <span className="font-mono">
              {order.shippingCost === 0 ? 'GRATIS' : formatIDR(order.shippingCost)}
            </span>
          </div>
          <div className="flex justify-between items-baseline border-t-2 border-primary pt-2.5 mt-1 font-display text-base font-bold text-on-surface">
            <span>Total Tagihan</span>
            <span className="font-mono">{formatIDR(order.totalAmount)}</span>
          </div>
        </div>

        <footer className="mt-8 pt-4 border-t border-border-subtle/70 text-[11px] text-text-muted">
          Dokumen ini diterbitkan secara resmi oleh OerbanStore Indonesia. Simpan invoice ini sebagai
          bukti transaksi resmi dan referensi layanan purna jual.
        </footer>
      </article>
    </div>
  );
}
