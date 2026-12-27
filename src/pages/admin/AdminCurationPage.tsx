import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Link2,
  RefreshCw,
  Rss,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { SeoHead } from '../../components/SeoHead';
import { useStore } from '../../context/StoreContext';
import {
  AdminRawIngestionRow,
  fetchAdminCurationData,
  removeStoreContentLinkAdmin,
  toggleContentSourceAdmin,
  triggerUrbanIngestApi,
  triggerUrbanSynthesizeApi,
  updateContentStatusAdmin,
  updateRawItemStatusAdmin,
  upsertStoreContentLinkAdmin,
} from '../../services/urbanApi';
import {
  URBAN_FORMAT_META,
  URBAN_PILLAR_META,
  UrbanContentItem,
  UrbanContentSource,
  UrbanContentStatus,
} from '../../utils/urbanCuration';

type CurationTab = 'queue' | 'contents' | 'sources';

export function AdminCurationPage() {
  const { products, showToast } = useStore();
  const [activeTab, setActiveTab] = useState<CurationTab>('queue');
  const [sources, setSources] = useState<UrbanContentSource[]>([]);
  const [rawQueue, setRawQueue] = useState<AdminRawIngestionRow[]>([]);
  const [contents, setContents] = useState<UrbanContentItem[]>([]);
  const [dbReady, setDbReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [ingesting, setIngesting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Store Bridge form state
  const [linkContentId, setLinkContentId] = useState('');
  const [linkProductId, setLinkProductId] = useState('');
  const [linkReason, setLinkReason] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchAdminCurationData();
      setSources(res.sources);
      setRawQueue(res.rawQueue);
      setContents(res.contents);
      setDbReady(res.dbReady);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRunIngest = async () => {
    setIngesting(true);
    try {
      const res = await triggerUrbanIngestApi();
      showToast(
        `Ingest selesai (${res.fetchedSources} sumber): ${res.insertedNew} baru (${res.readyCount} siap sintesis, ${res.reviewCount} review, ${res.rejectedCount} ditolak), ${res.skippedDuplicate} duplikat dilewati.`
      );
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menjalankan pipeline ingest.');
    } finally {
      setIngesting(false);
    }
  };

  const handleSynthesize = async (rawItemId: string) => {
    setBusyId(rawItemId);
    try {
      const res = await triggerUrbanSynthesizeApi(rawItemId);
      showToast(res.message || 'Sintesis selesai.');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menjalankan sintesis editorial.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRawStatus = async (rawItemId: string, status: 'READY_FOR_SYNTHESIS' | 'REJECTED') => {
    setBusyId(rawItemId);
    try {
      await updateRawItemStatusAdmin(rawItemId, status);
      showToast(
        status === 'READY_FOR_SYNTHESIS'
          ? 'Item disetujui untuk sintesis editorial.'
          : 'Item ditolak.'
      );
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status item.');
    } finally {
      setBusyId(null);
    }
  };

  const handleContentStatus = async (contentId: string, status: UrbanContentStatus) => {
    setBusyId(contentId);
    try {
      await updateContentStatusAdmin(contentId, status);
      showToast(`Status konten diperbarui ke ${status}.`);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status konten.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddStoreLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkContentId || !linkProductId) {
      showToast('Pilih konten dan produk Store terlebih dahulu.');
      return;
    }
    setBusyId('store-link');
    try {
      await upsertStoreContentLinkAdmin({
        contentId: linkContentId,
        productId: linkProductId,
        matchReason: linkReason,
      });
      setLinkReason('');
      showToast('Tautan produk Store Bridge berhasil disimpan.');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menautkan produk.');
    } finally {
      setBusyId(null);
    }
  };

  const reviewQueueCount = rawQueue.filter(
    (r) => r.pipelineStatus === 'HUMAN_REVIEW' || r.pipelineStatus === 'READY_FOR_SYNTHESIS'
  ).length;

  return (
    <div className="flex flex-col gap-6">
      <SeoHead title="Kurasi Konten Urban — Admin OerbanStore" noindex />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Kurasi Konten Urban &amp; Pipeline Bukti
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Tinjau antrean Quality Gate, kelola whitelist Tier 1 &amp; Tier 2, publikasi konten, dan tautkan Store Bridge.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={ingesting || !dbReady}
            onClick={handleRunIngest}
            className="h-10 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-primary-container disabled:opacity-50"
          >
            <Rss className={`w-3.5 h-3.5 ${ingesting ? 'animate-pulse' : ''}`} aria-hidden="true" />
            <span>{ingesting ? 'Menarik Feed...' : 'Tarik Feed Otomatis'}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={loadData}
            className="h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-container"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {!dbReady && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-950 text-xs sm:text-sm flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
          <span>
            Tabel kurasi Urban belum ditemukan di Supabase. Jalankan migrasi{' '}
            <code className="font-mono font-bold">
              supabase/migrations/019_urban_curation_schema_and_seed.sql
            </code>{' '}
            di Supabase SQL Editor untuk mengaktifkan manajemen live. Saat ini menampilkan preview seed lokal.
          </span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Tab Kurasi Urban">
        {[
          { id: 'queue' as const, label: `Antrean Review (${reviewQueueCount})` },
          { id: 'contents' as const, label: `Konten & Store Bridge (${contents.length})` },
          { id: 'sources' as const, label: `Whitelist Sumber (${sources.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`h-10 px-4 rounded-xl font-display text-xs font-bold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-primary text-on-primary'
                : 'bg-surface-white border border-border-subtle text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: RAW INGESTION QUEUE */}
      {activeTab === 'queue' && (
        <div className="bg-surface-white rounded-2xl border border-border-subtle/70 shadow-xs divide-y divide-border-subtle/60">
          {rawQueue.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center gap-2">
              <BookOpen className="w-6 h-6 text-text-muted" aria-hidden="true" />
              <p className="font-display text-sm font-bold text-on-surface">
                Antrean Staging Kosong
              </p>
              <p className="text-xs text-on-surface-variant max-w-md">
                Klik &ldquo;Tarik Feed Otomatis&rdquo; untuk menarik item baru dari sumber RSS &amp; YouTube aktif di whitelist dan menjalankannya melalui Content Quality Gate v2.
              </p>
            </div>
          ) : (
            rawQueue.map((item) => (
              <div key={item.id} className="p-4 sm:p-5 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-primary text-volt-accent font-mono text-[10px] font-bold uppercase">
                      {item.pipelineStatus}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-container font-mono text-[10px] font-bold">
                      Skor {item.qualityScore}/100
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-container font-mono text-[10px] uppercase">
                      {item.sourcePillar} · T{item.sourceTier}
                    </span>
                    {item.redFlagSeverity !== 'NONE' && (
                      <span className="px-2 py-0.5 rounded bg-crimson-danger/10 text-crimson-danger font-mono text-[10px] font-bold">
                        RED-FLAG: {item.redFlagSeverity} ({item.redFlagMatches.join(', ')})
                      </span>
                    )}
                    {item.hasSensitiveMedicalTrigger && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-900 font-mono text-[10px] font-bold">
                        SENSITIF / VERIFIKASI MEDIS
                      </span>
                    )}
                  </div>
                  <a
                    href={item.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span>{item.sourceName}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>

                <h2 className="font-display text-sm font-bold text-on-surface">{item.rawTitle}</h2>

                {item.pipelineStatus !== 'REJECTED' && item.pipelineStatus !== 'SYNTHESIZED' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleSynthesize(item.id)}
                      className="h-8 px-3 rounded-lg bg-primary text-on-primary font-display text-[11px] font-bold inline-flex items-center gap-1 hover:bg-primary-container disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-volt-accent" aria-hidden="true" />
                      <span>Sintesis Editorial AI</span>
                    </button>
                    {item.pipelineStatus === 'HUMAN_REVIEW' && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleRawStatus(item.id, 'READY_FOR_SYNTHESIS')}
                        className="h-8 px-3 rounded-lg bg-emerald-primary/15 text-emerald-primary font-display text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Loloskan Review</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleRawStatus(item.id, 'REJECTED')}
                      className="h-8 px-3 rounded-lg border border-crimson-danger/40 text-crimson-danger font-display text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tolak</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: PUBLISHED/DRAFT CONTENTS + STORE BRIDGE */}
      {activeTab === 'contents' && (
        <div className="flex flex-col gap-5">
          {dbReady && (
            <form
              onSubmit={handleAddStoreLink}
              className="bg-surface-white rounded-2xl p-5 border border-border-subtle/70 shadow-xs flex flex-col gap-3"
            >
              <div className="flex items-center gap-2 text-on-surface">
                <Link2 className="w-4 h-4" aria-hidden="true" />
                <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                  Tautkan Konten Urban ke Produk OerbanStore (Store Bridge)
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  aria-label="Pilih konten Urban"
                  value={linkContentId}
                  onChange={(e) => setLinkContentId(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold"
                >
                  <option value="">Pilih Konten Urban...</option>
                  {contents.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{URBAN_PILLAR_META[c.pillar].label}] {c.title}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Pilih produk OerbanStore"
                  value={linkProductId}
                  onChange={(e) => setLinkProductId(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold"
                >
                  <option value="">Pilih Produk OerbanStore...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="Alasan relevansi produk"
                  value={linkReason}
                  onChange={(e) => setLinkReason(e.target.value)}
                  placeholder="Alasan kecocokan objektif..."
                  className="h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busyId === 'store-link'}
                className="h-9 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold self-start hover:bg-primary-container disabled:opacity-50"
              >
                Simpan Tautan Produk
              </button>
            </form>
          )}

          <div className="bg-surface-white rounded-2xl border border-border-subtle/70 shadow-xs divide-y divide-border-subtle/60">
            {contents.map((c) => (
              <div key={c.id} className="p-4 sm:p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-primary text-volt-accent font-mono text-[10px] font-bold uppercase">
                        {URBAN_PILLAR_META[c.pillar].label}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-surface-container font-mono text-[10px] font-bold uppercase">
                        {URBAN_FORMAT_META[c.contentFormat].shortLabel}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-secondary">
                        Skor {c.qualityScore}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-surface-container-high font-mono text-[10px] font-bold">
                        {c.status}
                      </span>
                    </div>
                    <Link
                      to={`/urban/${c.pillar}/${c.slug}`}
                      className="font-display text-sm font-bold text-on-surface hover:underline block mt-1"
                    >
                      {c.title}
                    </Link>
                    <p className="text-[11px] text-text-muted mt-0.5">
                      Sumber: {c.sourceName} · {c.tagSlugs.length} tag tervalidasi
                    </p>
                  </div>

                  {dbReady && (
                    <select
                      aria-label={`Status publikasi ${c.title}`}
                      value={c.status}
                      disabled={busyId === c.id}
                      onChange={(e) => handleContentStatus(c.id, e.target.value as UrbanContentStatus)}
                      className="h-9 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-bold"
                    >
                      <option value="DRAFT">DRAFT</option>
                      <option value="REVIEW">REVIEW</option>
                      <option value="PUBLISHED">PUBLISHED</option>
                      <option value="ARCHIVED">ARCHIVED</option>
                    </select>
                  )}
                </div>

                {c.storeLinks.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {c.storeLinks.map((lnk) => {
                      const prodName =
                        products.find((p) => p.id === lnk.productId)?.name || lnk.productId;
                      return (
                        <span
                          key={lnk.productId}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-low border border-border-subtle/70 text-[11px] font-semibold text-on-surface"
                        >
                          <span>Store: {prodName}</span>
                          {dbReady && (
                            <button
                              type="button"
                              aria-label={`Hapus tautan ${prodName}`}
                              onClick={async () => {
                                await removeStoreContentLinkAdmin(c.id, lnk.productId);
                                showToast('Tautan produk dihapus.');
                                await loadData();
                              }}
                              className="text-text-muted hover:text-crimson-danger"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: WHITELIST SOURCES */}
      {activeTab === 'sources' && (
        <div className="bg-surface-white rounded-2xl border border-border-subtle/70 shadow-xs divide-y divide-border-subtle/60">
          {sources.map((src) => (
            <div
              key={src.sourceKey}
              className="p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <ShieldCheck className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
                  <span className="font-display text-sm font-bold text-on-surface">{src.name}</span>
                  <span className="px-2 py-0.2 rounded bg-primary text-volt-accent font-mono text-[10px] font-bold">
                    TIER {src.tier}
                  </span>
                  <span className="px-2 py-0.2 rounded bg-surface-container font-mono text-[10px] uppercase">
                    {src.pillar} · {src.sourceType}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant mt-0.5">{src.credentialNote}</p>
              </div>

              {dbReady && src.id && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleContentSourceAdmin(src.id!, {
                        isAutoIngest: !src.isAutoIngest,
                      });
                      showToast(`Auto-ingest ${src.name} diperbarui.`);
                      await loadData();
                    }}
                    className={`h-8 px-3 rounded-lg text-[11px] font-bold ${
                      src.isAutoIngest
                        ? 'bg-volt-accent text-primary'
                        : 'bg-surface-container text-text-muted'
                    }`}
                  >
                    {src.isAutoIngest ? 'Auto-Ingest ON' : 'Evergreen Ref'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleContentSourceAdmin(src.id!, { isActive: !src.isActive });
                      showToast(`Status aktif ${src.name} diperbarui.`);
                      await loadData();
                    }}
                    className={`h-8 px-3 rounded-lg text-[11px] font-bold ${
                      src.isActive
                        ? 'bg-emerald-primary/15 text-emerald-primary'
                        : 'bg-crimson-danger/10 text-crimson-danger'
                    }`}
                  >
                    {src.isActive ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
