import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FileText, RefreshCw, Search } from 'lucide-react';
import { AdminOrderVerifyActions } from '../../components/AdminOrderVerifyActions';
import { SeoHead } from '../../components/SeoHead';
import {
  expireAllOverdueOrdersAdminRpc,
  fetchOrdersPageAdmin,
} from '../../services/supabaseApi';
import { OrderReceipt } from '../../types';
import { formatIDR } from '../../utils/formatters';
import { getOrderStatusMeta, getPaymentStatusMeta } from '../../utils/orderStatus';

const ORDERS_PER_PAGE = 20;

export function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderReceipt[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filterPayment, setFilterPayment] = useState<
    'all' | 'awaiting_verification' | 'unpaid' | 'paid' | 'refunded'
  >('all');

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [query]);

  const loadOrders = useCallback(async (runExpireSweep = false) => {
    setLoading(true);
    try {
      if (runExpireSweep) {
        await expireAllOverdueOrdersAdminRpc().catch(() => 0);
      }
      const res = await fetchOrdersPageAdmin({
        page,
        pageSize: ORDERS_PER_PAGE,
        paymentFilter: filterPayment,
        query: debouncedQuery,
      });
      setOrders(res.orders);
      setTotalCount(res.totalCount);
    } finally {
      setLoading(false);
    }
  }, [page, filterPayment, debouncedQuery]);

  useEffect(() => {
    loadOrders(page === 1 && !debouncedQuery && filterPayment === 'all');
  }, [loadOrders, page, debouncedQuery, filterPayment]);

  const totalPages = Math.max(1, Math.ceil(totalCount / ORDERS_PER_PAGE));

  return (
    <div className="flex flex-col gap-5">
      <SeoHead title="Kelola Pesanan — Admin OerbanStore" noindex />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Daftar Pesanan ({totalCount})
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Klik pesanan untuk memverifikasi bukti transfer, input resi kurir, atau mengubah status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadOrders(true)}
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
            aria-label="Cari pesanan berdasarkan nomor order, nama pembeli, atau telepon"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari no. order, nama pembeli, atau no. HP..."
            className="w-full h-10 pl-10 pr-4 rounded-xl bg-surface-white border border-border-subtle text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter status pembayaran">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'awaiting_verification', label: 'Perlu Verifikasi' },
              { id: 'unpaid', label: 'Belum Lunas' },
              { id: 'paid', label: 'Lunas' },
              { id: 'refunded', label: 'Refund' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filterPayment === tab.id}
              onClick={() => {
                setFilterPayment(tab.id);
                setPage(1);
              }}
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

      {orders.length === 0 ? (
        <div className="bg-surface-white rounded-2xl p-10 text-center border border-border-subtle/60 text-sm text-on-surface-variant">
          {loading ? 'Memuat daftar pesanan...' : 'Tidak ada pesanan yang cocok dengan filter.'}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((order) => (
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
                    {(() => {
                      const payMeta = getPaymentStatusMeta(order.paymentStatus);
                      const ordMeta = getOrderStatusMeta(order.status);
                      return (
                        <>
                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${payMeta.badgeClass}`}
                          >
                            {payMeta.label}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${ordMeta.badgeClass}`}
                          >
                            {ordMeta.shortLabel}
                          </span>
                        </>
                      );
                    })()}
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

              <AdminOrderVerifyActions order={order} onVerified={() => loadOrders(false)} />
            </div>
          ))}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <nav
          aria-label="Navigasi Halaman Pesanan"
          className="flex flex-wrap items-center justify-between gap-3 bg-surface-white rounded-2xl p-3.5 border border-border-subtle/60"
        >
          <span className="font-mono text-xs text-text-muted">
            Halaman <strong className="text-on-surface">{page}</strong> dari{' '}
            <strong className="text-on-surface">{totalPages}</strong> ({totalCount} pesanan)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-9 px-3 rounded-xl border border-border-subtle bg-surface-white hover:bg-surface-container font-display text-xs font-bold inline-flex items-center gap-1 disabled:opacity-45"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-9 px-3 rounded-xl border border-border-subtle bg-surface-white hover:bg-surface-container font-display text-xs font-bold inline-flex items-center gap-1 disabled:opacity-45"
            >
              <span>Berikutnya</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
