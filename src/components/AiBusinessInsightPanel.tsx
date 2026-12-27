import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, Loader2, Sparkles } from 'lucide-react';
import { getSupabaseAccessToken } from '../lib/supabase';
import { SalesReportMetrics } from '../utils/salesReport';

export type BusinessInsightFocus = 'all' | 'restock' | 'conversion';

const FOCUS_OPTIONS: Array<{ id: BusinessInsightFocus; label: string; promptFocus: string }> = [
  { id: 'all', label: 'Analisis Menyeluruh', promptFocus: 'Kondisi bisnis menyeluruh, omzet, produk, & strategi toko' },
  { id: 'restock', label: 'Prioritas Restock & Size', promptFocus: 'Prioritas restock ukuran paling laris & penanganan slow-moving stock' },
  { id: 'conversion', label: 'Konversi & Promo', promptFocus: 'Cara menurunkan order expired/cancelled dan mengoptimalkan promo serta wilayah terkuat' },
];

interface AiBusinessInsightPanelProps {
  metrics: SalesReportMetrics;
  periodLabel: string;
}

export function AiBusinessInsightPanel({ metrics, periodLabel }: AiBusinessInsightPanelProps) {
  const [focus, setFocus] = useState<BusinessInsightFocus>('all');
  const [insight, setInsight] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (insight && resultRef.current) {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultRef.current.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'nearest',
      });
    }
  }, [insight]);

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
        setError(data.error || 'Gagal menghasilkan AI Business Insight. Pastikan ADMIN_GEMINI_API_KEY aktif.');
        return;
      }

      setInsight(data.insight);
      setGeneratedAt(
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      );
    } catch {
      setError('Koneksi ke layanan AI gagal. Pastikan server berjalan dan coba lagi.');
    } finally {
      setLoading(false);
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
      aria-label="AI Business Insight"
      className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary text-volt-accent flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-on-surface">
              AI Business Insight
            </h2>
            <p className="text-[11px] text-on-surface-variant">
              Rekomendasi strategis berbasis data nyata toko ({periodLabel}).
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
              <span>Menganalisis Data...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>{insight ? 'Perbarui Insight AI' : 'Generate AI Business Insight'}</span>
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
            className={`h-8 px-3 rounded-lg font-display text-[11px] font-bold transition-colors ${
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

      {insight ? (
        <div
          ref={resultRef}
          className="p-4 sm:p-5 rounded-xl bg-primary text-on-primary text-xs sm:text-[13px] leading-relaxed flex flex-col gap-3 break-words"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/15">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-volt-accent">
              Ringkasan &amp; Rekomendasi Aksi AI
            </span>
            <div className="flex items-center gap-2">
              {generatedAt && (
                <span className="font-mono text-[10px] text-white/70">Diperbarui {generatedAt}</span>
              )}
              <button
                type="button"
                onClick={handleCopy}
                className="h-7 px-2.5 rounded-md bg-white/10 hover:bg-white/20 font-mono text-[10px] font-bold inline-flex items-center gap-1 text-white print:hidden cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Disalin' : 'Salin'}</span>
              </button>
            </div>
          </div>
          <div className="space-y-3 whitespace-pre-line">{insight}</div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle/60 text-xs text-on-surface-variant">
          Pilih fokus analisis di atas lalu klik <strong className="text-on-surface">Generate AI Business Insight</strong> untuk mendapatkan ringkasan kesehatan bisnis dan rekomendasi aksi spesifik dari data transaksi saat ini.
        </div>
      )}
    </section>
  );
}
