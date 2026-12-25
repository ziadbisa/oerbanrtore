import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';

export function ReturnPolicyPage() {
  const navigate = useNavigate();

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-12 bg-surface">
      <SeoHead
        title="Garansi Tukar Size Gratis 7 Hari | OerbanStore"
        description="Salah ukuran? Tukar size 100% gratis ongkir PP selama 7 hari di OerbanStore. Belanja streetwear heavyweight tanpa ragu, proses cepat via WhatsApp."
        canonicalPath="/kebijakan-retur"
      />
      <div className="max-w-3xl mx-auto flex flex-col gap-5">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Kembali"
          className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors self-start"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="bg-surface-white rounded-2xl p-6 sm:p-8 shadow-sm border border-border-subtle/60 flex flex-col gap-5">
          <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
            <div className="w-11 h-11 rounded-xl bg-secondary/15 text-secondary flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-secondary font-bold">
                100% RISK-FREE FIT
              </span>
              <h1 className="font-display text-2xl font-bold text-on-surface">
                Garansi Tukar Ukuran Gratis 7 Hari
              </h1>
            </div>
          </div>

          <p className="text-sm text-on-surface-variant leading-relaxed">
            Jika ukuran yang Anda pilih terasa kurang pas saat dicoba di rumah, Anda berhak menukar ke ukuran lain tanpa biaya ongkir tambahan.
          </p>

          <ul className="flex flex-col gap-3 text-sm text-on-surface">
            {[
              'Berlaku hingga 7 hari kalender sejak paket diterima menurut status resi kurir.',
              'Hangtag resmi masih terpasang dan pakaian belum dicuci atau dipakai beraktivitas luar ruang.',
              'Biaya penjemputan dan pengiriman ulang size pengganti 100% ditanggung OerbanStore.',
              'Sertakan nomor order / invoice saat menghubungi WhatsApp CS untuk proses penjemputan instan.',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
                <span className="text-on-surface-variant">{item}</span>
              </li>
            ))}
          </ul>

          <Link
            to="/koleksi"
            className="self-start h-11 px-6 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container inline-flex items-center"
          >
            Jelajahi Koleksi
          </Link>
        </div>
      </div>
    </section>
  );
}
