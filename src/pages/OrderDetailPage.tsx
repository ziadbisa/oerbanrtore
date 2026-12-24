import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileText, MapPin, Package, Truck } from 'lucide-react';
import { PaymentCountdown } from '../components/PaymentCountdown';
import { PaymentProofPanel } from '../components/PaymentProofPanel';
import { ResilientImage } from '../components/ResilientImage';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { trackOrderByNumberDb } from '../services/supabaseApi';
import { OrderReceipt } from '../types';
import { formatIDR } from '../utils/formatters';

const STATUS_STEPS = [
  'Menunggu Pembayaran',
  'Dikemas di Gudang JKT',
  'Dalam Pengiriman',
  'Selesai',
];

export function OrderDetailPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { userOrders, latestOrder, updateOrderLocal, expireOrder } = useStore();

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
      <section className="w-full px-4 sm:px-6 lg:px-10 py-14 bg-surface text-center">
        <p className="font-display text-sm text-on-surface-variant">Memuat detail pesanan...</p>
      </section>
    );
  }

  if (!order) {
    return (
      <section className="w-full px-4 sm:px-6 lg:px-10 py-14 bg-surface">
        <div className="max-w-lg mx-auto bg-surface-white rounded-3xl p-8 text-center border border-border-subtle/60 flex flex-col items-center gap-4">
          <Package className="w-10 h-10 text-text-muted" />
          <div>
            <h1 className="font-display text-xl font-bold text-on-surface">
              Pesanan Tidak Ditemukan
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Order {orderNumber} tidak ditemukan atau tidak tersedia di akun ini.
            </p>
          </div>
          <Link
            to="/pesanan"
            className="h-11 px-5 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider inline-flex items-center"
          >
            Kembali ke Daftar Pesanan
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead title={`Pesanan ${order.orderNumber} — OerbanStore`} noindex />
      <div className="max-w-4xl mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/pesanan')}
              aria-label="Kembali ke pesanan"
              className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block">
                Detail Pesanan · {order.createdAt}
              </span>
              <h1 className="font-mono text-xl sm:text-2xl font-bold text-on-surface">
                {order.orderNumber}
              </h1>
            </div>
          </div>

          <Link
            to={`/pesanan/${order.orderNumber}/invoice`}
            className="h-10 px-4 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold text-on-surface hover:bg-surface-container inline-flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4" />
            Lihat Invoice / Cetak PDF
          </Link>
        </div>

        {/* Countdown 1 Jam */}
        {order.status === 'pending_payment' && (
          <PaymentCountdown
            expiresAt={order.paymentExpiresAt}
            status={order.status}
            onExpire={() => {
              if (order.id && order.status === 'pending_payment') {
                expireOrder(order.id);
              }
            }}
          />
        )}

        {/* Payment Proof Upload & Bank Info */}
        <PaymentProofPanel
          order={order}
          userId={user?.id}
          onProofSubmitted={(patch) => {
            if (order.id) {
              updateOrderLocal(order.id, patch);
            } else {
              setFetchedOrder((prev) => (prev ? { ...prev, ...patch } : prev));
            }
          }}
          onOpenInvoice={() => navigate(`/pesanan/${order.orderNumber}/invoice`)}
        />

        {/* Status Stepper */}
        <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-on-surface" />
            <h2 className="font-display text-base font-bold text-on-surface">
              Status Pemrosesan Pesanan
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {STATUS_STEPS.map((label, idx) => {
              const active = order.status !== 'cancelled' && order.status !== 'expired' && idx <= order.statusStep;
              return (
                <div
                  key={label}
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    active
                      ? 'bg-emerald-primary/10 border-emerald-primary/30 text-emerald-primary font-bold'
                      : 'bg-surface-container-low border-border-subtle/60 text-text-muted'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Shipping Address & Items */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-2">
            <div className="flex items-center gap-2 text-on-surface">
              <MapPin className="w-4 h-4" />
              <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                Alamat Pengiriman
              </h2>
            </div>
            <p className="text-sm font-bold text-on-surface mt-1">
              {order.customerName} ({order.phone})
            </p>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              {order.address}
              {order.district ? `, Kec. ${order.district}` : ''}, {order.city}
              {order.province ? `, ${order.province}` : ''} {order.postalCode}
            </p>
            {order.notes && (
              <p className="text-xs text-text-muted italic">Catatan: {order.notes}</p>
            )}
          </div>

          <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-3">
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-on-surface">
              Item & Ringkasan Biaya
            </h2>
            <div className="flex flex-col gap-2.5">
              {order.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="flex items-center gap-3">
                  <div className="w-11 h-14 rounded-lg overflow-hidden bg-surface-container shrink-0">
                    <ResilientImage
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-xs font-bold text-on-surface truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      {item.variantColor ? `${item.variantColor} · ` : ''}Size {item.size} ×{' '}
                      {item.quantity}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-on-surface">
                    {formatIDR(item.unitPrice * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-border-subtle/60 flex justify-between text-xs font-bold text-on-surface">
              <span>Total Dibayar</span>
              <span className="font-display text-base">{formatIDR(order.totalAmount)}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
