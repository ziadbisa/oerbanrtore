import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Package, RefreshCw, ShoppingBag, Truck } from 'lucide-react';
import { formatIDR } from '../data/catalog';
import { OrderReceipt } from '../types';
import { InvoiceModal } from './InvoiceModal';
import { PaymentCountdown } from './PaymentCountdown';
import { PaymentProofPanel } from './PaymentProofPanel';

interface OrdersViewProps {
  orders: OrderReceipt[];
  userId?: string;
  isAuthenticated: boolean;
  onRefreshOrders: () => Promise<void>;
  onOrderUpdated: (orderId: string, patch: Partial<OrderReceipt>) => void;
  onOrderExpired: (orderId: string) => void;
  onGoAuth: () => void;
  onBrowseCatalog: () => void;
  onBack: () => void;
}

const ORDER_STATUS_TEXT: Record<string, string> = {
  pending_payment: 'Menunggu Pembayaran',
  packed: 'Dikemas Gudang JKT',
  shipped: 'Dalam Pengiriman',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
  expired: 'Kedaluwarsa',
};

export function OrdersView({
  orders,
  userId,
  isAuthenticated,
  onRefreshOrders,
  onOrderUpdated,
  onOrderExpired,
  onGoAuth,
  onBrowseCatalog,
  onBack,
}: OrdersViewProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<OrderReceipt | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshOrders();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <div className="max-w-4xl mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali"
              className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                Pesanan Saya
              </h1>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Pantau batas bayar 1 jam, unggah bukti transfer, dan unduh Invoice PDF.
              </p>
            </div>
          </div>

          {isAuthenticated && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-container shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}
        </div>

        {!isAuthenticated && orders.length === 0 ? (
          <div className="bg-surface-white rounded-2xl p-8 text-center border border-border-subtle/60 flex flex-col items-center gap-4">
            <Package className="w-10 h-10 text-text-muted" />
            <div>
              <h2 className="font-display text-lg font-bold text-on-surface">
                Masuk untuk Melihat Pesanan
              </h2>
              <p className="text-sm text-on-surface-variant mt-1">
                Riwayat pesanan, upload bukti transfer, dan invoice tersimpan aman di akun Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoAuth}
              className="h-11 px-6 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider"
            >
              Masuk / Daftar
            </button>
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-surface-white rounded-2xl p-10 text-center border border-border-subtle/60 flex flex-col items-center gap-4">
            <ShoppingBag className="w-10 h-10 text-text-muted" />
            <div>
              <h2 className="font-display text-lg font-bold text-on-surface">
                Belum ada pesanan
              </h2>
              <p className="text-sm text-on-surface-variant mt-1">
                Pesanan Anda setelah checkout akan muncul di sini.
              </p>
            </div>
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="h-11 px-6 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider"
            >
              Mulai Belanja
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {orders.map((order) => (
              <article
                key={order.id || order.orderNumber}
                className="bg-surface-white rounded-2xl p-5 sm:p-6 shadow-sm border border-border-subtle/60 flex flex-col gap-5"
              >
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-subtle pb-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display text-lg font-bold text-on-surface">
                        Order #{order.orderNumber}
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full bg-surface-container font-mono text-[10px] font-bold uppercase text-on-surface">
                        {ORDER_STATUS_TEXT[order.status || 'pending_payment'] || order.status}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-text-muted mt-0.5">{order.createdAt}</p>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="block font-mono text-[10px] uppercase text-text-muted">
                      Total Tagihan
                    </span>
                    <span className="font-mono text-lg font-bold text-primary tabular-nums">
                      {formatIDR(order.totalAmount)}
                    </span>
                  </div>
                </div>

                {/* 1-Hour Countdown */}
                <PaymentCountdown
                  expiresAt={order.paymentExpiresAt}
                  status={order.status}
                  onExpire={() => {
                    if (order.id && order.status === 'pending_payment') {
                      onOrderExpired(order.id);
                    }
                  }}
                />

                {/* Fulfillment Progress */}
                <div className="grid grid-cols-3 gap-2 p-3.5 rounded-xl bg-surface-container text-center">
                  <div className="flex flex-col items-center gap-1">
                    <CheckCircle2 className="w-4 h-4 text-secondary" />
                    <span className="font-mono text-[10px] font-bold uppercase text-on-surface">
                      Order Masuk
                    </span>
                  </div>
                  <div
                    className={`flex flex-col items-center gap-1 ${
                      order.statusStep >= 1 ? '' : 'opacity-45'
                    }`}
                  >
                    <Package
                      className={`w-4 h-4 ${
                        order.statusStep >= 1 ? 'text-primary' : 'text-on-surface-variant'
                      }`}
                    />
                    <span className="font-mono text-[10px] font-bold uppercase text-on-surface">
                      Dikemas
                    </span>
                  </div>
                  <div
                    className={`flex flex-col items-center gap-1 ${
                      order.statusStep >= 2 ? '' : 'opacity-45'
                    }`}
                  >
                    <Truck
                      className={`w-4 h-4 ${
                        order.statusStep >= 2 ? 'text-secondary' : 'text-on-surface-variant'
                      }`}
                    />
                    <span className="font-mono text-[10px] font-bold uppercase text-on-surface-variant">
                      Dikirim
                    </span>
                  </div>
                </div>

                {/* Items & Address */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-surface-container-low">
                    <span className="block font-mono text-[10px] uppercase text-text-muted mb-1">
                      Alamat Pengiriman
                    </span>
                    <p className="font-semibold text-on-surface">{order.customerName}</p>
                    <p className="font-mono text-on-surface-variant">{order.phone}</p>
                    <p className="text-on-surface-variant mt-1">
                      {order.address}
                      {order.district ? `, Kec. ${order.district}` : ''}, {order.city}
                      {order.province ? `, ${order.province}` : ''} {order.postalCode}
                    </p>
                    {order.notes && (
                      <p className="text-text-muted mt-1">Catatan: {order.notes}</p>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-surface-container-low flex flex-col gap-1.5">
                    <span className="block font-mono text-[10px] uppercase text-text-muted">
                      Item Pesanan
                    </span>
                    {order.items.map((item) => (
                      <div
                        key={`${order.orderNumber}-${item.productId}-${item.size}-${item.variantColor || ''}`}
                        className="flex justify-between text-on-surface"
                      >
                        <span className="truncate pr-2">
                          {item.quantity}x {item.name} (
                          {item.variantColor ? `${item.variantColor}, ` : ''}
                          {item.size})
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {formatIDR(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Payment Info + Upload Proof + Invoice */}
                <PaymentProofPanel
                  order={order}
                  userId={userId}
                  onProofSubmitted={(patch) => {
                    if (order.id) onOrderUpdated(order.id, patch);
                  }}
                  onOpenInvoice={() => setInvoiceOrder(order)}
                />
              </article>
            ))}
          </div>
        )}
      </div>

      {invoiceOrder && (
        <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
      )}
    </section>
  );
}
