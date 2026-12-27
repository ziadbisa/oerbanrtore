import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { formatIDR } from '../utils/formatters';

export function TermsPage() {
  const navigate = useNavigate();
  const { storeSettings } = useStore();
  const freeShipMin = storeSettings.orders.freeShippingMinSubtotal || 500000;
  const deadlineMinutes = storeSettings.orders.paymentDeadlineMinutes || 60;
  const contactEmail = storeSettings.storefront.contactEmail || 'support@oerbanstore.id';

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-12 bg-surface">
      <SeoHead
        title="Syarat & Ketentuan Belanja — OerbanStore"
        description="Syarat dan ketentuan resmi transaksi, pembayaran Midtrans, pengiriman nasional berbasis wilayah, pengembalian dana, serta penggunaan fitur AI di OerbanStore."
        canonicalPath="/syarat-ketentuan"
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
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted font-bold">
                SYARAT LAYANAN &amp; TRANSAKSI RESMI
              </span>
              <h1 className="font-display text-2xl font-bold text-on-surface">
                Syarat &amp; Ketentuan OerbanStore
              </h1>
            </div>
          </div>

          <p className="text-sm text-on-surface-variant leading-relaxed">
            Dengan mengakses situs web, mendaftar akun, atau menyelesaikan transaksi di OerbanStore,
            Anda menyatakan telah membaca, memahami, dan menyetujui seluruh Syarat &amp; Ketentuan
            berikut ini.
          </p>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-base font-bold text-on-surface">
              1. Katalog Produk, Harga &amp; Ketersediaan Stok
            </h2>
            <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1.5 leading-relaxed">
              <li>
                OerbanStore adalah <em>Multi-Category Lifestyle Store</em> yang menyediakan kategori
                Baju, Celana, Sepatu, Aksesori, Skincare, Parfum, dan Tools.
              </li>
              <li>
                Seluruh harga tercantum dalam mata uang Rupiah (IDR). Stok dikunci secara atomik
                saat pesanan dibuat dan dapat dikembalikan otomatis ke katalog apabila pembayaran
                tidak diselesaikan hingga batas waktu berakhir.
              </li>
              <li>
                Kode promo berlaku sesuai minimal belanja, masa aktif, dan tidak dapat diuangkan.
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-base font-bold text-on-surface">
              2. Pembayaran &amp; Batas Waktu Otomatis
            </h2>
            <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1.5 leading-relaxed">
              <li>
                Pembayaran resmi diproses melalui gerbang pembayaran Midtrans (QRIS, Virtual Account
                BCA/Mandiri, GoPay, ShopeePay) maupun verifikasi bukti transfer manual.
              </li>
              <li>
                Setiap pesanan memiliki batas waktu pembayaran standar selama{' '}
                <strong className="text-on-surface">{deadlineMinutes} menit</strong>. Pesanan yang
                belum dibayar melewati batas waktu akan berstatus kedaluwarsa secara otomatis.
              </li>
              <li>
                Pelanggan dapat membatalkan sendiri pesanan berstatus <em>Menunggu Pembayaran</em>{' '}
                (belum dibayar) melalui halaman Detail Pesanan.
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-base font-bold text-on-surface">
              3. Pengiriman Nasional &amp; Ongkos Kirim Berbasis Wilayah
            </h2>
            <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1.5 leading-relaxed">
              <li>
                Seluruh pesanan dikirim dari gudang Jakarta. Tarif pengiriman reguler dihitung
                berdasarkan zona wilayah Indonesia (Jabodetabek, Pulau Jawa, Sumatera &amp; Bali,
                Kalimantan/Sulawesi/Nusa Tenggara, serta Maluku &amp; Papua) dan estimasi berat
                paket.
              </li>
              <li>
                Layanan <strong>Instant Same-Day</strong> tersedia khusus untuk wilayah tujuan
                Jabodetabek.
              </li>
              <li>
                Program gratis/subsidi ongkir reguler berlaku mulai subtotal belanja{' '}
                <strong className="text-on-surface">{formatIDR(freeShipMin)}</strong> (gratis
                penuh untuk wilayah Jabodetabek &amp; Pulau Jawa, serta potongan subsidi ongkir
                untuk luar Pulau Jawa).
              </li>
              <li>
                Nomor resi (AWB) akan tersedia di halaman Detail Pesanan, halaman Lacak Pesanan,
                serta dikirimkan melalui notifikasi Email/WhatsApp saat kurir menjemput paket.
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-base font-bold text-on-surface">
              4. Kebijakan Retur, Tukar Ukuran &amp; Pengembalian Dana (Refund)
            </h2>
            <ul className="list-disc pl-5 text-sm text-on-surface-variant space-y-1.5 leading-relaxed">
              <li>
                <strong className="text-on-surface">Pakaian &amp; Sepatu:</strong> Berhak atas
                garansi tukar ukuran gratis 7 hari sesuai ketentuan pada{' '}
                <Link to="/kebijakan-retur" className="text-primary font-semibold underline">
                  halaman Kebijakan Retur
                </Link>
                .
              </li>
              <li>
                <strong className="text-on-surface">Skincare, Parfum &amp; Grooming Tools:</strong>{' '}
                Demi alasan higienitas dan keamanan, penukaran atau pengembalian dana hanya berlaku
                apabila produk diterima dalam kondisi rusak/pecah/salah kirim yang dibuktikan dengan
                video <em>unboxing</em> utuh tanpa jeda maksimal 2×24 jam sejak paket diterima, dan
                segel asli belum dibuka (kecuali kerusakan terlihat sebelum segel dibuka).
              </li>
              <li>
                <strong className="text-on-surface">Pengembalian Dana (Refund):</strong> Apabila
                terjadi kekurangan stok pada pembayaran terlambat atau klaim cacat disetujui, dana
                dikembalikan melalui mekanisme refund Midtrans atau transfer balik ke rekening
                pelanggan dalam 3–7 hari kerja.
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-base font-bold text-on-surface">
              5. Penggunaan Fitur AI &amp; Batasan Tanggung Jawab
            </h2>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Rekomendasi ukuran, visualisasi outfit, dan saran produk dari <strong>Orkestra AI</strong>,{' '}
              <strong>AI Look Stylist</strong>, dan <strong>AI Customer Service</strong> bersifat
              referensi estimasi. Pelanggan tetap dianjurkan memeriksa tabel ukuran 1:1 (cm) serta
              daftar kandungan produk skincare/parfum sebelum checkout. Dilarang menyalahgunakan
              layanan AI untuk konten ilegal, berbahaya, atau pelanggaran hak cipta.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-base font-bold text-on-surface">
              6. Hukum yang Berlaku &amp; Kontak Resmi
            </h2>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Syarat &amp; Ketentuan ini tunduk pada hukum yang berlaku di Negara Kesatuan Republik
              Indonesia. Pertanyaan atau klaim terkait transaksi dapat disampaikan ke{' '}
              <a href={`mailto:${contactEmail}`} className="font-semibold text-primary underline">
                {contactEmail}
              </a>
              .
            </p>
          </section>

          <div className="pt-4 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/kebijakan-privasi"
              className="text-xs font-display font-bold uppercase tracking-wider text-primary hover:underline"
            >
              Baca Kebijakan Privasi →
            </Link>
            <Link
              to="/store"
              className="h-10 px-5 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container inline-flex items-center"
            >
              Lanjut Belanja
            </Link>
          </div>
        </article>
      </div>
    </section>
  );
}
