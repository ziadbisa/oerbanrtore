import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  ImagePlus,
  Loader2,
  Package,
  Plus,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SeoHead } from '../../components/SeoHead';
import { useStore } from '../../context/StoreContext';
import { getSupabaseAccessToken } from '../../lib/supabase';
import {
  createProductAdmin,
  fetchProductByIdAdmin,
  updateProductFullAdmin,
  updateVariantStockAdmin,
} from '../../services/supabaseApi';
import { CatalogCategory, GarmentSize, SizeMeasurement } from '../../types';
import { formatIDR, slugify } from '../../utils/formatters';
import { computeGrossMarginPct } from '../../utils/growthMetrics';
import { uploadProductWebpImage } from '../../utils/imageUpload';

const SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL'];
const FILTER_OPTIONS: CatalogCategory[] = [
  'Pria',
  'Wanita',
  'Baju',
  'Celana',
  'Sepatu',
  'Aksesori',
  'Skincare',
  'Parfum',
  'Tools',
  'Outerwear',
  'Tees',
  'Bottoms',
];

const DEFAULT_MEASUREMENTS: Record<GarmentSize, SizeMeasurement> = {
  S: { size: 'S', chest: 54, length: 68, shoulder: 46, sleeve: 22 },
  M: { size: 'M', chest: 56, length: 70, shoulder: 48, sleeve: 23 },
  L: { size: 'L', chest: 58, length: 72, shoulder: 50, sleeve: 24 },
  XL: { size: 'XL', chest: 60, length: 74, shoulder: 52, sleeve: 25 },
};

