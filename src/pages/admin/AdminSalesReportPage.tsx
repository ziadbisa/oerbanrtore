import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  CreditCard,
  Download,
  Lightbulb,
  MapPin,
  Megaphone,
  Plus,
  Printer,
  RefreshCw,
  Ruler,
  Tag,
  Trash2,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { AiBusinessInsightPanel } from '../../components/AiBusinessInsightPanel';
import { SeoHead } from '../../components/SeoHead';
import { useStore } from '../../context/StoreContext';
import { formatIDR } from '../../data/catalog';
import {
  createAdSpendAdmin,
  deleteAdSpendAdmin,
  fetchAdSpendsAdmin,
  fetchAllLandingPagesAdmin,
} from '../../services/growthApi';
import { fetchAllOrdersAdmin, fetchAllProductsAdmin } from '../../services/supabaseApi';
import { OrderReceipt, Product } from '../../types';
import {
  type AdPlatform,
  type AdSpendEntry,
  type PromoLandingPage,
  computeUnitEconomicsSummary,
} from '../../utils/growthMetrics';
import {
  ReportPeriod,
  buildSalesReportCsv,
  computeSalesReportMetrics,
  filterOrdersByPeriod,
  filterOrdersForProduct,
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
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedProductId = searchParams.get('produk') || '';
  const { showToast, storeSettings } = useStore();
  const [orders, setOrders] = useState<OrderReceipt[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [adSpends, setAdSpends] = useState<AdSpendEntry[]>([]);
  const [landingPages, setLandingPages] = useState<PromoLandingPage[]>([]);
  const [adSpendReady, setAdSpendReady] = useState(true);
  const [savingAdSpend, setSavingAdSpend] = useState(false);
  const [adDate, setAdDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [adPlatform, setAdPlatform] = useState<AdPlatform>('meta');
  const [adLpId, setAdLpId] = useState('');
  const [adCampaign, setAdCampaign] = useState('');
  const [adAmount, setAdAmount] = useState<number>(0);
  const [adTax, setAdTax] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  const [period, setPeriod] = useState<ReportPeriod>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const lowStockThreshold = storeSettings.products.lowStockThreshold || 2;

  const loadData = async () => {
    setLoading(true);
    try {
      const [allOrders, allProducts, adRes, lpRes] = await Promise.all([
        fetchAllOrdersAdmin(),
        fetchAllProductsAdmin(),
        fetchAdSpendsAdmin(),
        fetchAllLandingPagesAdmin(),
      ]);
      setOrders(allOrders);
      setProducts(allProducts);
      setAdSpends(adRes.entries);
      setAdSpendReady(adRes.migrationReady);
      setLandingPages(lpRes.pages);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || null,
    [products, selectedProductId]
  );

  const scopedProducts = useMemo(
    () => (selectedProductId ? products.filter((p) => p.id === selectedProductId) : products),
    [products, selectedProductId]
  );

  const filteredOrders = useMemo(() => {
    const byPeriod = filterOrdersByPeriod(orders, period, Date.now(), customStart, customEnd);
    return selectedProductId ? filterOrdersForProduct(byPeriod, selectedProductId) : byPeriod;
  }, [orders, period, customStart, customEnd, selectedProductId]);

  const metrics = useMemo(
    () => computeSalesReportMetrics(filteredOrders, scopedProducts, lowStockThreshold),
    [filteredOrders, scopedProducts, lowStockThreshold]
  );

  const productCostById = useMemo(
    () => new Map(products.map((p) => [p.id, p.costPrice ?? 0])),
    [products]
  );

  const filteredAdSpends = useMemo(() => {
    const now = Date.now();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return adSpends.filter((entry) => {
      const entryMs = new Date(`${entry.spendDate}T12:00:00`).getTime();
      if (!Number.isFinite(entryMs)) return true;
      if (period === 'today') return entryMs >= todayStart.getTime();
      if (period === '7d') return entryMs >= now - 7 * 86400_000;
      if (period === '30d') return entryMs >= now - 30 * 86400_000;
      if (period === 'month') {
        const d = new Date(entryMs);
        const cur = new Date(now);
        return d.getFullYear() === cur.getFullYear() && d.getMonth() === cur.getMonth();
      }
      if (period === 'custom') {
        if (customStart && entry.spendDate < customStart) return false;
        if (customEnd && entry.spendDate > customEnd) return false;
      }
      return true;
    });
  }, [adSpends, customEnd, customStart, period]);

  const unitEconomics = useMemo(() => {
    let totalCogsIdr = 0;
    for (const order of filteredOrders) {
      if (order.paymentStatus !== 'paid') continue;
      for (const item of order.items || []) {
        const unitCost =
          item.unitCostPrice && item.unitCostPrice > 0
            ? item.unitCostPrice
            : (productCostById.get(item.productId) ?? 0);
        totalCogsIdr += unitCost * item.quantity;
      }
    }
    const totalAdSpendIdr = filteredAdSpends.reduce(
      (sum, a) => sum + a.amountSpent + a.taxAmount,
      0
    );
    return computeUnitEconomicsSummary({
      paidRevenueIdr: metrics.paidRevenue,
      totalCogsIdr,
      totalAdSpendIdr,
      paidOrdersCount: metrics.paidOrdersCount,
    });
  }, [filteredAdSpends, filteredOrders, metrics.paidOrdersCount, metrics.paidRevenue, productCostById]);

  const handleAddAdSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adAmount || adAmount <= 0) {
      showToast('Masukkan nominal biaya iklan (IDR) lebih dari 0.');
      return;
    }
    setSavingAdSpend(true);
    try {
      await createAdSpendAdmin({
        spendDate: adDate,
        landingPageId: adLpId || null,
        platform: adPlatform,
        campaignName: adCampaign || `${adPlatform.toUpperCase()} Campaign`,
        amountSpent: adAmount,
        taxAmount: adTax,
      });
      setAdCampaign('');
      setAdAmount(0);
      setAdTax(0);
      showToast('Biaya iklan berhasil dicatat — ROAS & Net Profit diperbarui.');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mencatat biaya iklan.');
    } finally {
      setSavingAdSpend(false);
    }
  };

  const handleDeleteAdSpend = async (id: string) => {
    if (!window.confirm('Hapus catatan biaya iklan ini?')) return;
    try {
      await deleteAdSpendAdmin(id);
      showToast('Catatan biaya iklan dihapus.');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus catatan iklan.');
    }
  };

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

  const activePeriodLabel =
    PERIOD_OPTIONS.find((p) => p.id === period)?.label || 'Periode Dipilih';

  return (
    <div className="flex flex-col gap-6 print:gap-4">
      <SeoHead title="Laporan Penjualan — Admin OerbanStore" noindex />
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
              aria-label="Tanggal mulai laporan"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="h-9 px-3 rounded-lg bg-surface-container-low border border-border-subtle font-mono"
            />
            <span className="text-text-muted">s.d.</span>
            <input
              type="date"
              aria-label="Tanggal akhir laporan"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="h-9 px-3 rounded-lg bg-surface-container-low border border-border-subtle font-mono"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter Produk Laporan"
            value={selectedProductId}
            onChange={(e) => {
              const val = e.target.value;
              if (val) {
                setSearchParams({ produk: val });
              } else {
                setSearchParams({});
              }
            }}
            className="h-9 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold text-on-surface"
          >
            <option value="">Semua Produk</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {selectedProductId && (
        <div className="p-4 rounded-2xl bg-primary text-on-primary flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm">
            <span className="font-mono text-[10px] uppercase tracking-wider text-volt-accent block">
              Filter Laporan Khusus Produk
            </span>
            <strong className="font-display">
              {selectedProduct ? selectedProduct.name : selectedProductId}
            </strong>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`/admin/produk/${selectedProductId}/edit`}
              className="h-8 px-3 rounded-lg bg-white/15 hover:bg-white/25 font-display text-xs font-bold inline-flex items-center"
            >
              Edit &amp; Stok Produk
            </Link>
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="h-8 px-3 rounded-lg bg-volt-accent text-primary font-display text-xs font-bold cursor-pointer"
            >
              Semua Produk
            </button>
          </div>
        </div>
      )}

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

      {/* Unit Economics & Net Contribution Profit (IDR) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Total HPP (COGS Lunas)
          </span>
          <div className="font-display text-2xl font-bold text-on-surface mt-1">
            {formatIDR(unitEconomics.totalCogsIdr)}
          </div>
          <span className="text-xs text-on-surface-variant mt-2 block">
            Gross Margin: <strong>{unitEconomics.grossMarginPct}%</strong> ({formatIDR(unitEconomics.grossProfitIdr)})
          </span>
        </div>

        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Total Ad Spend (Periode)
          </span>
          <div className="font-display text-2xl font-bold text-on-surface mt-1">
            {formatIDR(unitEconomics.totalAdSpendIdr)}
          </div>
          <span className="text-xs text-on-surface-variant mt-2 block">
            {filteredAdSpends.length} catatan kampanye iklan
          </span>
        </div>

        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            ROAS / POAS Efektif
          </span>
          <div className="font-display text-2xl font-bold text-primary mt-1">
            {unitEconomics.roas}x / {unitEconomics.poas}x
          </div>
          <span className="text-xs text-on-surface-variant mt-2 block">
            Return on Ad Spend vs Profit on Ad Spend
          </span>
        </div>

        <div className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Net Contribution Profit (IDR)
          </span>
          <div
            className={`font-display text-2xl font-bold mt-1 ${
              unitEconomics.netContributionProfitIdr >= 0
                ? 'text-emerald-primary'
                : 'text-crimson-danger'
            }`}
          >
            {formatIDR(unitEconomics.netContributionProfitIdr)}
          </div>
          <span className="text-xs text-on-surface-variant mt-2 block">
            Omzet Lunas − HPP − Ad Spend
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

        {/* Auto Insight Card */}
        <div className="lg:col-span-5 bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-on-surface" />
            <h2 className="font-display text-base font-bold text-on-surface">
              Ringkasan Data Otomatis
            </h2>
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
        </div>
      </div>

      {/* Dedicated AI Business Insight Section (Deterministic-First 4 Pillars + Closed-Loop Log) */}
      <AiBusinessInsightPanel
        metrics={metrics}
        unitEconomics={unitEconomics}
        periodLabel={activePeriodLabel}
      />

      {/* Daily Ad Spend Tracker (Meta / TikTok / Google) */}
      <section className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-primary" />
            <div>
              <h2 className="font-display text-base font-bold text-on-surface">
                Tracker Biaya Iklan Harian (Ad Spend IDR)
              </h2>
              <p className="text-xs text-on-surface-variant">
                Catat belanja iklan Meta, TikTok, atau Google untuk menghitung ROAS, POAS, dan Net Contribution Profit secara akurat.
              </p>
            </div>
          </div>
          <Link
            to="/admin/landing-pages"
            className="h-9 px-3.5 rounded-xl bg-surface-container hover:bg-surface-container-high font-display text-xs font-bold inline-flex items-center gap-1.5 text-on-surface"
          >
            <span>Lihat LP Scorecard</span>
          </Link>
        </div>

        {!adSpendReady ? (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs">
            Jalankan migrasi <code className="font-mono">021_growth_lp_unit_economics_and_ai_logs.sql</code> di Supabase SQL Editor untuk mengaktifkan pencatatan Ad Spend.
          </div>
        ) : (
          <>
            <form
              onSubmit={handleAddAdSpend}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
            >
              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-text-muted block mb-1">
                  Tanggal
                </span>
                <input
                  type="date"
                  value={adDate}
                  onChange={(e) => setAdDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-xs"
                />
              </label>

              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-text-muted block mb-1">
                  Platform
                </span>
                <select
                  value={adPlatform}
                  onChange={(e) => setAdPlatform(e.target.value as AdPlatform)}
                  className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold"
                >
                  <option value="meta">Meta Ads</option>
                  <option value="tiktok">TikTok Ads</option>
                  <option value="google">Google Ads</option>
                  <option value="other">Lainnya</option>
                </select>
              </label>

              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-text-muted block mb-1">
                  Landing Page (Opsional)
                </span>
                <select
                  value={adLpId}
                  onChange={(e) => setAdLpId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs"
                >
                  <option value="">Toko Umum</option>
                  {landingPages.map((lp) => (
                    <option key={lp.id} value={lp.id}>
                      /lp/{lp.slug}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-text-muted block mb-1">
                  Nama Kampanye
                </span>
                <input
                  type="text"
                  value={adCampaign}
                  onChange={(e) => setAdCampaign(e.target.value)}
                  placeholder="Promo Boxy Tee"
                  className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs"
                />
              </label>

              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-text-muted block mb-1">
                  Biaya + Pajak (IDR)
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={adAmount || ''}
                    onChange={(e) => setAdAmount(Number(e.target.value))}
                    placeholder="Spend"
                    className="w-full h-10 px-2.5 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={adTax || ''}
                    onChange={(e) => setAdTax(Number(e.target.value))}
                    placeholder="Pajak"
                    className="w-full h-10 px-2.5 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-xs"
                  />
                </div>
              </label>

              <button
                type="submit"
                disabled={savingAdSpend}
                className="h-10 px-4 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingAdSpend ? 'Menyimpan...' : 'Catat Spend'}</span>
              </button>
            </form>

            {filteredAdSpends.length > 0 && (
              <div className="overflow-x-auto pt-1">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border-subtle text-[10px] font-mono uppercase text-text-muted">
                      <th className="py-2 pr-3">Tanggal</th>
                      <th className="py-2 px-2">Platform</th>
                      <th className="py-2 px-2">Kampanye &amp; Target</th>
                      <th className="py-2 px-2 text-right">Total Spend</th>
                      <th className="py-2 pl-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/50">
                    {filteredAdSpends.slice(0, 10).map((entry) => {
                      const targetLp = landingPages.find((lp) => lp.id === entry.landingPageId);
                      return (
                        <tr key={entry.id}>
                          <td className="py-2.5 pr-3 font-mono">{entry.spendDate}</td>
                          <td className="py-2.5 px-2 font-mono uppercase font-bold">
                            {entry.platform}
                          </td>
                          <td className="py-2.5 px-2">
                            <span className="font-semibold text-on-surface">
                              {entry.campaignName || '-'}
                            </span>
                            {targetLp && (
                              <span className="ml-2 px-1.5 py-0.5 rounded bg-surface-container font-mono text-[10px]">
                                /lp/{targetLp.slug}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono font-bold">
                            {formatIDR(entry.amountSpent + entry.taxAmount)}
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteAdSpend(entry.id)}
                              aria-label="Hapus ad spend"
                              className="h-7 w-7 rounded-md bg-crimson-danger/10 text-crimson-danger inline-flex items-center justify-center hover:bg-crimson-danger/20 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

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
