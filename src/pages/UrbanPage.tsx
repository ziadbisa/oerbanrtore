import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ShoppingBag } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';

export function UrbanPage() {
  const navigate = useNavigate();

  return (
    <section className="w-full flex-1 px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead
        title="Urban — Lifestyle & Habit | OerbanStore"
        description="Ruang Urban OerbanStore untuk konten serta fitur lifestyle & habit yang sedang disiapkan."
        canonicalPath="/urban"
        noindex
      />

      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* Minimal Top Header */}
        <div className="bg-surface-white rounded-2xl p-5 sm:p-7 border border-border-subtle/70 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Kembali ke Beranda"
              title="Beranda"
              className="w-10 h-10 rounded-xl bg-surface-container hover:bg-surface-container-high border border-border-subtle/70 flex items-center justify-center text-on-surface transition-colors shrink-0 active:scale-95"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="flex flex-col gap-1">
              <span className="self-start px-2.5 py-0.5 rounded-full bg-primary text-volt-accent font-mono text-[10px] font-bold uppercase tracking-wider">
                URBAN · LIFESTYLE &amp; HABIT
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                Urban
              </h1>
            </div>
          </div>

          <Link
            to="/store"
            className="h-10 px-4 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 self-start sm:self-auto"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Buka Store</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Clean Empty Canvas Ready for Future Content */}
        <div className="min-h-[42vh] rounded-2xl bg-surface-white border border-dashed border-border-strong/70 flex items-center justify-center p-8 text-center">
          <div className="max-w-sm flex flex-col items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-text-muted">
              Ruang Urban Siap Diisi
            </span>
            <p className="text-sm text-on-surface-variant">
              Halaman ini sedang disiapkan untuk konten dan fitur lifestyle, habit, kesehatan &amp; kebugaran.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
