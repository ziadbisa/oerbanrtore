import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Compass,
  Droplets,
  Layers,
  Loader2,
  Scissors,
  ShieldCheck,
  Shirt,
  Sparkles,
  Watch,
  X,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { getSupabaseAccessToken } from '../lib/supabase';
import { GarmentSize, StyleOrchestraResult } from '../types';
import { loadSavedOrchestraProfile, saveOrchestraProfile } from '../utils/orchestraProfile';

const MAX_SOURCE_FILE_BYTES = 8 * 1024 * 1024; // 8 MB raw photo before client compression
const TARGET_MAX_DIM = 720;

const ACTIVITY_PRESETS = [
  'Kerja Hybrid & Komuter',
  'Santai Harian Minimalis',
  'Aktivitas Kreatif & Outdoor',
];

async function compressPhotoForAiAnalysis(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih file gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new Error('Ukuran foto asli maksimal 8 MB.');
  }

  let width = 0;
  let height = 0;
  let source: CanvasImageSource;
  let cleanup: (() => void) | null = null;

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    width = bitmap.width;
    height = bitmap.height;
    source = bitmap;
    cleanup = () => bitmap.close();
  } else {
    const objectUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca foto.'));
      el.src = objectUrl;
    });
    width = img.naturalWidth;
    height = img.naturalHeight;
    source = img;
    cleanup = () => URL.revokeObjectURL(objectUrl);
  }

  try {
    const scale = Math.min(1, TARGET_MAX_DIM / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di perangkat ini.');
    }
    ctx.drawImage(source, 0, 0, targetW, targetH);

    let dataUrl = canvas.toDataURL('image/webp', 0.78);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }
    return dataUrl;
  } finally {
    cleanup?.();
  }
}

