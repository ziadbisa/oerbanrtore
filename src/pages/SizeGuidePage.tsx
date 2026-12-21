import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Ruler } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { SizeSpotlight } from '../components/SizeSpotlight';
import { useStore } from '../context/StoreContext';
import { SIZE_SPOTLIGHT_CHART } from '../data/catalog';
import { GarmentSize } from '../types';

export function SizeGuidePage() {
  const navigate = useNavigate();
  const { products, selectedSize, setSelectedSize } = useStore();

  return (
    <div className="w-full bg-surface">
      <SeoHead
        title="Panduan Ukuran & Kalkulator Fit BB/TB — OerbanStore"
        description="Cek tabel ukuran flatlay sentimeter (Lebar Dada, Panjang, Bahu, Lengan) dan hitung rekomendasi size streetwear otomatis dari tinggi & berat badan."
        canonicalPath="/panduan-ukuran"
      />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Kembali"
          className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-secondary font-bold">
            SIZE PRECISION 1:1
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface">
            Panduan Ukuran &amp; Kalkulator Fit
          </h1>
        </div>
      </div>

      <SizeSpotlight
        selectedSize={selectedSize}
        onSelectSize={setSelectedSize}
        onInspectGarmentWithSize={(size) => {
          setSelectedSize(size);
          const first = products[0];
          if (first) navigate(`/produk/${first.slug}?size=${size}`);
        }}
      />

      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pb-12">
        <div className="bg-surface-white rounded-2xl p-5 sm:p-7 border border-border-subtle/60 shadow-sm flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Ruler className="w-5 h-5 text-primary" />
            <h2 className="font-display text-lg font-bold text-on-surface">
              Tabel Referensi Ukuran Standar (cm)
            </h2>
          </div>
          <p className="text-sm text-on-surface-variant">
            Seluruh pengukuran diukur flatlay dalam sentimeter (toleransi jahit ±1 cm).
          </p>
          <div className="overflow-x-auto border border-border-subtle rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-container font-mono uppercase text-text-muted">
                <tr>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">Lebar Dada</th>
                  <th className="py-3 px-4">Panjang</th>
                  <th className="py-3 px-4">Bahu</th>
                  <th className="py-3 px-4">Lengan</th>
                  <th className="py-3 px-4">Siluet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle font-mono tabular-nums">
                {(['S', 'M', 'L', 'XL'] as GarmentSize[]).map((sz) => {
                  const row = SIZE_SPOTLIGHT_CHART[sz];
                  return (
                    <tr key={sz}>
                      <td className="py-3 px-4 font-bold text-primary">{sz}</td>
                      <td className="py-3 px-4">{row.chest} cm</td>
                      <td className="py-3 px-4">{row.length} cm</td>
                      <td className="py-3 px-4">{row.shoulder} cm</td>
                      <td className="py-3 px-4">{row.sleeve} cm</td>
                      <td className="py-3 px-4 font-sans text-on-surface-variant">{row.fitLabel}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
