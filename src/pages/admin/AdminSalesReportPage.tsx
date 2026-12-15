import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  CreditCard,
  Download,
  Lightbulb,
  Loader2,
  MapPin,
  Printer,
  RefreshCw,
  Ruler,
  Sparkles,
  Tag,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatIDR } from '../../data/catalog';
import { fetchAllOrdersAdmin, fetchAllProductsAdmin } from '../../services/supabaseApi';
import { OrderReceipt, Product } from '../../types';
import { loadAdminSettingsFromStorage } from '../../utils/adminSettings';
import {
  ReportPeriod,
  buildSalesReportCsv,
  computeSalesReportMetrics,
  filterOrdersByPeriod,
} from '../../utils/salesReport';

const PERIOD_OPTIONS: Array<{ id: ReportPeriod; label: string }> = [
  { id: 'today', label: 'Hari Ini' },
  { id: '7d', label: '7 Hari' },
  { id: '30d', label: '30 Hari' },
  { id: 'month', label: 'Bulan Ini' },
  { id: 'all', label: 'Semua Waktu' },
  { id: 'custom', label: 'Custom' },
];

export function AdminSalesReportPage() {
  const { showToast } = useStore();
  const [orders, setOrders] = useState<OrderReceipt[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [period, setPeriod] = useState<ReportPeriod>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const [aiInsight, setAiInsight] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const adminSettings = useMemo(() => loadAdminSettingsFromStorage(), []);
  const lowStockThreshold = adminSettings.products.lowStockThreshold || 2;

  const loadData = async () => {
    setLoading(true);
    try {
      const [allOrders, allProducts] = await Promise.all([
        fetchAllOrdersAdmin(),
        fetchAllProductsAdmin(),
      ]);
      setOrders(allOrders);
      setProducts(allProducts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredOrders = useMemo(
    () => filterOrdersByPeriod(orders, period, Date.now(), customStart, customEnd),
    [orders, period, customStart, customEnd]
  );

  const metrics = useMemo(
    () => computeSalesReportMetrics(filteredOrders, products, lowStockThreshold),
    [filteredOrders, products, lowStockThreshold]
  );

  const maxDailyRevenue = useMemo(
    () => Math.max(1, ...metrics.dailySeries.map((d) => d.revenue)),
    [metrics.dailySeries]
  );

  const handleExportCsv = () => {
    const csv = buildSalesReportCsv(filteredOrders);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-penjualan-oerbanstore-${period}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Laporan ${filteredOrders.length} transaksi diekspor ke CSV.`);
  };

  const handleGenerateAiInsight = async () => {
    setAiLoading(true);
    try {
      const periodLabel = PERIOD_OPTIONS.find((p) => p.id === period)?.label || period;
      const res = await fetch('/api/ai-sales-insight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodLabel,
          paidRevenue: metrics.paidRevenue,
          totalOrders: metrics.totalOrders,
          paidOrdersCount: metrics.paidOrdersCount,
          expiredOrCancelledCount: metrics.expiredOrCancelledCount,
          paymentConversionRate: metrics.paymentConversionRate,
          aov: metrics.aov,
          pendingPotentialRevenue: metrics.pendingPotentialRevenue,
          topProducts: metrics.topProducts.slice(0, 5),
          sizeBreakdown: metrics.sizeBreakdown,
          criticalBestSellers: metrics.criticalBestSellers.slice(0, 5).map((c) => ({
            name: c.name,
            lowSizes: c.lowSizes,
          })),
          slowMovingProducts: metrics.slowMovingProducts.slice(0, 5).map((s) => ({
            name: s.name,
            totalStock: s.totalStock,
          })),
          topCities: metrics.topCities.slice(0, 5),
          paymentBreakdown: metrics.paymentBreakdown,
          totalPromoDiscount: metrics.totalPromoDiscount,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { insight?: string; error?: string };
      if (!res.ok || !data.insight) {
        showToast(data.error || 'Gagal membuat ringkasan AI.');
        return;
      }
      setAiInsight(data.insight);
    } catch {
      showToast('Koneksi layanan AI gagal. Coba lagi sebentar.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 print:gap-4">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Laporan Penjualan &amp; Insight Bisnis
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Pantau omzet lunas, konversi checkout, performa produk &amp; ukuran, serta sebaran wilayah.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-container"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredOrders.length === 0}
            className="h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-container disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-primary-container"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak PDF
          </button>
        </div>
      </div>

      {/* Filter Periode */}
      <div className="bg-surface-white rounded-2xl p-4 border border-border-subtle/60 shadow-xs flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              className={`h-9 px-3.5 rounded-xl font-display text-xs font-bold transition-colors ${
                period === opt.id
                  ? 'bg-primary text-white'
                  : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="h-9 px-3 rounded-lg bg-surface-container-low border border-border-subtle font-mono"
            />
            <span className="text-text-muted">s.d.</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="h-9 px-3 rounded-lg bg-surface-container-low border border-border-subtle font-mono"
            />
          </div>
        )}
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Omzet Terkonfirmasi (Lunas)
          </span>
          <div className="font-display text-2xl font-bold text-emerald-primary mt-1">
            {formatIDR(metrics.paidRevenue)}
          </div>
          <span className="text-xs text-on-surface-variant mt-2 block">
            {metrics.totalItemsSold} item terjual lunas
          </span>
        </div>

        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Konversi Bayar &amp; Order
          </span>
          <div className="font-display text-2xl font-bold text-on-surface mt-1">
            {metrics.paymentConversionRate}% ({metrics.paidOrdersCount}/{metrics.totalOrders})
          </div>
          <span className="text-xs text-crimson-danger mt-2 block">
            {metrics.expiredOrCancelledCount} kedaluwarsa / dibatalkan
          </span>
        </div>

        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Rata-Rata Order (AOV)
          </span>
          <div className="font-display text-2xl font-bold text-on-surface mt-1">
            {formatIDR(metrics.aov)}
          </div>
          <span className="text-xs text-on-surface-variant mt-2 block">
            Per transaksi lunas
          </span>
        </div>

        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Potensi Omzet Pending
          </span>
          <div className="font-display text-2xl font-bold text-on-surface mt-1">
            {formatIDR(metrics.pendingPotentialRevenue)}
          </div>
          <span className="text-xs text-on-surface-variant mt-2 block">
            {metrics.awaitingVerificationCount} bukti menunggu ACC admin
          </span>
        </div>
      </div>

      {/* Tren Penjualan Harian + Ringkasan Insight Bisnis */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-on-surface" />
              <h2 className="font-display text-base font-bold text-on-surface">
                Tren Omzet &amp; Pesanan Harian
              </h2>
            </div>
            <span className="font-mono text-[11px] text-text-muted">
              {metrics.dailySeries.length} hari aktif
            </span>
          </div>

          {metrics.dailySeries.length === 0 ? (
            <div className="p-8 rounded-xl bg-surface-container-low text-center text-xs text-on-surface-variant">
              Belum ada data transaksi pada periode ini.
            </div>
          ) : (
            <div className="flex items-end gap-2 h-48 pt-6 overflow-x-auto pb-2">
              {metrics.dailySeries.map((day) => {
                const heightPct = Math.max(8, Math.round((day.revenue / maxDailyRevenue) * 100));
                return (
                  <div
                    key={day.dateKey}
                    className="flex-1 min-w-[44px] flex flex-col items-center gap-1.5 h-full justify-end group"
                    title={`${day.label}: ${formatIDR(day.revenue)} (${day.ordersCount} order)`}
                  >
                    <span className="font-mono text-[10px] text-text-muted opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                      {formatIDR(day.revenue)}
                    </span>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className="w-full max-w-[36px] rounded-t-lg bg-primary group-hover:bg-emerald-primary transition-colors relative flex items-start justify-center"
                    >
                      <span className="font-mono text-[9px] font-bold text-white/90 pt-1">
                        {day.ordersCount}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-on-surface-variant whitespace-nowrap">
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Auto Insight & AI Business Executive Summary */}
        <div className="lg:col-span-5 bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-on-surface" />
              <h2 className="font-display text-base font-bold text-on-surface">
                Insight Keadaan Toko
              </h2>
            </div>

            <button
              type="button"
              disabled={aiLoading}
              onClick={handleGenerateAiInsight}
              className="h-8 px-3 rounded-lg bg-primary text-volt-accent hover:bg-primary-container font-display text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 print:hidden cursor-pointer"
            >
              {aiLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Menganalisis...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Analisis AI</span>
                </>
              )}
            </button>
          </div>

          <ul className="flex flex-col gap-2 text-xs text-on-surface-variant leading-relaxed">
            {metrics.autoInsights.map((line, i) => (
              <li
                key={i}
                className="p-2.5 rounded-xl bg-surface-container-low border border-border-subtle/50"
              >
                {line}
              </li>
            ))}
          </ul>

          {aiInsight && (
            <div className="p-3.5 rounded-xl bg-primary text-on-primary text-xs leading-relaxed whitespace-pre-line flex flex-col gap-1.5">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-volt-accent">
                Ringkasan Strategis AI
              </span>
              <span>{aiInsight}</span>
            </div>
          )}
        </div>
      </div>

      {/* Produk Terlaris, Distribusi Size & Kesehatan Stok */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-on-surface" />
              <h2 className="font-display text-base font-bold text-on-surface">
                Produk Terlaris (Lunas)
              </h2>
            </div>
            <Link to="/admin/produk" className="text-xs font-bold text-on-surface hover:underline">
              Kelola Produk →
            </Link>
          </div>

          {metrics.topProducts.length === 0 ? (
            <p className="text-xs text-on-surface-variant">
              Belum ada penjualan lunas untuk produk pada periode ini.
            </p>
          ) : (
            <div className="divide-y divide-border-subtle/60">
              {metrics.topProducts.slice(0, 5).map((item, idx) => (
                <div key={item.productId} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-display text-xs sm:text-sm font-bold text-on-surface block truncate">
                      {idx + 1}. {item.name}
                    </span>
                    <span className="text-[11px] text-on-surface-variant">
                      Terjual {item.qtySold} pcs
                      {item.remainingStock !== null ? ` · Sisa stok ${item.remainingStock}` : ''}
                    </span>
                  </div>
                  <span className="font-mono text-xs sm:text-sm font-bold text-emerald-primary shrink-0">
                    {formatIDR(item.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 flex flex-col gap-6">
          {/* Size Performance */}
          <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Ruler className="w-4 h-4 text-on-surface" />
              <h2 className="font-display text-base font-bold text-on-surface">
                Distribusi Penjualan per Ukuran
              </h2>
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {metrics.sizeBreakdown.map((sz) => (
                <div
                  key={sz.size}
                  className="p-3 rounded-xl bg-surface-container-low border border-border-subtle/60 text-center"
                >
                  <span className="font-display text-sm font-bold text-on-surface block">
                    {sz.size}
                  </span>
                  <span className="font-mono text-lg font-bold text-on-surface block mt-0.5">
                    {sz.percent}%
                  </span>
                  <span className="text-[10px] text-text-muted">{sz.qty} pcs</span>
                </div>
              ))}
            </div>
          </div>

          {/* Stock Warnings & Slow Moving */}
          <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-crimson-danger" />
              <h2 className="font-display text-base font-bold text-on-surface">
                Prioritas Restock &amp; Slow-Moving
              </h2>
            </div>
            <div className="text-xs flex flex-col gap-2">
              {metrics.criticalBestSellers.length > 0 ? (
                metrics.criticalBestSellers.slice(0, 3).map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-xl bg-crimson-danger/10 text-crimson-danger flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold truncate">
                      Stok Menipis: {c.name} ({c.lowSizes.join(', ')})
                    </span>
                    <Link to={`/admin/produk/${c.id}/edit`} className="underline font-bold shrink-0">
                      Restock
                    </Link>
                  </div>
                ))
              ) : (
                <span className="text-on-surface-variant">
                  Tidak ada produk laris dengan stok di bawah ambang {lowStockThreshold} pcs.
                </span>
              )}
              {metrics.slowMovingProducts.length > 0 && (
                <div className="p-2.5 rounded-xl bg-surface-container-low text-on-surface-variant">
                  Slow-moving ({metrics.slowMovingProducts.length} SKU belum terjual pada periode ini):{' '}
                  <strong className="text-on-surface">
                    {metrics.slowMovingProducts
                      .slice(0, 3)
                      .map((s) => s.name)
                      .join(', ')}
                  </strong>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Metode Pembayaran, Wilayah Kota, & Efektivitas Promo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-on-surface" />
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-on-surface">
              Metode Pembayaran
            </h2>
          </div>
          {metrics.paymentBreakdown.length === 0 ? (
            <span className="text-xs text-on-surface-variant">Belum ada data.</span>
          ) : (
            <div className="flex flex-col gap-2 text-xs">
              {metrics.paymentBreakdown.map((pm) => (
                <div key={pm.method} className="flex items-center justify-between gap-2">
                  <span className="text-on-surface font-medium">{pm.label}</span>
                  <span className="font-mono font-bold text-on-surface">
                    {pm.count} ({pm.percent}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-on-surface" />
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-on-surface">
              Kurir &amp; Kota Teratas
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs pb-2 border-b border-border-subtle/60">
            <Truck className="w-3.5 h-3.5 text-text-muted" />
            <span>
              Reguler: <strong>{metrics.shippingBreakdown.regulerPercent}%</strong> · Instant:{' '}
              <strong>{metrics.shippingBreakdown.instantPercent}%</strong>
            </span>
          </div>
          {metrics.topCities.length === 0 ? (
            <span className="text-xs text-on-surface-variant">Belum ada data kota.</span>
          ) : (
            <div className="flex flex-col gap-1.5 text-xs">
              {metrics.topCities.slice(0, 4).map((c) => (
                <div key={c.city} className="flex items-center justify-between gap-2">
                  <span className="truncate text-on-surface">{c.city}</span>
                  <span className="font-mono font-bold shrink-0">{c.ordersCount} order</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-on-surface" />
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-on-surface">
              Efektivitas Promo
            </h2>
          </div>
          <div className="flex flex-col gap-2 text-xs text-on-surface-variant">
            <div>
              <span className="block text-text-muted">Total Diskon Terpakai (Lunas)</span>
              <span className="font-display text-lg font-bold text-on-surface">
                {formatIDR(metrics.totalPromoDiscount)}
              </span>
            </div>
            <div>
              <span className="block text-text-muted">Transaksi Memakai Promo</span>
              <span className="font-mono text-sm font-bold text-on-surface">
                {metrics.promoOrdersCount} dari {metrics.paidOrdersCount} order lunas
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
