import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { SeoHead } from '../../components/SeoHead';
import { useStore } from '../../context/StoreContext';
import {
  deleteLandingPageAdmin,
  fetchAllLandingPagesAdmin,
  fetchLpScorecardAdmin,
  upsertLandingPageAdmin,
} from '../../services/growthApi';
import { fetchAllProductsAdmin } from '../../services/supabaseApi';
import type { Product } from '../../types';
import { formatIDR } from '../../utils/formatters';
import {
  type LandingPageStatus,
  type LpScorecardRow,
  type PromoLandingPage,
  buildLandingPageShareUrl,
  sanitizeLandingPageSlug,
} from '../../utils/growthMetrics';

const STATUS_BADGE: Record<LandingPageStatus, string> = {
  published: 'bg-emerald-primary/15 text-emerald-primary',
  draft: 'bg-amber-100 text-amber-900',
  archived: 'bg-surface-container text-on-surface-variant',
};

export function AdminLandingPagesPage() {
  const { showToast } = useStore();
  const [pages, setPages] = useState<PromoLandingPage[]>([]);
  const [scorecard, setScorecard] = useState<LpScorecardRow[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [migrationReady, setMigrationReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeLabel, setBadgeLabel] = useState('PROMO EKSKLUSIF');
  const [primaryProductId, setPrimaryProductId] = useState('');
  const [heroImageUrl, setHeroImageUrl] = useState('');
  const [highlightsText, setHighlightsText] = useState(
    'Kualitas material terverifikasi & nyaman dipakai harian\nPembayaran QRIS / BCA VA / Mandiri VA terkonfirmasi otomatis\nPengiriman nasional 5 zona dengan resi terlacak'
  );
  const [offerNote, setOfferNote] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Beli Sekarang — Checkout Instan');
  const [promoCode, setPromoCode] = useState('OERBAN10');
  const [metaPixelId, setMetaPixelId] = useState('');
  const [tiktokPixelId, setTiktokPixelId] = useState('');
  const [status, setStatus] = useState<LandingPageStatus>('published');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [lpRes, scoreRows, allProducts] = await Promise.all([
        fetchAllLandingPagesAdmin(),
        fetchLpScorecardAdmin(),
        fetchAllProductsAdmin(),
      ]);
      setPages(lpRes.pages);
      setMigrationReady(lpRes.migrationReady);
      setScorecard(scoreRows);
      setProducts(allProducts);
      if (allProducts.length > 0 && !primaryProductId) {
        setPrimaryProductId(allProducts[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [primaryProductId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetForm = () => {
    setEditingId(undefined);
    setSlug('');
    setTitle('');
    setSubtitle('');
    setBadgeLabel('PROMO EKSKLUSIF');
    setPrimaryProductId(products[0]?.id || '');
    setHeroImageUrl('');
    setHighlightsText(
      'Kualitas material terverifikasi & nyaman dipakai harian\nPembayaran QRIS / BCA VA / Mandiri VA terkonfirmasi otomatis\nPengiriman nasional 5 zona dengan resi terlacak'
    );
    setOfferNote('');
    setCtaLabel('Beli Sekarang — Checkout Instan');
    setPromoCode('OERBAN10');
    setMetaPixelId('');
    setTiktokPixelId('');
    setStatus('published');
    setError(null);
  };

  const handleSelectEdit = (lp: PromoLandingPage) => {
    setEditingId(lp.id);
    setSlug(lp.slug);
    setTitle(lp.title);
    setSubtitle(lp.subtitle);
    setBadgeLabel(lp.badgeLabel);
    setPrimaryProductId(lp.primaryProductId);
    setHeroImageUrl(lp.heroImageUrl || '');
    setHighlightsText(lp.highlights.join('\n'));
    setOfferNote(lp.offerNote || '');
    setCtaLabel(lp.ctaLabel);
    setPromoCode(lp.promoCode || '');
    setMetaPixelId(lp.pixelConfig.metaPixelId || '');
    setTiktokPixelId(lp.pixelConfig.tiktokPixelId || '');
    setStatus(lp.status);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !primaryProductId) {
      setError('Judul landing page dan produk utama wajib dipilih.');
      return;
    }
    const finalSlug = sanitizeLandingPageSlug(slug || title);
    if (!finalSlug || finalSlug.length < 2) {
      setError('Slug tidak valid (minimal 2 karakter huruf kecil/angka).');
      return;
    }

    setSaving(true);
    try {
      await upsertLandingPageAdmin({
        id: editingId,
        slug: finalSlug,
        title,
        subtitle,
        badgeLabel,
        primaryProductId,
        heroImageUrl: heroImageUrl.trim() || undefined,
        highlights: highlightsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        offerNote: offerNote.trim() || undefined,
        ctaLabel,
        promoCode: promoCode.trim() || undefined,
        metaPixelId: metaPixelId.trim() || undefined,
        tiktokPixelId: tiktokPixelId.trim() || undefined,
        status,
      });
      showToast(
        editingId
          ? `Landing page /lp/${finalSlug} berhasil diperbarui.`
          : `Landing page baru /lp/${finalSlug} berhasil dibuat.`
      );
      resetForm();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan landing page.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (lp: PromoLandingPage) => {
    if (!window.confirm(`Hapus landing page "/lp/${lp.slug}"?`)) return;
    try {
      await deleteLandingPageAdmin(lp.id);
      showToast(`Landing page /lp/${lp.slug} dihapus.`);
      if (editingId === lp.id) resetForm();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus landing page.');
    }
  };

  const handleCopyShareLink = (lpSlug: string, utmSource: 'meta' | 'tiktok') => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.oerbanstore.my.id';
    const url = buildLandingPageShareUrl({
      origin,
      slug: lpSlug,
      utmSource,
      utmCampaign: lpSlug,
    });
    navigator.clipboard?.writeText(url);
    const key = `${lpSlug}:${utmSource}`;
    setCopiedSlug(key);
    showToast(`Link iklan ${utmSource.toUpperCase()} untuk /lp/${lpSlug} disalin.`);
    window.setTimeout(() => setCopiedSlug(null), 1600);
  };

  return (
    <div className="flex flex-col gap-6">
      <SeoHead title="Landing Pages & LP Scorecard — Admin OerbanStore" noindex />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Promo Landing Pages (`/lp/:slug`) &amp; Unit Economics
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Bangun halaman promo khusus trafik iklan Meta/TikTok/Google yang langsung terhubung ke stok &amp; checkout Midtrans OerbanStore.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={loadData}
          className="h-10 px-4 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-container cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {!migrationReady && !loading && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <strong>Migrasi Database `021` Belum Dijalankan di Supabase.</strong> Jalankan file{' '}
            <code className="font-mono">supabase/migrations/021_growth_lp_unit_economics_and_ai_logs.sql</code>{' '}
            di Supabase SQL Editor terlebih dahulu untuk mengaktifkan tabel `landing_pages`, `ad_spends`, `funnel_events`, dan `vw_lp_unit_economics_daily_idr`.
          </div>
        </div>
      )}

      {/* LP Builder Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/70 shadow-xs flex flex-col gap-4"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-primary" />
            <h2 className="font-display text-base font-bold text-on-surface">
              {editingId ? `Edit Landing Page (/lp/${slug})` : 'Buat Promo Landing Page Baru'}
            </h2>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="h-8 px-3 rounded-lg bg-surface-container text-xs font-semibold text-on-surface cursor-pointer"
            >
              + Buat Baru
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-crimson-danger/10 border border-crimson-danger/25 text-crimson-danger text-xs font-semibold">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Produk Utama (Katalog)
            </span>
            <select
              value={primaryProductId}
              onChange={(e) => setPrimaryProductId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatIDR(p.price)}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Slug URL (`/lp/...`)
            </span>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(sanitizeLandingPageSlug(e.target.value))}
              placeholder="boxy-tee-promo"
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-xs sm:text-sm"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Status Publikasi
            </span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as LandingPageStatus)}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
            >
              <option value="published">Published (Live untuk Iklan)</option>
              <option value="draft">Draft (Belum Publik)</option>
              <option value="archived">Archived</option>
            </select>
          </label>

          <label className="block sm:col-span-2">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Headline Penawaran Utama
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!editingId && !slug) setSlug(sanitizeLandingPageSlug(e.target.value));
              }}
              placeholder="Boxy Heavyweight Tee 24s — Siluet Tegas, Adem Dipakai Seharian"
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Badge Promo
            </span>
            <input
              type="text"
              value={badgeLabel}
              onChange={(e) => setBadgeLabel(e.target.value)}
              placeholder="BESTSELLER PROMO"
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
            />
          </label>

          <label className="block sm:col-span-2 lg:col-span-3">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Subjudul Penawaran
            </span>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Deskripsi singkat manfaat utama produk untuk menarik klik beli..."
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Kode Promo Otomatis (Opsional)
            </span>
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="OERBAN10"
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-xs sm:text-sm"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Teks Tombol CTA
            </span>
            <input
              type="text"
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              URL Gambar Hero Khusus (Opsional)
            </span>
            <input
              type="text"
              value={heroImageUrl}
              onChange={(e) => setHeroImageUrl(e.target.value)}
              placeholder="Kosongkan untuk pakai foto produk utama"
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Poin Keunggulan (1 baris = 1 poin)
            </span>
            <textarea
              rows={3}
              value={highlightsText}
              onChange={(e) => setHighlightsText(e.target.value)}
              className="w-full p-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
            />
          </label>

          <div className="flex flex-col gap-3">
            <label className="block">
              <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                Catatan Penawaran / Promo
              </span>
              <input
                type="text"
                value={offerNote}
                onChange={(e) => setOfferNote(e.target.value)}
                placeholder="Diskon 10% otomatis saat checkout."
                className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-text-muted block mb-1">
                  Meta Pixel ID
                </span>
                <input
                  type="text"
                  value={metaPixelId}
                  onChange={(e) => setMetaPixelId(e.target.value)}
                  placeholder="Opsional"
                  className="w-full h-9 px-2.5 rounded-lg bg-surface-container-low border border-border-subtle font-mono text-xs"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-text-muted block mb-1">
                  TikTok Pixel ID
                </span>
                <input
                  type="text"
                  value={tiktokPixelId}
                  onChange={(e) => setTiktokPixelId(e.target.value)}
                  placeholder="Opsional"
                  className="w-full h-9 px-2.5 rounded-lg bg-surface-container-low border border-border-subtle font-mono text-xs"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || !migrationReady}
            className="h-11 px-6 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : editingId ? (
              <Save className="w-4 h-4" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>{editingId ? 'Simpan Perubahan LP' : 'Buat Landing Page'}</span>
          </button>
        </div>
      </form>

      {/* LP Unit Economics Scorecard (IDR) */}
      <section className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/70 shadow-xs flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" />
            <h2 className="font-display text-base font-bold text-on-surface">
              LP Unit Economics Scorecard (IDR — 100% SQL Deterministik)
            </h2>
          </div>
          <span className="font-mono text-[11px] text-text-muted">
            {scorecard.length} landing page terlacak
          </span>
        </div>

        {scorecard.length === 0 ? (
          <div className="p-6 rounded-xl bg-surface-container-low text-center text-xs text-on-surface-variant">
            Belum ada data performa landing page. Publikasikan LP di atas lalu bagikan tautan UTM ke Meta / TikTok Ads.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border-subtle text-[10px] font-mono uppercase text-text-muted">
                  <th className="py-2.5 pr-3">Landing Page</th>
                  <th className="py-2.5 px-2 text-right">Views</th>
                  <th className="py-2.5 px-2 text-right">Order Lunas</th>
                  <th className="py-2.5 px-2 text-right">CVR</th>
                  <th className="py-2.5 px-2 text-right">Omzet Lunas</th>
                  <th className="py-2.5 px-2 text-right">HPP</th>
                  <th className="py-2.5 px-2 text-right">Ad Spend</th>
                  <th className="py-2.5 px-2 text-right">ROAS / POAS</th>
                  <th className="py-2.5 pl-2 text-right">Net Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/50">
                {scorecard.map((row) => (
                  <tr key={row.landingPageId} className="hover:bg-surface-container-low/60">
                    <td className="py-3 pr-3">
                      <span className="font-display font-bold text-on-surface block">
                        /lp/{row.slug}
                      </span>
                      <span className="text-[11px] text-on-surface-variant line-clamp-1">
                        {row.title}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-right font-mono">{row.pageViews}</td>
                    <td className="py-3 px-2 text-right font-mono font-bold">{row.paidOrders}</td>
                    <td className="py-3 px-2 text-right font-mono">{row.cvrPct}%</td>
                    <td className="py-3 px-2 text-right font-mono font-semibold">
                      {formatIDR(row.paidRevenueIdr)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-on-surface-variant">
                      {formatIDR(row.totalCogsIdr)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-on-surface-variant">
                      {formatIDR(row.totalAdSpendIdr)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono">
                      {row.roas}x / {row.poas}x
                    </td>
                    <td
                      className={`py-3 pl-2 text-right font-mono font-bold ${
                        row.netContributionProfitIdr >= 0
                          ? 'text-emerald-primary'
                          : 'text-crimson-danger'
                      }`}
                    >
                      {formatIDR(row.netContributionProfitIdr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Active LP List & Share Links */}
      <section className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/70 shadow-xs flex flex-col gap-4">
        <h2 className="font-display text-base font-bold text-on-surface">
          Daftar Landing Page ({pages.length})
        </h2>

        {pages.length === 0 ? (
          <p className="text-xs text-on-surface-variant">Belum ada landing page tersimpan.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {pages.map((lp) => {
              const linkedProd = products.find((p) => p.id === lp.primaryProductId);
              return (
                <div
                  key={lp.id}
                  className="p-4 rounded-xl bg-surface-container-low border border-border-subtle/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-primary">/lp/{lp.slug}</span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${STATUS_BADGE[lp.status]}`}
                      >
                        {lp.status}
                      </span>
                      {lp.promoCode && (
                        <span className="px-2 py-0.5 rounded bg-volt-accent text-primary font-mono text-[10px] font-bold">
                          PROMO: {lp.promoCode}
                        </span>
                      )}
                    </div>
                    <p className="font-display text-sm font-bold text-on-surface mt-1">
                      {lp.title}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Produk: <strong>{linkedProd?.name || lp.primaryProductId}</strong>
                      {linkedProd ? ` (${formatIDR(linkedProd.price)})` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyShareLink(lp.slug, 'meta')}
                      className="h-9 px-3 rounded-lg bg-surface-white border border-border-subtle hover:bg-surface-container font-mono text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedSlug === `${lp.slug}:meta` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-primary" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>Link Meta</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyShareLink(lp.slug, 'tiktok')}
                      className="h-9 px-3 rounded-lg bg-surface-white border border-border-subtle hover:bg-surface-container font-mono text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedSlug === `${lp.slug}:tiktok` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-primary" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>Link TikTok</span>
                    </button>

                    <a
                      href={`/lp/${lp.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3 rounded-lg bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center gap-1"
                    >
                      <span>Buka LP</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>

                    <button
                      type="button"
                      onClick={() => handleSelectEdit(lp)}
                      className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high font-display text-xs font-bold cursor-pointer"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(lp)}
                      aria-label={`Hapus /lp/${lp.slug}`}
                      className="h-9 w-9 rounded-lg bg-crimson-danger/10 text-crimson-danger hover:bg-crimson-danger/20 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