export function StyleOrchestraPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    products,
    selectedSize,
    setSelectedSize,
    wishlistIds,
    toggleWishlist,
    restockAlertIds,
    toggleRestockAlert,
    addToCart,
  } = useStore();

  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string>('');
  const [genderPreference, setGenderPreference] = useState<'pria' | 'wanita' | 'unisex'>('unisex');
  const [heightCm, setHeightCm] = useState<string>('172');
  const [weightKg, setWeightKg] = useState<string>('66');
  const [dailyActivity, setDailyActivity] = useState<string>('Kerja Hybrid & Komuter');
  const [skinOrHairNote, setSkinOrHairNote] = useState<string>('');
  const [styleGoal, setStyleGoal] = useState<string>('Simple life, rapi, warna netral mudah dipadukan');

  const [compressing, setCompressing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StyleOrchestraResult | null>(null);

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);
  const restockSet = useMemo(() => new Set(restockAlertIds), [restockAlertIds]);

  useEffect(() => {
    const saved = loadSavedOrchestraProfile(user?.id);
    if (!saved) return;
    if (saved.photoDataUrl) setPhotoDataUrl(saved.photoDataUrl);
    if (saved.heightCm) setHeightCm(String(saved.heightCm));
    if (saved.weightKg) setWeightKg(String(saved.weightKg));
    if (saved.genderPreference) setGenderPreference(saved.genderPreference);
  }, [user?.id]);

  const matchedProducts = useMemo(() => {
    if (!result) return [];
    const bySlug = new Map(products.map((p) => [p.slug.toLowerCase(), p]));
    const picked = result.matchedProductSlugs
      .map((slug) => bySlug.get(slug.toLowerCase()))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    if (picked.length > 0) return picked;
    return products.filter((p) => !p.soldOut).slice(0, 3);
  }, [products, result]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressPhotoForAiAnalysis(file);
      setPhotoDataUrl(compressed);
      setPhotoName(file.name);
      if (user?.id) {
        const existing = loadSavedOrchestraProfile(user.id);
        saveOrchestraProfile(user.id, {
          photoDataUrl: compressed,
          heightCm: Number(heightCm) || existing?.heightCm || 170,
          weightKg: Number(weightKg) || existing?.weightKg || 64,
          genderPreference,
          recommendedSize: existing?.recommendedSize || null,
          harmonyTheme: existing?.harmonyTheme,
          visualObservation: existing?.visualObservation,
          matchedProductSlugs: existing?.matchedProductSlugs,
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyiapkan foto.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || compressing) return;
    setError(null);
    setLoading(true);

    try {
      const token = await getSupabaseAccessToken();
      if (!token) {
        setError('Sesi login Anda tidak ditemukan. Silakan masuk kembali untuk mengakses Orkestra AI.');
        return;
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };

      const clientKey = user?.id ? `user:${user.id}` : undefined;
      const parsedH = Number(heightCm);
      const parsedW = Number(weightKg);

      const res = await fetch('/api/ai-style-orchestra', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageDataUrl: photoDataUrl || undefined,
          heightCm: Number.isFinite(parsedH) && parsedH > 0 ? parsedH : undefined,
          weightKg: Number.isFinite(parsedW) && parsedW > 0 ? parsedW : undefined,
          genderPreference,
          dailyActivity: dailyActivity.trim(),
          skinOrHairNote: skinOrHairNote.trim(),
          styleGoal: styleGoal.trim(),
          clientKey,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<StyleOrchestraResult> & {
        error?: string;
      };

      if (!res.ok || !data.sections) {
        setError(data.error || 'Gagal menyusun orkestra gaya. Silakan coba lagi.');
        return;
      }

      setResult(data as StyleOrchestraResult);
      if (user?.id) {
        saveOrchestraProfile(user.id, {
          photoDataUrl: photoDataUrl || null,
          heightCm: Number.isFinite(parsedH) && parsedH > 0 ? Math.round(parsedH) : 170,
          weightKg: Number.isFinite(parsedW) && parsedW > 0 ? Math.round(parsedW) : 64,
          genderPreference,
          recommendedSize: data.recommendedSize || null,
          harmonyTheme: data.harmonyTheme,
          visualObservation: data.visualObservation,
          matchedProductSlugs: data.matchedProductSlugs,
          updatedAt: new Date().toISOString(),
        });
      }
      if (data.recommendedSize) {
        const sizeCode = data.recommendedSize.split(' ')[0] as GarmentSize;
        if (['S', 'M', 'L', 'XL'].includes(sizeCode)) {
          setSelectedSize(sizeCode);
        }
      }
    } catch {
      setError('Koneksi ke layanan Orkestra AI terputus. Pastikan server aktif dan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-12 bg-surface">
      <SeoHead
        title="AI Style Orchestra — Fitur Spesial Member | OerbanStore"
        description="Unggah 1 foto & data singkat: AI OerbanStore mengorkestrasi potongan rambut, skincare, topi, baju, celana, hingga aksesoris kekinian yang selaras dengan produk hasil riset ketat."
        canonicalPath="/orkestra-gaya"
        noindex
      />

      <div className="max-w-6xl mx-auto flex flex-col gap-8">
        {/* Editorial Header */}
        <div className="flex flex-col gap-3 max-w-3xl">
          <span className="self-start px-3 py-1 rounded-full bg-primary text-volt-accent font-mono text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            FITUR SPESIAL MEMBER · ORKESTRA AI
          </span>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-on-surface tracking-tight text-balance">
            Satu Foto. Seluruh Penampilan Selaras bak Orkestra.
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
            Unggah foto dan isi sedikit data singkat. AI mengorkestrasi harmoni dari{' '}
            <strong className="text-on-surface">
              potongan rambut, skincare esensial, topi, baju, celana, hingga aksesoris kekinian
            </strong>
            —dipadukan langsung dengan produk lintas kategori yang lolos saringan riset &amp; sentimen positif OerbanStore.
          </p>
        </div>

        {/* Main 2-Column Orchestra Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Minimal Input Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-5 bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/70 shadow-xs flex flex-col gap-5"
          >
            {/* Step 1: Photo Upload */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-on-surface">
                  1. Foto Referensi (Opsional)
                </span>
                <span className="font-mono text-[10px] text-secondary font-semibold">
                  Privat · Tidak Disimpan
                </span>
              </div>

              {photoDataUrl ? (
                <div className="p-3 rounded-xl bg-surface-container-low border border-border-subtle flex items-center gap-3">
                  <img
                    src={photoDataUrl}
                    alt="Pratinjau foto referensi"
                    className="w-16 h-16 rounded-lg object-cover border border-border-subtle shrink-0"
                  />
                  <div className="min-w-0 flex-1 text-xs">
                    <span className="font-semibold text-on-surface block truncate">
                      {photoName || 'Foto siap dianalisis'}
                    </span>
                    <span className="text-[11px] text-on-surface-variant block mt-0.5">
                      Terkompresi ringan untuk pembacaan proporsi &amp; tone warna.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoDataUrl(null);
                        setPhotoName('');
                      }}
                      className="mt-1.5 text-[11px] font-bold text-crimson-danger hover:underline inline-flex items-center gap-1"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                      Hapus Foto
                    </button>
                  </div>
                </div>
              ) : (
                <label className="p-4 rounded-xl border border-dashed border-border-strong bg-surface-container-low hover:bg-surface-container transition-colors cursor-pointer flex flex-col items-center justify-center text-center gap-1.5">
                  <div className="w-10 h-10 rounded-full bg-surface-white border border-border-subtle flex items-center justify-center text-on-surface">
                    {compressing ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Camera className="w-4 h-4" aria-hidden="true" />
                    )}
                  </div>
                  <span className="font-display text-xs font-bold text-on-surface">
                    {compressing ? 'Menyiapkan foto...' : 'Unggah Foto Wajah / Outfit'}
                  </span>
                  <span className="text-[11px] text-text-muted">
                    JPG, PNG, atau WebP · Dianalisis sesaat di memori tanpa disimpan di server
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={compressing || loading}
                    onChange={handlePhotoChange}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {/* Step 2: Brief Data */}
            <div className="flex flex-col gap-3.5">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-on-surface">
                2. Data Singkat Anda
              </span>

              <div>
                <span className="text-xs font-medium text-on-surface-variant block mb-1.5">
                  Preferensi Siluet
                </span>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Preferensi siluet">
                  {(
                    [
                      { id: 'pria', label: 'Pria' },
                      { id: 'wanita', label: 'Wanita' },
                      { id: 'unisex', label: 'Unisex' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={genderPreference === opt.id}
                      onClick={() => setGenderPreference(opt.id)}
                      className={`h-10 rounded-xl font-display text-xs font-bold transition-colors ${
                        genderPreference === opt.id
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-container-low text-on-surface hover:bg-surface-container border border-border-subtle/70'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-on-surface-variant block mb-1">
                    Tinggi Badan (cm)
                  </span>
                  <input
                    type="number"
                    min={130}
                    max={220}
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    placeholder="172"
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-on-surface-variant block mb-1">
                    Berat Badan (kg)
                  </span>
                  <input
                    type="number"
                    min={30}
                    max={180}
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="66"
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
                  />
                </label>
              </div>

              <div>
                <label htmlFor="orchestra-activity" className="text-xs font-medium text-on-surface-variant block mb-1">
                  Aktivitas Harian Utama
                </label>
                <input
                  id="orchestra-activity"
                  type="text"
                  maxLength={140}
                  value={dailyActivity}
                  onChange={(e) => setDailyActivity(e.target.value)}
                  placeholder="Contoh: Kerja kantor kasual, komuter, kopi sore"
                  className="w-full h-10 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {ACTIVITY_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDailyActivity(preset)}
                      className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-[11px] font-medium text-on-surface-variant transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-on-surface-variant block mb-1">
                  Catatan Kulit &amp; Rambut (Opsional)
                </span>
                <input
                  type="text"
                  maxLength={140}
                  value={skinOrHairNote}
                  onChange={(e) => setSkinOrHairNote(e.target.value)}
                  placeholder="Contoh: Kulit kombinasi berminyak, rambut bergelombang"
                  className="w-full h-10 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-on-surface-variant block mb-1">
                  Kesan Simple Life yang Diinginkan
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={styleGoal}
                  onChange={(e) => setStyleGoal(e.target.value)}
                  placeholder="Contoh: Rapi, tenang, warna netral mudah dipadu-padankan"
                  className="w-full h-10 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-xs sm:text-sm"
                />
              </label>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-crimson-danger/10 border border-crimson-danger/25 text-crimson-danger text-xs font-semibold"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || compressing}
              className="h-12 px-5 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs sm:text-sm font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-volt-accent" aria-hidden="true" />
                  <span>Mengorkestrasi Gaya Anda...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-volt-accent" aria-hidden="true" />
                  <span>Susun Orkestra Gaya Saya</span>
                </>
              )}
            </button>
          </form>

          {/* Right Column: 6-Instrument Orchestra Result or Blueprint Preview */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {!result ? (
              <div className="bg-surface-white rounded-2xl p-6 sm:p-8 border border-border-subtle/70 shadow-xs flex flex-col gap-6">
                <div className="flex flex-col gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-secondary">
                    6 ELEMEN HARMONI PENAMPILAN
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-on-surface">
                    Dirancang Menyatu dari Atas hingga Bawah
                  </h2>
                  <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                    Alih-alih membeli banyak barang yang tidak cocok satu sama lain, AI menyelaraskan enam elemen utama penampilan Anda sekaligus:
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {[
                    {
                      icon: Scissors,
                      label: 'Potongan Rambut',
                      desc: 'Siluet rambut yang seimbang dengan proporsi wajah & praktis ditata harian.',
                    },
                    {
                      icon: Droplets,
                      label: 'Skincare Esensial',
                      desc: 'Rutinitas simpel tanpa langkah berlebih sesuai kebutuhan kulit & cuaca tropis.',
                    },
                    {
                      icon: Compass,
                      label: 'Topi / Headwear',
                      desc: 'Bentuk dan warna penutup kepala yang menyatu saat aktivitas luar ruang.',
                    },
                    {
                      icon: Shirt,
                      label: 'Baju / Atasan',
                      desc: 'Material nyaman, palet warna tenang, dan ukuran presisi 1:1 sesuai postur.',
                    },
                    {
                      icon: Layers,
                      label: 'Celana / Bawahan',
                      desc: 'Proporsi potongan bawahan yang menyeimbangkan siluet bahu dan tinggi badan.',
                    },
                    {
                      icon: Watch,
                      label: 'Aksesoris Kekinian',
                      desc: 'Sentuhan fungsional modern yang melengkapi tampilan tanpa terkesan ramai.',
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="p-4 rounded-xl bg-surface-container-low border border-border-subtle/60 flex items-start gap-3"
                    >
                      <div className="w-9 h-9 rounded-lg bg-surface-white border border-border-subtle flex items-center justify-center text-on-surface shrink-0">
                        <item.icon className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="font-display text-sm font-bold text-on-surface">
                          {item.label}
                        </h3>
                        <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-xl bg-primary text-on-primary flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-volt-accent shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-xs leading-relaxed">
                    <strong className="font-display text-sm block text-surface-white mb-0.5">
                      Saringan Riset &amp; Sentimen Positif OerbanStore
                    </strong>
                    <span className="text-white/80">
                      Kami mencakup banyak kategori gaya hidup, namun hanya meloloskan sedikit produk terbaik yang teruji riset fungsional dan memiliki rekam sentimen positif nyata dari pengguna.
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {/* Orchestra Summary Banner */}
                <div className="bg-primary text-on-primary rounded-2xl p-6 sm:p-7 flex flex-col gap-3 shadow-md">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-volt-accent text-primary font-mono text-[10px] font-bold uppercase tracking-wider">
                      HASIL ORKESTRA GAYA PERSONAL
                    </span>
                    {result.recommendedSize && (
                      <span className="px-3 py-1 rounded-full bg-white/15 text-surface-white font-mono text-[11px] font-bold">
                        Ukuran Pakaian: Size {result.recommendedSize}
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-surface-white tracking-tight">
                    {result.harmonyTheme}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                    {result.visualObservation}
                  </p>
                </div>

                {/* 6 Harmonies Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {(
                    [
                      { key: 'haircut', label: '1. Potongan Rambut', Icon: Scissors },
                      { key: 'skincare', label: '2. Skincare Esensial', Icon: Droplets },
                      { key: 'hat', label: '3. Topi / Headwear', Icon: Compass },
                      { key: 'top', label: '4. Baju / Atasan', Icon: Shirt },
                      { key: 'bottom', label: '5. Celana / Bawahan', Icon: Layers },
                      { key: 'accessories', label: '6. Aksesoris Kekinian', Icon: Watch },
                    ] as const
                  ).map(({ key, label, Icon }) => {
                    const sec = result.sections[key];
                    return (
                      <div
                        key={key}
                        className="bg-surface-white rounded-2xl p-4 sm:p-5 border border-border-subtle/70 shadow-xs flex flex-col justify-between gap-3"
                      >
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center gap-2 text-text-muted">
                            <Icon className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider">
                              {label}
                            </span>
                          </div>
                          <h3 className="font-display text-base font-bold text-on-surface">
                            {sec.title}
                          </h3>
                          <p className="text-xs text-on-surface-variant leading-relaxed">
                            {sec.recommendation}
                          </p>
                        </div>
                        {sec.tip && (
                          <div className="pt-2.5 border-t border-border-subtle/60 flex items-start gap-1.5 text-[11px] text-secondary font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                            <span>{sec.tip}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Curation Note */}
                <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface-variant flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-secondary shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{result.curationNote}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Matched Curated Products */}
        {result && matchedProducts.length > 0 && (
          <div className="pt-4 border-t border-border-subtle flex flex-col gap-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-secondary block">
                  LOLOS RISET &amp; SENTIMEN POSITIF PENGGUNA
                </span>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-on-surface mt-0.5">
                  Produk Terkurasi yang Selaras dengan Orkestra Anda
                </h2>
              </div>
              <Link
                to="/koleksi"
                className="font-display text-xs font-bold uppercase tracking-wider text-primary inline-flex items-center gap-1 hover:underline"
              >
                <span>Lihat Seluruh Kurasi</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5">
              {matchedProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  selectedSize={selectedSize}
                  isFavorite={wishlistSet.has(product.id)}
                  hasRestockAlert={restockSet.has(product.id)}
                  onInspect={(p, sz) => {
                    setSelectedSize(sz);
                    navigate(`/produk/${p.slug}?size=${sz}`);
                  }}
                  onToggleWishlist={toggleWishlist}
                  onQuickAdd={(p, sz) => addToCart(p, sz, 1, p.colorway)}
                  onToggleRestockAlert={toggleRestockAlert}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