export function AdminProductFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const { loadCatalog, showToast } = useStore();

  const [loadingInitial, setLoadingInitial] = useState(isEditMode);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState<'PRIA' | 'WANITA' | 'UNISEX'>('UNISEX');
  const [filterTags, setFilterTags] = useState<CatalogCategory[]>(['Pria', 'Outerwear']);
  const [price, setPrice] = useState<number>(349000);
  const [costPrice, setCostPrice] = useState<number>(0);
  const [shortTag, setShortTag] = useState('');
  const [tagVariant, setTagVariant] = useState<'volt' | 'primary' | 'secondary' | 'danger'>('primary');
  const [batchLabel, setBatchLabel] = useState('');
  const [image, setImage] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [fabricSpec, setFabricSpec] = useState('Heavyweight Cotton 280 GSM');
  const [fitSilhouette, setFitSilhouette] = useState('Relaxed Boxy Fit');
  const [description, setDescription] = useState('');
  const [colorway, setColorway] = useState('Obsidian Black');
  const [colorOptionsText, setColorOptionsText] = useState('Obsidian Black, Chalk White');
  const [isActive, setIsActive] = useState(true);
  const [stockBySize, setStockBySize] = useState<Record<GarmentSize, number>>({
    S: 5,
    M: 8,
    L: 8,
    XL: 4,
  });
  const [measurements, setMeasurements] =
    useState<Record<GarmentSize, SizeMeasurement>>(DEFAULT_MEASUREMENTS);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [generatingDesc, setGeneratingDesc] = useState(false);
  const [savingStock, setSavingStock] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let mounted = true;
    setLoadingInitial(true);
    fetchProductByIdAdmin(id)
      .then((found) => {
        if (!mounted) return;
        if (!found) {
          setError('Produk tidak ditemukan.');
          return;
        }
        setName(found.name);
        setSlug(found.slug);
        setCategory(found.category);
        setFilterTags(found.filterTags);
        setPrice(found.price);
        setCostPrice(found.costPrice ?? 0);
        setShortTag(found.shortTag || '');
        setTagVariant(found.tagVariant || 'primary');
        setBatchLabel(found.batchLabel || '');
        setImage(found.image);
        setImageAlt(found.imageAlt);
        setFabricSpec(found.fabricSpec);
        setFitSilhouette(found.fitSilhouette);
        setDescription(found.description);
        setColorway(found.colorway);
        setColorOptionsText((found.colorOptions || [found.colorway]).join(', '));
        setIsActive(found.isActive !== false);
        setStockBySize(found.stockBySize || { S: 0, M: 0, L: 0, XL: 0 });
        setMeasurements(found.measurements || DEFAULT_MEASUREMENTS);
      })
      .finally(() => {
        if (mounted) setLoadingInitial(false);
      });
    return () => {
      mounted = false;
    };
  }, [id]);

  const handleToggleTag = (tag: CatalogCategory) => {
    setFilterTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingImage(true);
    try {
      const targetKey = id || slugify(name || 'new-product') || `sku-${Date.now()}`;
      const result = await uploadProductWebpImage(file, targetKey);
      setImage(result.publicUrl);
      showToast('Foto produk dikompres ke WebP & berhasil diunggah.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah gambar produk.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleGenerateDescription = async () => {
    setError(null);
    if (!name.trim()) {
      setError('Isi Nama Produk terlebih dahulu sebelum generate deskripsi AI.');
      return;
    }
    setGeneratingDesc(true);
    try {
      const parsedColors = colorOptionsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const accessToken = await getSupabaseAccessToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const res = await fetch('/api/ai-product-description', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: name.trim(),
          category,
          filterTags,
          price: Number(price) || 0,
          fabricSpec: fabricSpec.trim(),
          fitSilhouette: fitSilhouette.trim(),
          colorway: colorway.trim(),
          colorOptions: parsedColors,
          measurements,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        description?: string;
        error?: string;
      };
      if (!res.ok || !data.description) {
        setError(data.error || 'Gagal membuat deskripsi produk dengan AI.');
        return;
      }
      setDescription(data.description);
      showToast('Deskripsi produk berhasil dibuat AI (maks. 3 paragraf).');
    } catch {
      setError('Koneksi ke layanan AI gagal. Coba lagi sebentar.');
    } finally {
      setGeneratingDesc(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Nama produk wajib diisi.');
      return;
    }
    if (!image.trim()) {
      setError('URL atau upload foto produk wajib diisi.');
      return;
    }

    const finalSlug = slugify(slug || name);
    const productId = id || `${finalSlug}-${Date.now().toString().slice(-4)}`;
    const parsedColors = colorOptionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      id: productId,
      slug: finalSlug,
      name: name.trim(),
      shortTag: shortTag.trim() || undefined,
      tagVariant,
      category,
      filterTags: filterTags.length > 0 ? filterTags : (['Pria'] as CatalogCategory[]),
      price: Number(price) || 0,
      costPrice: Math.max(0, Math.round(Number(costPrice) || 0)),
      batchLabel: batchLabel.trim() || undefined,
      image: image.trim(),
      imageAlt: imageAlt.trim() || name.trim(),
      fabricSpec: fabricSpec.trim(),
      fitSilhouette: fitSilhouette.trim(),
      description: description.trim() || `${name.trim()} — ${fabricSpec.trim()}.`,
      colorway: colorway.trim() || parsedColors[0] || 'Obsidian Black',
      colorOptions: parsedColors.length > 0 ? parsedColors : [colorway.trim() || 'Obsidian Black'],
      isActive,
      stockBySize,
      measurements,
    };

    setSaving(true);
    try {
      if (isEditMode) {
        await updateProductFullAdmin(payload);
        showToast(`Produk "${payload.name}" berhasil diperbarui.`);
      } else {
        await createProductAdmin(payload);
        showToast(`Produk baru "${payload.name}" berhasil ditambahkan.`);
      }
      await loadCatalog();
      navigate('/admin/produk');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan produk.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickSaveStockOnly = async () => {
    if (!id) return;
    setSavingStock(true);
    setError(null);
    try {
      await Promise.all(
        SIZES.map((sz) => updateVariantStockAdmin(id, sz, Math.max(0, stockBySize[sz] ?? 0)))
      );
      await loadCatalog();
      showToast(`Stok ${name || id} berhasil diperbarui.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan stok.');
    } finally {
      setSavingStock(false);
    }
  };

  const totalStock = SIZES.reduce((sum, sz) => sum + Math.max(0, stockBySize[sz] || 0), 0);
  const lowSizes = SIZES.filter((sz) => (stockBySize[sz] || 0) <= 2);

  if (loadingInitial) {
    return (
      <div className="bg-surface-white rounded-2xl p-10 text-center text-sm text-on-surface-variant">
        Memuat data produk...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <SeoHead
        title={`${isEditMode ? `Edit ${name || 'Produk'}` : 'Tambah Produk Baru'} — Admin OerbanStore`}
        noindex
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/produk"
            aria-label="Kembali"
            className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle flex items-center justify-center text-on-surface hover:bg-surface-container shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
              {isEditMode ? `Edit Produk: ${name}` : 'Tambah Produk Baru'}
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Foto otomatis dikompres ke format WebP (maks. 5 MB) sebelum diunggah ke Storage.
            </p>
          </div>
        </div>

        <Link
          to={id ? `/admin/laporan?produk=${encodeURIComponent(id)}` : '/admin/laporan'}
          className="h-10 px-4 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold text-on-surface hover:bg-surface-container inline-flex items-center gap-1.5 shrink-0"
        >
          <BarChart3 className="w-4 h-4" />
          <span>{isEditMode ? 'Laporan Penjualan Produk' : 'Laporan Penjualan'}</span>
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-surface-white rounded-2xl p-5 sm:p-7 border border-border-subtle/60 shadow-xs flex flex-col gap-5"
      >
        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-crimson-danger/10 border border-crimson-danger/30 text-crimson-danger text-xs font-semibold"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1.5">
              Nama Produk
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!isEditMode) setSlug(slugify(e.target.value));
              }}
              placeholder="Boxy Heavyweight Tee"
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1.5">
              Slug URL
            </span>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="boxy-heavyweight-tee"
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1.5">
              Kategori Utama
            </span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'PRIA' | 'WANITA' | 'UNISEX')}
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            >
              <option value="PRIA">PRIA</option>
              <option value="WANITA">WANITA</option>
              <option value="UNISEX">UNISEX</option>
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1.5">
              Harga Jual (IDR)
            </span>
            <input
              type="number"
              min={0}
              step={1000}
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
            />
          </label>

          <label className="block sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-semibold uppercase text-text-muted">
                HPP / Harga Modal (IDR) — Untuk Kalkulasi Gross Margin &amp; Net Profit
              </span>
              {price > 0 && costPrice > 0 && (
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                    price > costPrice
                      ? 'bg-emerald-primary/15 text-emerald-primary'
                      : 'bg-crimson-danger/10 text-crimson-danger'
                  }`}
                >
                  Margin: {formatIDR(price - costPrice)} ({computeGrossMarginPct(price, costPrice)}%)
                </span>
              )}
            </div>
            <input
              type="number"
              min={0}
              step={1000}
              value={costPrice}
              onChange={(e) => setCostPrice(Number(e.target.value))}
              placeholder="Contoh: 120000"
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
            />
          </label>
        </div>

        {/* Filter Tags */}
        <div>
          <span className="text-[11px] font-semibold uppercase text-text-muted block mb-2">
            Tag Filter Katalog
          </span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Tag Filter Katalog">
            {FILTER_OPTIONS.map((tag) => {
              const active = filterTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleToggleTag(tag)}
                  className={`h-9 px-3.5 rounded-full text-xs font-bold transition-colors ${
                    active
                      ? 'bg-primary text-white'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Image Upload & URL */}
        <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold text-on-surface inline-flex items-center gap-1.5">
              <ImagePlus className="w-4 h-4" />
              Foto Produk (Auto Compress WebP)
            </span>
            <label className="h-9 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              {uploadingImage ? 'Mengompres...' : 'Upload Foto WebP'}
              <input
                type="file"
                accept="image/*"
                onChange={handleImageFile}
                disabled={uploadingImage}
                className="sr-only"
              />
            </label>
          </div>
          <input
            type="text"
            aria-label="URL foto produk"
            value={image}
            onChange={(e) => setImage(e.target.value)}
            placeholder="https://... atau path hasil upload"
            className="w-full h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle font-mono text-xs"
          />
          {image && (
            <img
              src={image}
              alt={imageAlt || name || 'Preview'}
              className="w-28 h-36 object-cover rounded-xl border border-border-subtle"
            />
          )}
        </div>

        {/* Specs & Color */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1.5">
              Material / Fabric Spec
            </span>
            <input
              type="text"
              value={fabricSpec}
              onChange={(e) => setFabricSpec(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1.5">
              Siluet / Fit
            </span>
            <input
              type="text"
              value={fitSilhouette}
              onChange={(e) => setFitSilhouette(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1.5">
              Warna Default
            </span>
            <input
              type="text"
              value={colorway}
              onChange={(e) => setColorway(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1.5">
              Varian Warna (Pisahkan Koma)
            </span>
            <input
              type="text"
              value={colorOptionsText}
              onChange={(e) => setColorOptionsText(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="admin-prod-description"
              className="text-[11px] font-semibold uppercase text-text-muted"
            >
              Deskripsi Produk (Maks. 3 Paragraf)
            </label>
            <button
              type="button"
              disabled={generatingDesc}
              onClick={handleGenerateDescription}
              className="h-8 px-3 rounded-lg bg-primary text-volt-accent hover:bg-primary-container font-display text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {generatingDesc ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Menyusun Deskripsi...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Generate Deskripsi AI</span>
                </>
              )}
            </button>
          </div>
          <textarea
            id="admin-prod-description"
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ceritakan detail potongan, bahan, dan gaya — atau klik Generate Deskripsi AI..."
            className="w-full p-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm resize-y"
          />
        </div>

        {/* Stock & Size Chart */}
        <div className="flex flex-col gap-3">
          <div className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Package className="w-4 h-4 text-on-surface shrink-0" />
              <div className="text-xs">
                <span className="font-display font-bold text-on-surface block">
                  Info Stok Produk: {totalStock} pcs tersedia
                </span>
                <span className="text-on-surface-variant">
                  {totalStock === 0
                    ? 'Semua ukuran habis — perlu restock segera.'
                    : lowSizes.length > 0
                      ? `Stok menipis pada ukuran: ${lowSizes.join(', ')}`
                      : 'Stok seluruh ukuran dalam kondisi aman.'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setStockBySize((prev) => ({
                    S: (prev.S || 0) + 5,
                    M: (prev.M || 0) + 5,
                    L: (prev.L || 0) + 5,
                    XL: (prev.XL || 0) + 5,
                  }))
                }
                className="h-8 px-3 rounded-lg bg-surface-white border border-border-subtle font-display text-[11px] font-bold text-on-surface hover:bg-surface-container inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Stok +5 Semua Size</span>
              </button>
              {isEditMode && (
                <button
                  type="button"
                  disabled={savingStock}
                  onClick={handleQuickSaveStockOnly}
                  className="h-8 px-3 rounded-lg bg-emerald-primary text-white font-display text-[11px] font-bold inline-flex items-center gap-1 hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingStock ? 'Menyimpan...' : 'Simpan Stok'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {SIZES.map((sz) => (
              <div
                key={sz}
                className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm text-on-surface">Size {sz}</span>
                  <span
                    className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      (stockBySize[sz] || 0) === 0
                        ? 'bg-crimson-danger/10 text-crimson-danger'
                        : (stockBySize[sz] || 0) <= 2
                          ? 'bg-volt-accent text-on-surface'
                          : 'bg-emerald-primary/15 text-emerald-primary'
                    }`}
                  >
                    {stockBySize[sz] || 0} pcs
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    value={stockBySize[sz]}
                    onChange={(e) =>
                      setStockBySize((prev) => ({ ...prev, [sz]: Math.max(0, Number(e.target.value)) }))
                    }
                    placeholder="Stok"
                    aria-label={`Stok ${sz}`}
                    className="w-full h-9 px-2.5 rounded-lg bg-surface-white border border-border-subtle font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setStockBySize((prev) => ({ ...prev, [sz]: (prev[sz] || 0) + 1 }))
                    }
                    title={`Tambah 1 stok size ${sz}`}
                    aria-label={`Tambah 1 stok size ${sz}`}
                    className="h-9 px-2.5 rounded-lg bg-primary text-white font-mono text-xs font-bold hover:bg-primary-container shrink-0 cursor-pointer"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStockBySize((prev) => ({ ...prev, [sz]: (prev[sz] || 0) + 5 }))
                    }
                    title={`Tambah 5 stok size ${sz}`}
                    aria-label={`Tambah 5 stok size ${sz}`}
                    className="h-9 px-2 rounded-lg bg-surface-white border border-border-subtle font-mono text-xs font-bold text-on-surface hover:bg-surface-container shrink-0 cursor-pointer"
                  >
                    +5
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <label className="flex flex-col gap-0.5">
                    Dada (cm)
                    <input
                      type="number"
                      min={1}
                      value={measurements[sz].chest}
                      onChange={(e) =>
                        setMeasurements((prev) => ({
                          ...prev,
                          [sz]: { ...prev[sz], chest: Number(e.target.value) },
                        }))
                      }
                      className="h-8 px-2 rounded-md bg-surface-white border border-border-subtle font-mono text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    Panjang (cm)
                    <input
                      type="number"
                      min={1}
                      value={measurements[sz].length}
                      onChange={(e) =>
                        setMeasurements((prev) => ({
                          ...prev,
                          [sz]: { ...prev[sz], length: Number(e.target.value) },
                        }))
                      }
                      className="h-8 px-2 rounded-md bg-surface-white border border-border-subtle font-mono text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    Bahu (cm)
                    <input
                      type="number"
                      min={1}
                      value={measurements[sz].shoulder}
                      onChange={(e) =>
                        setMeasurements((prev) => ({
                          ...prev,
                          [sz]: { ...prev[sz], shoulder: Number(e.target.value) },
                        }))
                      }
                      className="h-8 px-2 rounded-md bg-surface-white border border-border-subtle font-mono text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    Lengan (cm)
                    <input
                      type="number"
                      min={1}
                      value={measurements[sz].sleeve}
                      onChange={(e) =>
                        setMeasurements((prev) => ({
                          ...prev,
                          [sz]: { ...prev[sz], sleeve: Number(e.target.value) },
                        }))
                      }
                      className="h-8 px-2 rounded-md bg-surface-white border border-border-subtle font-mono text-xs"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-sm font-semibold text-on-surface">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="w-4 h-4 accent-primary"
          />
          Tampilkan Produk di Katalog Publik (Aktif)
        </label>

        <div className="pt-2 flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={saving || uploadingImage}
            className="h-12 px-6 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : isEditMode ? 'Simpan Perubahan Produk' : 'Buat Produk'}
          </button>
          <Link
            to="/admin/produk"
            className="h-12 px-5 rounded-xl border border-border-subtle font-display text-xs font-bold uppercase tracking-wider text-on-surface inline-flex items-center"
          >
            Batal
          </Link>
        </div>
      </form>
    </div>
  );
}
