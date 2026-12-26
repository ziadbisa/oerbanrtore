import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CONTENT_TOPIC_META, CONTENT_TYPE_META } from '../../data/editorialContent';
import { useEditorialFeed } from '../../hooks/useEditorialFeed';
import {
  formatEditionDateLabel,
  formatRelativeEditorialTime,
  triggerDailyContentAgentAdmin,
} from '../../services/contentApi';
import type { ContentTopic } from '../../types';

export function AdminContentAgentPage() {
  const { showToast } = useStore();
  const { items, editionDate, source, runs, agentAutoSyncedToday, isLoading, refresh } =
    useEditorialFeed({ includeRuns: true });

  const [focusTopic, setFocusTopic] = useState<'balanced' | ContentTopic>('balanced');
  const [isRunning, setIsRunning] = useState(false);
  const [lastResultMessage, setLastResultMessage] = useState<string | null>(null);

  const handleRunAgent = async () => {
    setIsRunning(true);
    setLastResultMessage(null);
    try {
      const res = await triggerDailyContentAgentAdmin({
        force: true,
        focusTopic: focusTopic === 'balanced' ? undefined : focusTopic,
      });

      if (!res.ok) {
        showToast(res.error || 'Gagal menjalankan agent konten.');
        setLastResultMessage(res.error || 'Gagal menjalankan agent konten.');
        return;
      }

      const msg = res.run?.summary || 'Daily Content Agent selesai menerbitkan edisi baru.';
      setLastResultMessage(msg);
      showToast(msg);
      await refresh();
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-secondary">
            OTOMASI EDITORIAL HARIAN
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface mt-0.5">
            Daily Content AI Agent
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
            Kelola jadwal update harian otomatis untuk News, Video, Penelitian, dan Edukasi (Lifestyle, Trends, Habit).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={refresh}
            disabled={isLoading}
            className="h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-1.5 text-on-surface hover:bg-surface-container"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
          <Link
            to="/konten"
            className="h-10 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center gap-1.5"
          >
            <span>Lihat Halaman Konten</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-surface-white border border-border-subtle/70 flex flex-col gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
            Edisi Aktif (WIB)
          </span>
          <span className="font-display text-lg font-bold text-on-surface">
            {formatEditionDateLabel(editionDate)}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-secondary font-semibold mt-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{agentAutoSyncedToday ? 'Edisi hari ini sudah aktif' : 'Menunggu sinkronisasi'}</span>
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-surface-white border border-border-subtle/70 flex flex-col gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
            Jadwal Otomatis
          </span>
          <span className="font-display text-lg font-bold text-on-surface inline-flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-primary" />
            <span>Tiap Hari · 07:00 WIB</span>
          </span>
          <span className="text-xs text-on-surface-variant mt-1">
            Vercel Cron + auto-sync on-demand (`/api/cron-daily-content`)
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-surface-white border border-border-subtle/70 flex flex-col gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
            Total Konten Terbit
          </span>
          <span className="font-display text-2xl font-bold text-on-surface tabular-nums">
            {items.length} Artikel &amp; Video
          </span>
          <span className="font-mono text-[11px] text-text-muted mt-1">
            Sumber feed: {source}
          </span>
        </div>
      </div>

      {/* Manual Trigger Panel */}
      <div className="p-5 sm:p-6 rounded-2xl bg-primary text-on-primary flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-volt-accent text-primary flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-surface-white">
              Jalankan Agent Penerbitan Edisi Baru
            </h2>
            <p className="text-xs sm:text-sm text-surface-container-highest/80 mt-0.5 max-w-xl">
              Agent akan membuat 4 konten baru sekaligus (1 News, 1 Penelitian, 1 Video Breakdown, 1 Edukasi) dan langsung menayangkannya di beranda &amp; halaman Konten.
            </p>
            {lastResultMessage && (
              <p className="mt-2 font-mono text-xs text-volt-accent">{lastResultMessage}</p>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <select
            aria-label="Fokus topik agent"
            value={focusTopic}
            onChange={(e) => setFocusTopic(e.target.value as 'balanced' | ContentTopic)}
            className="h-11 px-3.5 rounded-xl bg-surface-white/12 border border-white/20 text-xs font-display font-bold text-surface-white focus:outline-2 focus:outline-volt-accent"
          >
            <option value="balanced" className="text-on-surface">
              Fokus: Seimbang (Semua)
            </option>
            <option value="lifestyle" className="text-on-surface">
              Fokus: Lifestyle
            </option>
            <option value="trends" className="text-on-surface">
              Fokus: Trends
            </option>
            <option value="habit" className="text-on-surface">
              Fokus: Habit
            </option>
          </select>

          <button
            type="button"
            onClick={handleRunAgent}
            disabled={isRunning}
            className="h-11 px-5 rounded-xl bg-volt-accent text-primary font-display text-xs font-bold inline-flex items-center justify-center gap-2 hover:brightness-95 active:scale-95 transition-all disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className={`w-4 h-4 ${isRunning ? 'animate-spin' : ''}`} />
            <span>{isRunning ? 'Agent Sedang Menyusun...' : 'Generate Edisi Sekarang'}</span>
          </button>
        </div>
      </div>

      {/* Recent Runs & Published List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 bg-surface-white rounded-2xl border border-border-subtle/70 p-5 flex flex-col gap-3">
          <h2 className="font-display text-base font-bold text-on-surface">
            Riwayat Eksekusi Agent
          </h2>
          {runs.length === 0 ? (
            <p className="text-xs text-on-surface-variant py-6 text-center bg-surface-container-low rounded-xl">
              Belum ada log eksekusi terbaru di sesi ini. Klik &quot;Generate Edisi Sekarang&quot; atau tunggu jadwal cron harian 07:00 WIB.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-border-subtle/60">
              {runs.map((run) => (
                <div key={run.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-on-surface">
                      {run.editionDate} · {run.triggerSource}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                        run.status === 'success'
                          ? 'bg-secondary-container text-on-secondary-container'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {run.status}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant">{run.summary}</p>
                  <span className="font-mono text-[10px] text-text-muted">
                    Model: {run.modelUsed} · {formatRelativeEditorialTime(run.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 bg-surface-white rounded-2xl border border-border-subtle/70 p-5 flex flex-col gap-3">
          <h2 className="font-display text-base font-bold text-on-surface">
            Konten Terbit Terbaru ({items.length})
          </h2>
          <div className="flex flex-col divide-y divide-border-subtle/60 max-h-[460px] overflow-y-auto pr-1">
            {items.map((item) => (
              <div
                key={item.id}
                className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex flex-col gap-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-1.5 py-0.5 rounded font-display text-[9px] font-bold uppercase ${CONTENT_TYPE_META[item.contentType].badgeClass}`}
                    >
                      {CONTENT_TYPE_META[item.contentType].shortLabel}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-text-muted">
                      {CONTENT_TOPIC_META[item.topic].label}
                    </span>
                    <span className="font-mono text-[10px] text-text-muted">
                      · Edisi {item.editionDate}
                    </span>
                  </div>
                  <Link
                    to={`/konten/${item.slug}`}
                    className="font-display text-sm font-bold text-on-surface hover:underline line-clamp-1"
                  >
                    {item.title}
                  </Link>
                </div>

                <Link
                  to={`/konten/${item.slug}`}
                  className="h-8 px-2.5 rounded-lg bg-surface-container hover:bg-surface-container-high font-mono text-[10px] font-bold text-on-surface inline-flex items-center shrink-0"
                >
                  Buka
                </Link>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
