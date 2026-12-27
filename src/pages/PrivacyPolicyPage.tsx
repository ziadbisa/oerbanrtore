import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { normalizeIndonesianWhatsApp } from '../utils/aiChatUtils';

export function PrivacyPolicyPage() {
  const navigate = useNavigate();
  const { storeSettings } = useStore();
  const contactEmail = storeSettings.storefront.contactEmail || 'support@oerbanstore.id';
  const waNumber =
    normalizeIndonesianWhatsApp(storeSettings.storefront.whatsappCs) || '6281234567890';

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-12 bg-surface">
      <SeoHead
        title="Kebijakan Privasi & Perlindungan Data — OerbanStore"
        description="Kebijakan Privasi resmi OerbanStore mengenai pengelolaan data pribadi pelanggan, pembayaran Midtrans, serta pemrosesan foto pada fitur Orkestra AI dan AI Look Stylist sesuai UU PDP Indonesia."
        canonicalPath="/kebijakan-privasi"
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

        <article className="bg-surface-white rounded-2xl p-6 sm:p-8 shadow-sm border border-border-subtle/60 flex flex-col gap-6">
          <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
            <div className="w-11 h-11 rounded-xl bg-primary text-volt-accent flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted font-bold">
                DIPERBARUI · 2026 · UU NO. 27 TAHUN 2022 (UU PDP)
              </span>
              <h1 className="font-display text-2xl font-bold text-on-surface">
                Kebijakan Privasi OerbanStore
              </h1>
            </div>
          </div>

          <p className="text-sm text-on-surface-variant leading-relaxed">
            OerbanStore berkomitmen melindungi privasi dan keamanan data pribadi seluruh pengunjung
            serta pelanggan kami sesuai dengan Undang-Undang Nomor 27 Tahun 2022 tentang
            Perlindungan Data Pribadi (UU PDP) Republik Indonesia.
          </p>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-base font-bold text-on-surface">
              1. Data Pribadi yang Kami Kumpulkan
            </h2>
            <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1.5 leading-relaxed">
              <li>
                <strong className="text-on-surface">Data Akun &amp; Identitas:</strong> Nama
                lengkap, alamat email, dan nomor WhatsApp aktif yang Anda berikan saat pendaftaran
                atau checkout.
              </li>
              <li>
                <strong className="text-on-surface">Data Pengiriman:</strong> Alamat lengkap,
                provinsi, kota/kabupaten, kecamatan, kode pos, serta catatan kurir untuk keperluan
                kalkulasi ongkir dan pengiriman paket.
              </li>
              <li>
                <strong className="text-on-surface">Data Transaksi &amp; Pembayaran:</strong>{' '}
                Riwayat pesanan, metode pembayaran, status transaksi dari gerbang pembayaran resmi
                Midtrans, atau foto bukti transfer manual. OerbanStore{' '}
                <strong className="text-on-surface">
                  tidak pernah menyimpan nomor kartu kredit/debit, CVV, ataupun PIN perbankan
                </strong>{' '}
                Anda.
              </li>
              <li>
                <strong className="text-on-surface">Data Teknis &amp; Diagnostik:</strong> Log
                kesalahan sistem (<em>error telemetry</em>) yang telah disamarkan dari informasi
                pribadi untuk menjaga stabilitas situs.
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-base font-bold text-on-surface">
              2. Pemrosesan Foto &amp; Data pada Fitur AI (Orkestra AI, AI Look Stylist &amp; AI CS)
            </h2>
            <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1.5 leading-relaxed">
              <li>
                Seluruh fitur AI OerbanStore hanya dapat diakses oleh{' '}
                <strong className="text-on-surface">member yang telah login</strong>.
              </li>
              <li>
                Foto diri, tinggi badan (TB), berat badan (BB), dan preferensi gaya yang Anda
                masukkan pada <strong>Orkestra AI</strong> atau <strong>AI Look Stylist</strong>{' '}
                dikirim secara terenkripsi ke layanan Google Gemini API semata-mata untuk
                menghasilkan rekomendasi gaya dan visualisasi penampilan pada sesi tersebut.
              </li>
              <li>
                Profil foto Orkestra AI disimpan di penyimpanan lokal perangkat Anda
                (<code>localStorage</code>) agar tidak perlu mengunggah ulang, dan Anda dapat
                menghapusnya kapan saja melalui browser atau fitur reset profil. OerbanStore tidak
                menjual atau memublikasikan foto pribadi Anda kepada pihak ketiga mana pun.
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-base font-bold text-on-surface">
              3. Penggunaan Data &amp; Pihak Ketiga Terpercaya
            </h2>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Data Anda hanya digunakan untuk memproses pesanan, verifikasi pembayaran, mengirim
              notifikasi status pembayaran &amp; nomor resi pengiriman (melalui Email/WhatsApp),
              serta pencegahan penyalahgunaan. Kami hanya meneruskan data minimum yang diperlukan
              kepada mitra infrastruktur resmi:
            </p>
            <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1 leading-relaxed">
              <li>
                <strong>Midtrans (PT Midtrans):</strong> Pemrosesan pembayaran QRIS, Virtual
                Account, dan E-Wallet berstandar PCI-DSS.
              </li>
              <li>
                <strong>Ekspedisi &amp; Agregasi Kurir:</strong> JNE, J&amp;T, SiCepat, AnterAja,
                GoSend/GrabExpress, atau Biteship untuk pengiriman paket.
              </li>
              <li>
                <strong>Supabase &amp; Vercel:</strong> Infrastruktur basis data terenkripsi dengan
                Row-Level Security (RLS) dan penyimpanan privat bukti bayar.
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-base font-bold text-on-surface">
              4. Hak Pelanggan &amp; Penghapusan Data
            </h2>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Anda berhak mengakses, memperbarui, menarik persetujuan, atau meminta penghapusan data
              pribadi akun Anda (dengan tetap menghormati kewajiban penyimpanan arsip faktur
              transaksi sesuai ketentuan perpajakan Indonesia). Hubungi tim kami melalui email{' '}
              <a href={`mailto:${contactEmail}`} className="font-semibold text-primary underline">
                {contactEmail}
              </a>{' '}
              atau{' '}
              <a
                href={`https://wa.me/${waNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-primary underline"
              >
                WhatsApp CS Resmi
              </a>
              .
            </p>
          </section>

          <div className="pt-4 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs text-secondary font-semibold">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Koneksi dilindungi TLS/HTTPS &amp; kontrol akses berlapis</span>
            </div>
            <Link
              to="/syarat-ketentuan"
              className="text-xs font-display font-bold uppercase tracking-wider text-primary hover:underline"
            >
              Baca Syarat &amp; Ketentuan →
            </Link>
          </div>
        </article>
      </div>
    </section>
  );
}
