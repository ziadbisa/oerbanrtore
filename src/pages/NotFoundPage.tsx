import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';

export function NotFoundPage() {
  return (
    <section className="min-h-[68vh] w-full max-w-xl mx-auto px-4 py-16 flex flex-col items-center justify-center text-center gap-4">
      <SeoHead
        title="404 Halaman Tidak Ditemukan — OerbanStore"
        description="Halaman yang Anda cari tidak ditemukan atau sudah dipindahkan."
        noindex
      />
      <div className="w-14 h-14 rounded-2xl bg-surface-container flex items-center justify-center text-on-surface">
        <Compass className="w-7 h-7" aria-hidden="true" />
      </div>
      <span className="font-mono text-xs font-bold uppercase tracking-widest text-text-muted">
        HTTP 404
      </span>
      <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
        Halaman Tidak Ditemukan
      </h1>
      <p className="text-sm text-on-surface-variant max-w-md leading-relaxed">
        Tautan yang Anda buka tidak tersedia atau sudah berubah. Jelajahi koleksi streetwear terbaru kami dengan panduan ukuran presisi.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          to="/"
          className="h-11 px-5 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:bg-primary-container transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Kembali ke Beranda
        </Link>
        <Link
          to="/koleksi"
          className="h-11 px-5 rounded-xl bg-surface-white border border-border-strong text-on-surface font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center hover:bg-surface-container-low transition-colors"
        >
          Lihat Semua Koleksi
        </Link>
      </div>
    </section>
  );
}
