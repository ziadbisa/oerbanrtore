import type { ContentTopic, ContentType, EditorialContent } from '../types';

export const CONTENT_TYPE_META: Record<
  ContentType,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
  }
> = {
  news: {
    label: 'News Terkini',
    shortLabel: 'News',
    description: 'Berita terbaru dunia gaya hidup urban, kultur kreatif, dan pergerakan tren harian.',
    badgeClass: 'bg-primary text-volt-accent',
  },
  video: {
    label: 'Video Kurasi',
    shortLabel: 'Video',
    description: 'Ulasan visual singkat, dokumenter mikro, dan panduan praktis gaya hidup modern.',
    badgeClass: 'bg-crimson-danger text-surface-white',
  },
  research: {
    label: 'Penelitian & Riset',
    shortLabel: 'Penelitian',
    description: 'Ringkasan studi ilmiah tentang kebiasaan, psikologi produktivitas, dan kesehatan kulit.',
    badgeClass: 'bg-secondary text-surface-white',
  },
  education: {
    label: 'Edukasi Informatif',
    shortLabel: 'Edukasi',
    description: 'Panduan terstruktur untuk membangun rutinitas cerdas, lemari kapsul, dan perawatan diri.',
    badgeClass: 'bg-volt-accent text-primary',
  },
};

export const CONTENT_TOPIC_META: Record<
  ContentTopic,
  {
    label: string;
    tagline: string;
  }
> = {
  lifestyle: {
    label: 'Lifestyle',
    tagline: 'Keseimbangan hidup urban, ruang kerja, perawatan diri, dan desain keseharian.',
  },
  trends: {
    label: 'Trends',
    tagline: 'Pergeseran kultur streetwear, material berkelanjutan, dan estetika visual terkini.',
  },
  habit: {
    label: 'Habit',
    tagline: 'Kebiasaan mikro berbasis riset untuk fokus, tidur berkualitas, dan konsistensi harian.',
  },
};

