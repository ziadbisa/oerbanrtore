import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText, Package, RefreshCw, ShoppingBag } from 'lucide-react';
import { PaymentCountdown } from '../components/PaymentCountdown';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { formatIDR } from '../utils/formatters';
import { getOrderStatusMeta, getPaymentStatusMeta } from '../utils/orderStatus';

export function OrdersPage() {
  const navigate = useNavigate();
  const { userOrders, refreshOrders, expireOrder } = useStore();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshOrders();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead title="Pesanan Saya — OerbanStore" noindex />
      <div className="max-w-4xl mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Kembali ke beranda"
              className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                Pesanan Saya
              </h1>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Buka detail pesanan untuk upload bukti transfer, pantau countdown 1 jam, & cetak Invoice.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-container shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        {userOrders.length === 0 ? (
          <div className="bg-surface-white rounded-2xl p-10 text-center border border-border-subtle/60 flex flex-col items-center gap-4">
            <Package className="w-10 h-10 text-text-muted" />
            <div>
              <h2 className="font-display text-lg font-bold text-on-surface">Belum Ada Pesanan</h2>
              <p className="text-sm text-on-surface-variant mt-1">
                Pesanan yang Anda buat akan tampil lengkap di sini.
              </p>
            </div>
            <Link
              to="/koleksi"
              className="h-11 px-6 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              Mulai Belanja
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {userOrders.map((order) => (
              <div
                key={order.orderNumber}
                className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border-subtle/60">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block">
                      No. Order · {order.createdAt}
                    </span>
                    <Link
                      to={`/pesanan/${order.orderNumber}`}
                      className="font-mono text-base font-bold text-on-surface hover:underline"
                    >
                      {order.orderNumber}
                    </Link>
                  </div>

                  <div className="flex items-center gap-2">
                    {(() => {
                      const payMeta = getPaymentStatusMeta(order.paymentStatus);
                      const ordMeta = getOrderStatusMeta(order.status);
                      return (
                        <>
                          <span
                            className={`px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wider ${payMeta.badgeClass}`}
                          >
                            {payMeta.label}
                          </span>
                          <span
                            className={`px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wider ${ordMeta.badgeClass}`}
                          >
                            {ordMeta.label}
                          </span>
                        </>
                      );
                    })()}
                  </div>
                </div>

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

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs text-on-surface-variant">
                    <span>{order.items.length} produk · Total </span>
                    <span className="font-display text-sm font-bold text-on-surface">
                      {formatIDR(order.totalAmount)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/pesanan/${order.orderNumber}/invoice`}
                      className="h-9 px-3.5 rounded-xl border border-border-subtle font-display text-xs font-bold text-on-surface hover:bg-surface-container-low inline-flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Invoice PDF
                    </Link>
                    <Link
                      to={`/pesanan/${order.orderNumber}`}
                      className="h-9 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container inline-flex items-center"
                    >
                      Detail & Bayar →
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
