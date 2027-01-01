import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  History,
  Loader2,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { getSupabaseAccessToken } from '../lib/supabase';
import { fetchAiStrategyLogsAdmin, updateAiStrategyStatusAdmin } from '../services/growthApi';
import type {
  AiStrategyActionStatus,
  AiStrategyLogEntry,
  StructuredAiSalesDiagnosis,
  UnitEconomicsSummary,
} from '../utils/growthMetrics';
import { SalesReportMetrics } from '../utils/salesReport';

export type BusinessInsightFocus = 'all' | 'restock' | 'conversion' | 'profit';

const FOCUS_OPTIONS: Array<{ id: BusinessInsightFocus; label: string; promptFocus: string }> = [
  {
    id: 'all',
    label: 'Analisis Menyeluruh',
    promptFocus: 'Kondisi bisnis menyeluruh, omzet, margin, produk, & strategi toko',
  },
  {
    id: 'profit',
    label: 'Profit, HPP & Iklan',
    promptFocus: 'Efisiensi ROAS/POAS, margin kotor (HPP), performa Landing Page, & profit bersih IDR',
  },
  {
    id: 'restock',
    label: 'Prioritas Restock & Size',
    promptFocus: 'Prioritas restock ukuran paling laris & penanganan slow-moving stock',
  },
  {
    id: 'conversion',
    label: 'Konversi & Promo',
    promptFocus: 'Cara menurunkan order expired/cancelled dan mengoptimalkan promo serta wilayah terkuat',
  },
];

const STATUS_META: Record<AiStrategyActionStatus, { label: string; badgeClass: string }> = {
  proposed: { label: 'Diusulkan', badgeClass: 'bg-surface-container text-on-surface-variant' },
  adopted: { label: 'Diterapkan', badgeClass: 'bg-volt-accent text-primary' },
  completed: { label: 'Selesai', badgeClass: 'bg-emerald-primary/15 text-emerald-primary' },
  dismissed: { label: 'Diabaikan', badgeClass: 'bg-crimson-danger/10 text-crimson-danger' },
};

interface AiBusinessInsightPanelProps {
  metrics: SalesReportMetrics;
  unitEconomics?: UnitEconomicsSummary;
  periodLabel: string;
}

