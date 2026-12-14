import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, RefreshCw, Search } from 'lucide-react';
import { AdminOrderVerifyActions } from '../../components/AdminOrderVerifyActions';
import { formatIDR } from '../../data/catalog';
import { fetchAllOrdersAdmin } from '../../services/supabaseApi';
import { OrderReceipt } from '../../types';

const STATUS_BADGE: Record<string, string> = {
  pending_payment: 'Menunggu Bayar',
  packed: 'Dikemas',
  shipped: 'Dikirim',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
  expired: 'Kedaluwarsa',
};

export function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [filterPayment, setFilterPayment] = useState<'all' | 'awaiting_verification' | 'unpaid' | 'paid'>('all');

  const loadOrders = async () => {
    setLoading(true);
    try {
      const data = await fetchAllOrdersAdmin();
      setOrders(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const filtered = orders.filter((o) => {
    if (filterPayment !== 'all' && o.paymentStatus !== filterPayment) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.phone.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Daftar Pesanan ({filtered.length})
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Klik pesanan untuk memverifikasi bukti transfer atau mengubah status pengiriman.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOrders}
          disabled={loading}
          className="h-10 px-4 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-2 hover:bg-surface-container"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari no. order, nama pembeli, atau no. HP..."
            className="w-full h-10 pl-10 pr-4 rounded-xl bg-surface-white border border-border-subtle text-sm"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'awaiting_verification', label: 'Perlu Verifikasi' },
              { id: 'unpaid', label: 'Belum Lunas' },
              { id: 'paid', label: 'Lunas' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterPayment(tab.id)}
              className={`h-10 px-3.5 rounded-xl font-display text-xs font-bold transition-colors ${
                filterPayment === tab.id
                  ? 'bg-primary text-white'
                  : 'bg-surface-white border border-border-subtle text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-surface-white rounded-2xl p-10 text-center border border-border-subtle/60 text-sm text-on-surface-variant">
          {loading ? 'Memuat daftar pesanan...' : 'Tidak ada pesanan yang cocok dengan filter.'}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((order) => (
            <div
              key={order.orderNumber}
              className="bg-surface-white rounded-2xl p-4 sm:p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/admin/pesanan/${order.orderNumber}`}
                      className="font-mono text-sm sm:text-base font-bold text-on-surface hover:underline"
                    >
                      {order.orderNumber}
                    </Link>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        order.paymentStatus === 'paid'
                          ? 'bg-emerald-primary/15 text-emerald-primary'
                          : order.paymentStatus === 'awaiting_verification'
                            ? 'bg-volt-accent text-on-surface'
                            : 'bg-crimson-danger/10 text-crimson-danger'
                      }`}
                    >
                      {order.paymentStatus === 'paid'
                        ? 'Lunas'
                        : order.paymentStatus === 'awaiting_verification'
                          ? 'Menunggu Verifikasi'
                          : order.paymentStatus === 'rejected'
                            ? 'Ditolak'
                            : 'Belum Bayar'}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-surface-container text-on-surface">
                      {STATUS_BADGE[order.status || 'pending_payment'] || 'Pending'}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant mt-1">
                    {order.customerName} ({order.phone}) · {order.city} · {order.createdAt}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-display text-sm font-bold text-on-surface">
                    {formatIDR(order.totalAmount)}
                  </span>
                  <Link
                    to={`/pesanan/${order.orderNumber}/invoice`}
                    className="h-9 px-3 rounded-xl border border-border-subtle font-display text-xs font-bold text-on-surface hover:bg-surface-container-low inline-flex items-center gap-1"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Invoice
                  </Link>
                  <Link
                    to={`/admin/pesanan/${order.orderNumber}`}
                    className="h-9 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container inline-flex items-center"
                  >
                    Kelola →
                  </Link>
                </div>
              </div>

              <AdminOrderVerifyActions order={order} onVerified={loadOrders} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