export function getWibDateString(offsetDays = 0): string {
  const now = new Date(Date.now() + offsetDays * 86_400_000);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

function isoHoursAgo(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
}

export function buildSeedEditorialContents(): EditorialContent[] {
  const today = getWibDateString(0);
  const yesterday = getWibDateString(-1);
  const twoDaysAgo = getWibDateString(-2);

  return [
    {
      id: 'seed-news-quiet-utility-2026',
      slug: 'quiet-utility-tren-gaya-urban-minimalis-fungsional',
      title: 'Quiet Utility 2026: Mengapa Generasi Urban Beralih ke Pakaian Minimalis Serbaguna',
      excerpt:
        'Tren gaya hidup kota besar bergeser dari fast-fashion penuh logo menuju siluet boxy fungsional, bahan katun berat tahan lama, dan palet monokrom netral.',
      body: `Dalam dua kuartal terakhir, lanskap gaya hidup urban di Asia Tenggara menunjukkan perubahan perilaku konsumen yang jelas: alih-alih mengejar puluhan potong pakaian musiman, profesional muda dan pekerja kreatif kini memilih konsep "Quiet Utility" — pakaian berpotongan presisi tanpa logo mencolok yang tahan dipakai bertahun-tahun.

Pergeseran ini bukan semata soal estetika, melainkan respons terhadap ritme kerja hibrida. Satu jaket utilitas water-repellent atau kaos heavyweight 24s dengan struktur bahu rapi kini harus mampu bertransisi mulus dari ruang rapat santai, kedai kopi, hingga perjalanan sore tanpa terlihat kusut.

Pengamatan pasar menunjukkan tiga pendorong utama tren ini: efisiensi pengambilan keputusan di pagi hari (decision fatigue reduction), kesadaran atas biaya per pemakaian (cost-per-wear), serta meningkatnya literasi konsumen terhadap gramasi kain (GSM) dan daya tahan jahitan.

Bagi pembaca yang ingin menerapkan prinsip ini, mulailah dari audit lemari 15 menit: sisakan 5 warna dasar yang saling menyatu (charcoal, stone grey, olive, chalk white, dan obsidian) agar setiap atasan selalu cocok dengan bawahan mana pun.`,
      keyTakeaways: [
        'Konsep Quiet Utility memprioritaskan potongan presisi, bahan tebal tahan lama, dan nol logo berlebihan.',
        'Palet 5 warna netral memangkas waktu memilih outfit pagi hingga 60% dan menekan decision fatigue.',
        'Metrik cost-per-wear kini lebih dipertimbangkan dibanding harga beli awal oleh konsumen urban.',
      ],
      contentType: 'news',
      topic: 'trends',
      thumbnailUrl: '/editorial/editorial_trends_news.webp',
      thumbnailAlt: 'Editorial streetwear urban minimalis dengan jaket monokrom di depan arsitektur beton',
      sourceName: 'Oerban Trend Pulse · AI Daily Agent',
      authorName: 'Oerban Editorial Agent',
      readTimeMinutes: 4,
      isTrending: true,
      isBreakingNews: true,
      viewCount: 3420,
      publishedAt: isoHoursAgo(2),
      editionDate: today,
      tags: ['Quiet Utility', 'Urban Trends', 'Capsule Wardrobe', 'Minimalis'],
      generatedByAgent: true,
      agentModel: 'gemini-3.5-flash-lite',
      relatedProductSlugs: [
        'heavyweight-boxy-tee-charcoal',
        'cropped-utility-jacket-stone-grey',
        'relaxed-cargo-pants-olive-drab',
      ],
    },
    {
      id: 'seed-research-habit-90min-deepwork',
      slug: 'riset-ritme-ultradian-90-menit-fokus-tanpa-burnout',
      title: 'Studi Ritme Ultradian: Cara Kerja Fokus 90 Menit Meningkatkan Retensi & Menurunkan Stres',
      excerpt:
        'Penelitian kronobiologi membuktikan otak manusia memiliki siklus fokus alami 90 menit. Jeda strategis 15 menit tanpa layar justru menggandakan produktivitas harian.',
      body: `Banyak pekerja kreatif terjebak dalam mitos bahwa duduk 4 jam nonstop di depan layar adalah tanda disiplin tinggi. Padahal, penelitian kronobiologi mengenai ritme ultradian (ultradian rhythms) menunjukkan bahwa kapasitas kewaspadaan korteks prefrontal memuncak selama 80–90 menit, lalu turun drastis selama 20 menit berikutnya.

Ketika kita memaksakan diri tetap bekerja melewati fase penurunan tersebut — biasanya dibantu kafein berlebih — tubuh merespons dengan lonjakan kortisol dan kelelahan kognitif pada sore hari. Akibatnya, kualitas keputusan menurun dan muncul dorongan scrolling impulsif.

Protokol kebiasaan berbasis riset yang terbukti efektif terdiri dari tiga blok sederhana:
1. Blok Fokus 90 Menit (Deep Block): matikan notifikasi, letakkan ponsel di luar jangkauan pandangan, dan kerjakan satu tugas prioritas utama.
2. Jeda Restoratif 15–20 Menit: jauhkan mata dari layar, jalan kaki singkat di area bercahaya alami, minum air putih, atau lakukan peregangan bahu.
3. Penanda Fisik Transisi: gunakan ritual kecil yang konsisten seperti menyeduh kopi atau merapikan meja untuk memberi sinyal pada otak bahwa sesi fokus dimulai atau selesai.

Dalam uji kebiasaan 21 hari pada kelompok profesional usia 22–35 tahun, peserta yang menerapkan maksimal tiga blok ultradian per hari melaporkan penurunan rasa lelah mental sebesar 38% dengan output kerja selesai lebih cepat dibanding pola multitasking.`,
      keyTakeaways: [
        'Kapasitas fokus optimal otak bekerja dalam siklus biologis 80–90 menit (ritme ultradian).',
        'Jeda 15–20 menit tanpa layar di antara blok fokus mencegah lonjakan hormon stres kortisol.',
        'Tiga blok fokus terstruktur per hari mengungguli 8 jam kerja penuh distraksi.',
      ],
      contentType: 'research',
      topic: 'habit',
      thumbnailUrl: '/editorial/editorial_habit_research.webp',
      thumbnailAlt: 'Meja kerja minimalis kayu dengan buku catatan riset, kopi seduh manual, dan cahaya pagi',
      sourceName: 'Journal of Behavioral Productivity · Ringkasan Riset',
      authorName: 'Oerban Research Agent',
      readTimeMinutes: 5,
      isTrending: true,
      isBreakingNews: false,
      viewCount: 2890,
      publishedAt: isoHoursAgo(4),
      editionDate: today,
      tags: ['Ritme Ultradian', 'Deep Work', 'Psikologi Habit', 'Produktivitas'],
      generatedByAgent: true,
      agentModel: 'gemini-3.5-flash-lite',
      relatedProductSlugs: ['boxy-ripstop-workshirt-obsidian', 'urban-6-panel-washed-cap-obsidian'],
    },
    {
      id: 'seed-video-capsule-wardrobe-studio',
      slug: 'video-bedah-lemari-kapsul-7-item-untuk-30-hari-gaya',
      title: 'Video Breakdown: Membangun Lemari Kapsul 7 Item untuk 30 Hari Aktivitas Tanpa Bingung',
      excerpt:
        'Panduan visual step-by-step memilih siluet, tekstur kain, dan layering fleksibel agar 7 item esensial bisa menghasilkan lebih dari 20 kombinasi outfit rapi.',
      body: `Dalam episode kurasi visual hari ini, kita membedah cara menyusun lemari kapsul 7 item yang benar-benar realistis untuk iklim tropis Indonesia.

Struktur 7 item inti tersebut meliputi:
- 2 atasan dasar berstruktur (1 kaos boxy charcoal, 1 kemeja poplin putih bersih).
- 1 outer transisi ringan (utility jacket atau workshirt ripstop untuk ruang ber-AC dan berkendara).
- 2 bawahan serbaguna (1 celana pleated rapi untuk agenda formal-kasual, 1 celana kargo relaxed untuk mobilitas tinggi).
- 1 pasang sepatu minimalis low-profile berwarna netral.
- 1 tas fungsional anti-ribet plus aksesori penegas karakter.

Kunci agar lemari kapsul tidak membosankan ada pada permainan tekstur dan proporsi: padukan bahan kaku (twill/ripstop) dengan bahan lembut (combed cotton 24s), serta jaga keseimbangan antara potongan atas boxy dan celana wide-straight.

Tonton ringkasan poin visual di atas dan simpan daftar periksa 7 item untuk audit akhir pekan Anda.`,
      keyTakeaways: [
        'Tujuh item dengan palet serasi menghasilkan minimal 20 kombinasi outfit tanpa tabrak warna.',
        'Kontras tekstur (katun tebal, twill, ripstop) membuat tampilan monokrom tetap berdimensi.',
        'Menjaga rasio siluet boxy di atas dan relaxed di bawah memberi proporsi tubuh lebih seimbang.',
      ],
      contentType: 'video',
      topic: 'lifestyle',
      thumbnailUrl: '/editorial/editorial_lifestyle_video.webp',
      thumbnailAlt: 'Studio kreatif minimalis dengan rak pakaian kapsul warna bumi dan pencahayaan editorial',
      videoDuration: '06:42',
      sourceName: 'Oerban Studio Visual · Video Kurasi',
      authorName: 'Oerban Visual Agent',
      readTimeMinutes: 3,
      isTrending: true,
      isBreakingNews: false,
      viewCount: 2540,
      publishedAt: isoHoursAgo(5),
      editionDate: today,
      tags: ['Video Panduan', 'Capsule Wardrobe', 'Lifestyle Minimalis', 'Styling'],
      generatedByAgent: true,
      agentModel: 'gemini-3.5-flash-lite',
      relatedProductSlugs: [
        'heavyweight-boxy-tee-charcoal',
        'oversized-poplin-crisp-shirt-chalk-white',
        'high-waist-wide-pleated-trousers-espresso',
      ],
    },
    {
      id: 'seed-education-skin-barrier-minimalist',
      slug: 'edukasi-skin-barrier-rutinitas-3-langkah-iklim-tropis',
      title: 'Edukasi Perawatan Diri: Protokol Skin Barrier 3 Langkah yang Terbukti Efektif di Iklim Tropis',
      excerpt:
        'Terlalu banyak layering produk justru sering memicu iritasi. Pelajari sains sederhana di balik pembersih lembut, serum perbaikan barrier, dan proteksi UV harian.',
      body: `Kesalahan paling umum dalam rutinitas perawatan kulit modern adalah "over-exfoliation" — menumpuk 7 hingga 9 produk aktif sekaligus karena mengikuti tren viral singkat. Pada iklim lembap dengan paparan sinar UV tinggi seperti Indonesia, pelindung alami kulit (skin barrier) justru membutuhkan pendekatan yang ringkas dan konsisten.

Protokol 3 langkah inti yang direkomendasikan dermatolog untuk keseharian:
1. Pembersihan Seimbang (Gentle Cleanser): hilangkan sebum, debu polusi, dan sisa sunscreen tanpa membuat kulit terasa tertarik kencang. Hindari mencuci wajah lebih dari 2 kali sehari kecuali setelah olahraga berat.
2. Pemulihan & Hidrasi (Barrier Repair Serum): bahan seperti ceramide, niacinamide dosis moderat (2–5%), dan panthenol membantu menjaga kadar air transepidermal dan meredakan kemerahan akibat AC maupun polusi.
3. Proteksi Harian (Broad-Spectrum Sunscreen SPF 35+): langkah tunggal dengan dampak jangka panjang terbesar untuk mencegah penuaan dini dan hiperpigmentasi. Aplikasikan dua ruas jari 15 menit sebelum beraktivitas luar ruang.

Kebiasaan sederhana yang dilakukan konsisten selama 60 hari selalu memberi hasil jauh lebih nyata dibanding rutinitas rumit yang hanya bertahan seminggu.`,
      keyTakeaways: [
        'Tiga langkah konsisten (Cleanser lembut, Barrier Serum, Sunscreen SPF 35+) sudah mencakup 90% kebutuhan kulit harian.',
        'Menumpuk terlalu banyak bahan aktif sekaligus berisiko merusak lapisan lipid pelindung kulit.',
        'Sunscreen harian adalah kebiasaan anti-aging dengan bukti klinis terkuat di iklim tropis.',
      ],
      contentType: 'education',
      topic: 'lifestyle',
      thumbnailUrl: '/editorial/editorial_education_wellness.webp',
      thumbnailAlt: 'Meja kamar mandi beton minimalis bermandikan cahaya pagi dengan botol serum kaca amber dan handuk bersih',
      sourceName: 'Oerban Wellness Desk · Edukasi Harian',
      authorName: 'Oerban Education Agent',
      readTimeMinutes: 4,
      isTrending: false,
      isBreakingNews: false,
      viewCount: 1960,
      publishedAt: isoHoursAgo(6),
      editionDate: today,
      tags: ['Skin Barrier', 'Self-Care', 'Edukasi Rutinitas', 'Lifestyle'],
      generatedByAgent: true,
      agentModel: 'gemini-3.5-flash-lite',
      relatedProductSlugs: [
        'daily-defense-mineral-sunscreen-spf-35',
        'concentrated-barrier-repair-serum-30ml',
        'oil-control-foamy-facial-wash-100ml',
      ],
    },
    {
      id: 'seed-news-micro-habits-sleep-hygiene',
      slug: 'news-tren-analog-hour-sebelum-tidur-di-kota-besar',
      title: 'News Lifestyle: Tren "Analog Hour" 60 Menit Sebelum Tidur Makin Populer di Kalangan Profesional Muda',
      excerpt:
        'Komunitas urban mulai mengganti kebiasaan doomscrolling tengah malam dengan membaca buku fisik, journaling 5 menit, dan pencahayaan hangat demi kualitas tidur lebih dalam.',
      body: `Survei gaya hidup urban terbaru menunjukkan kenaikan signifikan pada kebiasaan "Analog Hour" — komitmen mematikan notifikasi gawai 60 menit sebelum jam tidur dan menggantinya dengan aktivitas non-layar.

Fenomena ini muncul sebagai respons kelelahan digital pasca-jam kerja yang semakin cair. Banyak peserta komunitas lari pagi dan klub baca di Jakarta, Bandung, dan Surabaya melaporkan bahwa kualitas energi di pagi hari jauh lebih ditentukan oleh 1 jam sebelum tidur dibanding jam bangun itu sendiri.

Langkah praktis yang paling banyak diadopsi:
- Mengisi daya ponsel di luar jangkauan kasur dan memakai jam weker fisik atau mode tidur terjadwal.
- Menulis 3 hal yang selesai hari ini serta 1 prioritas esok hari agar pikiran tidak berputar saat memejamkan mata.
- Menyiapkan pakaian dan perlengkapan esok hari sejak malam untuk memulai pagi tanpa terburu-buru.`,
      keyTakeaways: [
        'Analog Hour mengganti paparan layar 60 menit sebelum tidur dengan aktivitas menenangkan.',
        'Menulis 1 prioritas esok hari di malam sebelumnya terbukti mempercepat onset tidur.',
        'Menyiapkan outfit dan tas di malam hari memangkas stres pagi secara signifikan.',
      ],
      contentType: 'news',
      topic: 'habit',
      thumbnailUrl: '/editorial/editorial_habit_research.webp',
      thumbnailAlt: 'Suasana meja tenang dengan buku catatan dan jam minimalis untuk ritual analog hour',
      sourceName: 'Oerban Urban News · AI Daily Agent',
      authorName: 'Oerban Editorial Agent',
      readTimeMinutes: 3,
      isTrending: true,
      isBreakingNews: true,
      viewCount: 2310,
      publishedAt: isoHoursAgo(3),
      editionDate: today,
      tags: ['Analog Hour', 'Sleep Hygiene', 'News Lifestyle', 'Habit'],
      generatedByAgent: true,
      agentModel: 'gemini-3.5-flash-lite',
    },
    {
      id: 'seed-news-heavyweight-cotton-craft',
      slug: 'news-lonjakan-minat-kain-heavyweight-dan-slow-fashion-lokal',
      title: 'Laporan Tren: Mengapa Kain Heavyweight 24s & Tenunan Ripstop Mendominasi Koleksi 2026',
      excerpt:
        'Pembeli kini makin teliti memeriksa spesifikasi GSM, jahitan kerah, dan daya tahan cuci dibanding sekadar mengejar grafis musiman.',
      body: `Pasar apparel lokal mengalami pendewasaan konsumen yang menarik sepanjang tahun ini. Pencarian spesifikasi teknis seperti "katun combed 24s", "kerah rib anti-melar", dan "micro-grid ripstop" melonjak pesat dibanding kata kunci tren cepat.

Konsumen semakin memahami bahwa struktur jatuh kain pada bahu dan dada adalah faktor utama yang membedakan pakaian terlihat rapi dengan yang cepat kehilangan bentuk setelah 3 kali pencucian.

Selain awet, kain berserat padat memberi kenyamanan termal lebih baik di ruang ber-AC sekaligus tetap breathable saat aktivitas sore di luar ruang.`,
      keyTakeaways: [
        'Literasi spesifikasi kain (GSM, tenunan ripstop, rib kerah) meningkat tajam di kalangan pembeli muda.',
        'Struktur kain tebal membantu siluet pakaian tetap tegas tanpa perlu disetrika berlebihan.',
        'Slow fashion fungsional mengurangi limbah tekstil sekaligus lebih hemat jangka panjang.',
      ],
      contentType: 'news',
      topic: 'trends',
      thumbnailUrl: '/editorial/editorial_trends_news.webp',
      thumbnailAlt: 'Tampilan streetwear potongan boxy heavyweight di lingkungan arsitektur modern',
      sourceName: 'Oerban Industry Brief · AI Daily Agent',
      authorName: 'Oerban Editorial Agent',
      readTimeMinutes: 3,
      isTrending: false,
      isBreakingNews: true,
      viewCount: 1680,
      publishedAt: isoHoursAgo(14),
      editionDate: yesterday,
      tags: ['Heavyweight Cotton', 'Slow Fashion', 'Material Trends'],
      generatedByAgent: true,
      agentModel: 'gemini-3.5-flash-lite',
      relatedProductSlugs: ['heavyweight-boxy-tee-charcoal', 'boxy-ripstop-workshirt-obsidian'],
    },
    {
      id: 'seed-research-scent-memory-confidence',
      slug: 'penelitian-neuroscience-aroma-kayu-cedar-dan-persepsi-fokus',
      title: 'Penelitian Neurosains: Hubungan Aroma Woody-Cedar dengan Fokus & Kepercayaan Diri Harian',
      excerpt:
        'Riset psikologi olfaktori mengungkap bagaimana catatan aroma kayu dan sitrus segar memicu asosiasi ketenangan kognitif serta meningkatkan kesiapan sosial.',
      body: `Berbeda dengan indra penglihatan dan pendengaran, sinyal penciuman terhubung langsung ke sistem limbik — pusat emosi dan memori jangka panjang di otak. Itulah sebabnya satu semprotan aroma tertentu dapat secara instan menggeser suasana hati sebelum presentasi atau pertemuan penting.

Berbagai studi psikologi olfaktori mencatat bahwa komposisi aroma woody (seperti cedarwood dan vetiver) yang dipadukan sentuhan segar citrus atau bergamot cenderung diasosiasikan otak dengan stabilitas, ketenangan, dan persepsi profesionalitas.

Tips aplikasi berbasis sains agar aroma bertahan lebih lama tanpa berlebihan:
- Aplikasikan pada titik nadi hangat (belakang telinga dan bagian dalam pergelangan tangan) segera setelah menggunakan pelembap tanpa aroma.
- Hindari menggosok pergelangan tangan setelah menyemprot parfum karena gesekan memecah molekul top-notes lebih cepat.`,
      keyTakeaways: [
        'Indra penciuman terhubung langsung ke sistem limbik yang mengatur fokus emosional dan memori.',
        'Kombinasi woody-cedar dan sentuhan segar mendukung kesan tenang serta profesional.',
        'Menyemprot tanpa menggosok pergelangan menjaga komposisi aroma bertahan lebih lama.',
      ],
      contentType: 'research',
      topic: 'lifestyle',
      thumbnailUrl: '/editorial/editorial_education_wellness.webp',
      thumbnailAlt: 'Visual botol kaca minimalis di atas meja batu dengan nuansa tenang dan elegan',
      sourceName: 'Olfactory Psychology Review · Ringkasan Studi',
      authorName: 'Oerban Research Agent',
      readTimeMinutes: 4,
      isTrending: false,
      isBreakingNews: false,
      viewCount: 1490,
      publishedAt: isoHoursAgo(26),
      editionDate: yesterday,
      tags: ['Neurosains Aroma', 'Grooming', 'Penelitian Lifestyle'],
      generatedByAgent: true,
      agentModel: 'gemini-3.5-flash-lite',
    },
    {
      id: 'seed-education-habit-stacking-morning',
      slug: 'edukasi-habit-stacking-10-menit-pagi-tanpa-drama',
      title: 'Panduan Habit Stacking: 10 Menit Rutinitas Pagi yang Realistis untuk Jadwal Padat',
      excerpt:
        'Tidak perlu bangun pukul 4 pagi untuk produktif. Teknik menumpuk kebiasaan kecil pada rutinitas yang sudah ada terbukti 3x lebih mudah bertahan jangka panjang.',
      body: `Banyak rencana perubahan kebiasaan gagal pada minggu kedua karena target awalnya terlalu ambisius. Konsep "Habit Stacking" dari ilmu perilaku menyarankan pendekatan sebaliknya: kaitkan satu kebiasaan baru berdurasi 2 menit langsung setelah kebiasaan lama yang sudah otomatis Anda lakukan.

Contoh rangkaian 10 menit pagi yang realistis:
- Setelah mematikan alarm → langsung minum 1 gelas air mineral yang sudah disiapkan di meja (1 menit).
- Setelah mencuci muka → aplikasikan pelembap dan sunscreen tanpa jeda (2 menit).
- Setelah menyeduh kopi/teh → buka catatan dan pilih 1 tugas paling berdampak hari ini sebelum membuka chat (4 menit).
- Setelah mengenakan pakaian → lakukan peregangan bahu & napas dalam 3 menit sebelum berangkat atau membuka laptop.

Ketika friksi dikecilkan dan urutan dijaga tetap sama setiap hari, otak akan mengubah rangkaian tersebut menjadi autopilot dalam 3–5 minggu.`,
      keyTakeaways: [
        'Habit stacking menempelkan kebiasaan baru pada pemicu kebiasaan lama yang sudah otomatis.',
        'Fokus pada durasi kecil (2–4 menit per langkah) mencegah resistensi mental di awal.',
        'Konsistensi 10 menit setiap hari mengalahkan rutinitas sempurna yang hanya dilakukan sesekali.',
      ],
      contentType: 'education',
      topic: 'habit',
      thumbnailUrl: '/editorial/editorial_lifestyle_video.webp',
      thumbnailAlt: 'Ruang minimalis pagi hari yang tertata rapi untuk rutinitas habit stacking',
      sourceName: 'Oerban Habit Lab · Panduan Praktis',
      authorName: 'Oerban Education Agent',
      readTimeMinutes: 4,
      isTrending: false,
      isBreakingNews: false,
      viewCount: 1840,
      publishedAt: isoHoursAgo(40),
      editionDate: twoDaysAgo,
      tags: ['Habit Stacking', 'Morning Routine', 'Edukasi Habit'],
      generatedByAgent: true,
      agentModel: 'gemini-3.5-flash-lite',
    },
  ];
}

export const SEED_EDITORIAL_CONTENTS: EditorialContent[] = buildSeedEditorialContents();