export function AiBusinessInsightPanel({
  metrics,
  unitEconomics,
  periodLabel,
}: AiBusinessInsightPanelProps) {
  const [focus, setFocus] = useState<BusinessInsightFocus>('all');
  const [insight, setInsight] = useState<string | null>(null);
  const [structured, setStructured] = useState<StructuredAiSalesDiagnosis | null>(null);
  const [activeLogId, setActiveLogId] = useState<string | null>(null);
  const [strategyLogs, setStrategyLogs] = useState<AiStrategyLogEntry[]>([]);
  const [updatingLogId, setUpdatingLogId] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const loadStrategyLogs = useCallback(async () => {
    const logs = await fetchAiStrategyLogsAdmin();
    setStrategyLogs(logs);
  }, []);

  useEffect(() => {
    void loadStrategyLogs();
  }, [loadStrategyLogs]);

  useEffect(() => {
    if ((insight || structured) && resultRef.current) {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultRef.current.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'nearest',
      });
    }
  }, [insight, structured]);

  const handleGenerate = async () => {
    setError(null);
    setLoading(true);
    try {
      const selectedFocus = FOCUS_OPTIONS.find((f) => f.id === focus);
      const accessToken = await getSupabaseAccessToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }
      const res = await fetch('/api/ai-sales-insight', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          periodLabel,
          focusTopic: selectedFocus?.promptFocus,
          paidRevenue: metrics.paidRevenue,
          totalCogsIdr: unitEconomics?.totalCogsIdr ?? 0,
          totalAdSpendIdr: unitEconomics?.totalAdSpendIdr ?? 0,
          grossProfitIdr: unitEconomics?.grossProfitIdr ?? metrics.paidRevenue,
          netContributionProfitIdr: unitEconomics?.netContributionProfitIdr ?? metrics.paidRevenue,
          roas: unitEconomics?.roas ?? 0,
          poas: unitEconomics?.poas ?? 0,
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

      const data = (await res.json().catch(() => ({}))) as {
        insight?: string;
        structured?: StructuredAiSalesDiagnosis | null;
        strategyLogId?: string | null;
        error?: string;
      };
      if (!res.ok || !data.insight) {
        setError(
          data.error ||
            'Gagal menghasilkan AI Business Insight. Pastikan ADMIN_GEMINI_API_KEY aktif.'
        );
        return;
      }

      setInsight(data.insight);
      setStructured(data.structured || null);
      setActiveLogId(data.strategyLogId || null);
      setGeneratedAt(
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      );
      void loadStrategyLogs();
    } catch {
      setError('Koneksi ke layanan AI gagal. Pastikan server berjalan dan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateLogStatus = async (logId: string, nextStatus: AiStrategyActionStatus) => {
    setUpdatingLogId(logId);
    try {
      await updateAiStrategyStatusAdmin(logId, nextStatus);
      setStrategyLogs((prev) =>
        prev.map((item) => (item.id === logId ? { ...item, actionStatus: nextStatus } : item))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status strategi.');
    } finally {
      setUpdatingLogId(null);
    }
  };

  const handleCopy = () => {
    if (!insight) return;
    navigator.clipboard?.writeText(insight);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section
      aria-label="AI Business Insight 4 Pilar"
      className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary text-volt-accent flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-base font-bold text-on-surface">
                Deterministic-First AI Business Insight (4 Pilar)
              </h2>
              <span className="px-2 py-0.5 rounded bg-volt-accent text-primary font-mono text-[10px] font-bold uppercase">
                Zero-PII · Closed-Loop
              </span>
            </div>
            <p className="text-[11px] text-on-surface-variant">
              Angka 100% terverifikasi SQL &amp; laporan ({periodLabel}); Gemini menyusun diagnosis 4 pilar &amp; rencana aksi.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGenerate}
          className="h-9 px-4 rounded-xl bg-primary text-volt-accent hover:bg-primary-container font-display text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 print:hidden cursor-pointer shrink-0"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Menyusun 4 Pilar...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>{insight ? 'Perbarui Diagnosis 4 Pilar' : 'Generate AI Diagnosis 4 Pilar'}</span>
            </>
          )}
        </button>
      </div>

      {/* Focus Chips */}
      <div className="flex flex-wrap items-center gap-1.5 print:hidden">
        {FOCUS_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFocus(opt.id)}
            className={`h-8 px-3 rounded-lg font-display text-[11px] font-bold transition-colors cursor-pointer ${
              focus === opt.id
                ? 'bg-primary text-white'
                : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-crimson-danger/10 border border-crimson-danger/25 text-crimson-danger text-xs font-semibold flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {structured ? (
        <div ref={resultRef} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
              Hasil Diagnosis 4 Pilar {generatedAt ? `· ${generatedAt}` : ''}
            </span>
            <div className="flex items-center gap-2 print:hidden">
              {activeLogId && (
                <button
                  type="button"
                  disabled={updatingLogId === activeLogId}
                  onClick={() => handleUpdateLogStatus(activeLogId, 'adopted')}
                  className="h-7 px-2.5 rounded-md bg-emerald-primary text-white hover:opacity-90 font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Terapkan Strategi Ini</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCopy}
                className="h-7 px-2.5 rounded-md bg-surface-container hover:bg-surface-container-high font-mono text-[10px] font-bold inline-flex items-center gap-1 text-on-surface cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Disalin' : 'Salin Teks'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs leading-relaxed">
            <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-primary block mb-1.5">
                1. Descriptive · Fakta Kinerja
              </span>
              <p className="text-on-surface">{structured.descriptive}</p>
            </div>
            <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800 block mb-1.5">
                2. Diagnostic · Akar Masalah
              </span>
              <p className="text-on-surface">{structured.diagnostic}</p>
            </div>
            <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-primary block mb-1.5 inline-flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                <span>3. Predictive · 7–14 Hari</span>
              </span>
              <p className="text-on-surface">{structured.predictive}</p>
            </div>
          </div>

          {structured.prescriptive.length > 0 && (
            <div className="p-4 rounded-xl bg-primary text-on-primary flex flex-col gap-3">
              <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-volt-accent">
                <Target className="w-3.5 h-3.5" />
                <span>4. Prescriptive · Rekomendasi Action Cards</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {structured.prescriptive.map((card, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-white/10 border border-white/15 flex flex-col gap-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="font-display text-white">{card.title}</strong>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[9px] font-bold uppercase shrink-0 ${
                          card.priority === 'high'
                            ? 'bg-volt-accent text-primary'
                            : 'bg-white/20 text-white'
                        }`}
                      >
                        {card.priority}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-white/75">
                      Target: {card.target}
                    </span>
                    <p className="text-white/95 leading-relaxed">{card.actionStep}</p>
                    {card.expectedImpact && (
                      <span className="text-[11px] text-volt-accent font-medium mt-0.5">
                        Dampak: {card.expectedImpact}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : insight ? (
        <div
          ref={resultRef}
          className="p-4 sm:p-5 rounded-xl bg-primary text-on-primary text-xs sm:text-[13px] leading-relaxed flex flex-col gap-3 break-words"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/15">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-volt-accent">
              Ringkasan &amp; Rekomendasi Aksi AI
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="h-7 px-2.5 rounded-md bg-white/10 hover:bg-white/20 font-mono text-[10px] font-bold inline-flex items-center gap-1 text-white print:hidden cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Disalin' : 'Salin'}</span>
            </button>
          </div>
          <div className="space-y-3 whitespace-pre-line">{insight}</div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle/60 text-xs text-on-surface-variant">
          Pilih fokus analisis di atas lalu klik{' '}
          <strong className="text-on-surface">Generate AI Diagnosis 4 Pilar</strong> untuk
          menghasilkan evaluasi Descriptive, Diagnostic, Predictive, dan Prescriptive Action Cards
          berdasarkan data transaksi, HPP, iklan, dan performa Landing Page Anda.
        </div>
      )}

      {/* Closed-Loop AI Strategy Logs History */}
      {strategyLogs.length > 0 && (
        <div className="pt-3 border-t border-border-subtle/60 flex flex-col gap-2.5 print:hidden">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-text-muted">
            <History className="w-3.5 h-3.5" />
            <span>Riwayat Strategi AI (Closed-Loop Tracking · {strategyLogs.length} terbaru)</span>
          </div>
          <div className="flex flex-col gap-2">
            {strategyLogs.slice(0, 5).map((log) => {
              const badge = STATUS_META[log.actionStatus] || STATUS_META.proposed;
              const busy = updatingLogId === log.id;
              return (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-surface-container-low border border-border-subtle/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${badge.badgeClass}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-mono text-[10px] text-text-muted inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(log.createdAt).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="font-mono text-[10px] text-on-surface-variant">
                        Periode: {log.periodLabel}
                      </span>
                    </div>
                    <p className="text-on-surface mt-1 line-clamp-2">
                      {log.diagnosis.descriptive || log.diagnosis.summaryText || 'Diagnosis tersimpan'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {log.actionStatus !== 'adopted' && log.actionStatus !== 'completed' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleUpdateLogStatus(log.id, 'adopted')}
                        className="h-7 px-2.5 rounded-md bg-primary text-on-primary font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Terapkan</span>
                      </button>
                    )}
                    {log.actionStatus === 'adopted' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleUpdateLogStatus(log.id, 'completed')}
                        className="h-7 px-2.5 rounded-md bg-emerald-primary text-white font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3 h-3" />
                        <span>Selesai</span>
                      </button>
                    )}
                    {log.actionStatus === 'proposed' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleUpdateLogStatus(log.id, 'dismissed')}
                        className="h-7 px-2 rounded-md bg-surface-white border border-border-subtle text-on-surface-variant hover:text-crimson-danger font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>Abaikan</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
