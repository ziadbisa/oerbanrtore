import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Package,
  RefreshCw,
} from 'lucide-react';
import { AdminOrderVerifyActions } from '../../components/AdminOrderVerifyActions';
import { AiBusinessInsightPanel } from '../../components/AiBusinessInsightPanel';
import { SeoHead } from '../../components/SeoHead';
import { useStore } from '../../context/StoreContext';
import {
  AppErrorLogEntry,
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchPromoCodesAdmin,
  fetchRecentErrorLogsAdmin,
} from '../../services/supabaseApi';
import { OrderReceipt, Product, PromoCodeRecord } from '../../types';
import { formatIDR } from '../../utils/formatters';
import { computeSalesReportMetrics } from '../../utils/salesReport';

export function AdminDashboardPage() {
  const { storeSettings } = useStore();
  const [orders, setOrders] = useState<OrderReceipt[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [promos, setPromos] = useState<PromoCodeRecord[]>([]);
  const [recentErrors, setRecentErrors] = useState<AppErrorLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSummary = async () => {
    setLoading(true);
    try {
      const [o, p, pr, errLogs] = await Promise.all([
        fetchAllOrdersAdmin(),
        fetchAllProductsAdmin(),
        fetchPromoCodesAdmin(),
        fetchRecentErrorLogsAdmin(5),
      ]);
      setOrders(o);
      setProducts(p);
      setPromos(pr);
      setRecentErrors(errLogs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const awaitingVerification = orders.filter((o) => o.paymentStatus === 'awaiting_verification');
  const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
  const totalRevenue = paidOrders.reduce((s, o) => s + o.totalAmount, 0);
  const lowStockThreshold = storeSettings.products.lowStockThreshold || 2;
  const lowStockCount = products.filter((p) =>
    Object.values(p.stockBySize || {}).some((qty) => qty <= lowStockThreshold)
  ).length;
  const reportMetrics = useMemo(
    () => computeSalesReportMetrics(orders, products, lowStockThreshold),
    [orders, products, lowStockThreshold]
  );

  return (
    <div className="flex flex-col gap-6">
      <SeoHead title="Dashboard — Admin OerbanStore" noindex />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Admin Overview
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Ringkasan operasional OerbanStore, verifikasi bukti transfer, dan status stok.
          </p>
        </div>

        <button
          type="button"
          onClick={loadSummary}
          disabled={loading}
          className="h-10 px-4 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-2 hover:bg-surface-container"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Perlu Verifikasi Bayar
          </span>
          <div className="font-display text-2xl font-bold text-on-surface mt-1">
            {awaitingVerification.length} Pesanan
          </div>
          <Link
            to="/admin/pesanan"
            className="text-xs font-semibold text-on-surface hover:underline mt-2 inline-flex items-center gap-1"
          >
            Kelola Pesanan <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Pendapatan Terkonfirmasi
          </span>
          <div className="font-display text-2xl font-bold text-emerald-primary mt-1">
            {formatIDR(totalRevenue)}
          </div>
          <span className="text-xs text-on-surface-variant mt-2 block">
            Dari {paidOrders.length} pesanan lunas
          </span>
        </div>

        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Katalog Produk
          </span>
          <div className="font-display text-2xl font-bold text-on-surface mt-1">
            {products.length} SKU
          </div>
          <span className="text-xs text-crimson-danger font-medium mt-2 block">
            {lowStockCount} produk stok menipis (≤ {lowStockThreshold})
          </span>
        </div>

        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Kode Promo Aktif
          </span>
          <div className="font-display text-2xl font-bold text-on-surface mt-1">
            {promos.filter((p) => p.isActive).length} Promo
          </div>
          <Link
            to="/admin/promo"
            className="text-xs font-semibold text-on-surface hover:underline mt-2 inline-flex items-center gap-1"
          >
            Atur Promo <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Production Error Monitor Alert (Visible only when runtime errors occurred in last 24h) */}
      {recentErrors.length > 0 && (
        <div
          role="region"
          aria-label="Monitoring Error Produksi"
          className="bg-crimson-danger/5 rounded-2xl p-4 sm:p-5 border border-crimson-danger/25 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-crimson-danger">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm font-bold">
                Monitoring Error Produksi ({recentErrors.length} kejadian 24 jam terakhir)
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-crimson-danger/80">
              app_error_logs
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            {recentErrors.map((errLog) => (
              <div
                key={errLog.id}
                className="px-3 py-2 rounded-xl bg-surface-white border border-border-subtle/70 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[10px] font-bold uppercase text-crimson-danger mr-2">
                    [{errLog.source}]
                  </span>
                  <span className="font-semibold text-on-surface break-words">{errLog.message}</span>
                  {errLog.route && (
                    <span className="font-mono text-[10px] text-text-muted ml-2">
                      ({errLog.route})
                    </span>
                  )}
                </div>
                <span className="font-mono text-[10px] text-text-muted shrink-0">
                  {errLog.createdAt}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Business Insight */}
      <AiBusinessInsightPanel metrics={reportMetrics} periodLabel="Semua Waktu (Live)" />

      {/* Antrean Verifikasi Pembayaran */}
      <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-on-surface" />
            <h2 className="font-display text-base font-bold text-on-surface">
              Antrean Verifikasi Transfer ({awaitingVerification.length})
            </h2>
          </div>
          <Link to="/admin/pesanan" className="text-xs font-bold text-on-surface hover:underline">
            Lihat Semua Pesanan →
          </Link>
        </div>

        {awaitingVerification.length === 0 ? (
          <div className="p-6 rounded-xl bg-surface-container-low text-center flex flex-col items-center gap-2">
            <CheckCircle2 className="w-6 h-6 text-emerald-primary" />
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Tidak ada bukti transfer yang menunggu verifikasi saat ini.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border-subtle/60">
            {awaitingVerification.slice(0, 5).map((order) => (
              <div
                key={order.orderNumber}
                className="py-3.5 flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-sm font-bold text-on-surface">
                      {order.orderNumber}
                    </span>
                    <span className="text-xs text-on-surface-variant block">
                      {order.customerName} · {formatIDR(order.totalAmount)} · {order.createdAt}
                    </span>
                  </div>
                  <Link
                    to={`/admin/pesanan/${order.orderNumber}`}
                    className="h-9 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider inline-flex items-center"
                  >
                    Detail →
                  </Link>
                </div>
                <AdminOrderVerifyActions order={order} onVerified={loadSummary} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Module Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          to="/admin/pesanan"
          className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 hover:border-border-strong transition-colors flex items-center gap-3"
        >
          <ClipboardList className="w-5 h-5 text-on-surface shrink-0" />
          <div>
            <span className="font-display text-sm font-bold text-on-surface block">
              Manajemen Pesanan
            </span>
            <span className="text-xs text-on-surface-variant">
              Update status pengiriman & konfirmasi transfer
            </span>
          </div>
        </Link>

        <Link
          to="/admin/produk"
          className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 hover:border-border-strong transition-colors flex items-center gap-3"
        >
          <Package className="w-5 h-5 text-on-surface shrink-0" />
          <div>
            <span className="font-display text-sm font-bold text-on-surface block">
              Katalog & Stok Produk
            </span>
            <span className="text-xs text-on-surface-variant">
              Tambah SKU baru, upload WebP, & ubah stok size
            </span>
          </div>
        </Link>

        <Link
          to="/admin/laporan"
          className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 hover:border-border-strong transition-colors flex items-center gap-3"
        >
          <BarChart3 className="w-5 h-5 text-on-surface shrink-0" />
          <div>
            <span className="font-display text-sm font-bold text-on-surface block">
              Laporan Penjualan &amp; Insight
            </span>
            <span className="text-xs text-on-surface-variant">
              Grafik omzet, produk terlaris, export CSV &amp; AI
            </span>
          </div>
        </Link>
      </div>
    </div>
  );
}
