import { useState } from 'react';
import { Check, ImagePlus, Loader2, X } from 'lucide-react';
import { SIZE_SPOTLIGHT_CHART } from '../data/catalog';
import { ProductUpsertPayload } from '../services/supabaseApi';
import { CatalogCategory, GarmentSize, Product, SizeMeasurement } from '../types';
import { uploadProductWebpImage } from '../utils/imageUpload';

interface AdminProductModalProps {
  mode: 'create' | 'edit';
  initialProduct?: Product;
  onClose: () => void;
  onSave: (payload: ProductUpsertPayload) => Promise<void>;
}

const SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL'];
const FILTER_TAGS: CatalogCategory[] = ['Semua', 'Pria', 'Wanita', 'Outerwear', 'Tees', 'Bottoms'];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function defaultMeasurements(): Record<GarmentSize, SizeMeasurement> {
  return {
    S: { size: 'S', ...SIZE_SPOTLIGHT_CHART.S },
    M: { size: 'M', ...SIZE_SPOTLIGHT_CHART.M },
    L: { size: 'L', ...SIZE_SPOTLIGHT_CHART.L },
    XL: { size: 'XL', ...SIZE_SPOTLIGHT_CHART.XL },
  };
}

export function AdminProductModal({
  mode,
  initialProduct,
  onClose,
  onSave,
}: AdminProductModalProps) {
  const [name, setName] = useState(initialProduct?.name || '');
  const [slug, setSlug] = useState(initialProduct?.slug || '');
  const [category, setCategory] = useState<'PRIA' | 'WANITA' | 'UNISEX'>(
    initialProduct?.category || 'UNISEX'
  );
  const [filterTags, setFilterTags] = useState<CatalogCategory[]>(
    initialProduct?.filterTags || ['Semua', 'Pria', 'Wanita']
  );
  const [price, setPrice] = useState<number>(initialProduct?.price || 199000);
  const [shortTag, setShortTag] = useState(initialProduct?.shortTag || '');
  const [tagVariant, setTagVariant] = useState<'volt' | 'primary' | 'secondary' | 'danger'>(
    initialProduct?.tagVariant || 'primary'
  );
  const [fabricSpec, setFabricSpec] = useState(
    initialProduct?.fabricSpec || '100% Heavy Combed Cotton 24s'
  );
  const [fitSilhouette, setFitSilhouette] = useState(
    initialProduct?.fitSilhouette || 'Boxy Oversized'
  );
  const [colorway, setColorway] = useState(initialProduct?.colorway || '');
  const [colorOptionsText, setColorOptionsText] = useState(
    (initialProduct?.colorOptions && initialProduct.colorOptions.join(', ')) ||
      initialProduct?.colorway ||
      ''
  );
  const [description, setDescription] = useState(initialProduct?.description || '');
  const [image, setImage] = useState(initialProduct?.image || '');
  const [imageAlt, setImageAlt] = useState(initialProduct?.imageAlt || '');
  const [isActive, setIsActive] = useState(initialProduct?.isActive !== false);

  const [stockBySize, setStockBySize] = useState<Record<GarmentSize, number>>(
    initialProduct?.stockBySize || { S: 10, M: 15, L: 15, XL: 10 }
  );
  const [measurements, setMeasurements] = useState<Record<GarmentSize, SizeMeasurement>>(
    initialProduct?.measurements || defaultMeasurements()
  );

  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadStats, setUploadStats] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploadStats(null);
    setUploadingImage(true);
    try {
      const key = slug || slugify(name) || `product-${Date.now()}`;
      const res = await uploadProductWebpImage(file, key);
      setImage(res.publicUrl);
      const beforeKb = (res.originalBytes / 1024).toFixed(0);
      const afterKb = (res.compressedBytes / 1024).toFixed(0);
      setUploadStats(`Terkompresi ke WebP: ${beforeKb} KB -> ${afterKb} KB`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const toggleFilterTag = (tag: CatalogCategory) => {
    if (tag === 'Semua') return;
    setFilterTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    const cleanSlug = (slug || slugify(cleanName)).trim();
    if (!cleanName || !cleanSlug) {
      setError('Nama produk dan slug wajib diisi.');
      return;
    }
    if (!image.trim()) {
      setError('Foto produk wajib diunggah atau diisi URL-nya.');
      return;
    }
    if (!colorway.trim() || !description.trim()) {
      setError('Warna (colorway) dan deskripsi produk wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const productId = initialProduct?.id || cleanSlug;
      const parsedColorOptions = colorOptionsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await onSave({
        id: productId,
        slug: cleanSlug,
        name: cleanName,
        shortTag: shortTag.trim() || undefined,
        tagVariant,
        category,
        filterTags: filterTags.includes('Semua') ? filterTags : ['Semua', ...filterTags],
        price: Math.max(0, price),
        image: image.trim(),
        imageAlt: imageAlt.trim() || cleanName,
        fabricSpec: fabricSpec.trim(),
        fitSilhouette: fitSilhouette.trim(),
        description: description.trim(),
        colorway: colorway.trim(),
        colorOptions: parsedColorOptions.length > 0 ? parsedColorOptions : [colorway.trim()],
        isActive,
        stockBySize,
        measurements,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan produk.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'create' ? 'Tambah Produk Baru' : 'Edit Produk'}
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full sm:max-w-3xl bg-surface-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between shrink-0">
          <h2 className="font-display text-lg font-bold text-on-surface">
            {mode === 'create' ? 'Tambah Produk Baru' : `Edit: ${initialProduct?.name}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-surface-container text-on-surface"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto flex-1 flex flex-col gap-5">
          {/* Foto Upload (WebP Max 5MB) + Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-4 items-start p-4 rounded-xl bg-surface-container-low border border-border-subtle">
            <div className="w-28 sm:w-full aspect-[3/4] rounded-xl overflow-hidden bg-surface-container flex items-center justify-center border border-border-subtle">
              {image ? (
                <img src={image} alt={imageAlt || name} className="w-full h-full object-cover" />
              ) : (
                <ImagePlus className="w-7 h-7 text-text-muted" />
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <div>
                <span className="font-display text-sm font-bold text-on-surface">
                  Foto Produk (Otomatis Kompres ke WebP, Maks 5 MB)
                </span>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Pilih gambar JPG/PNG/WebP. Sistem otomatis mengecilkan resolusi &amp; mengonversi ke `.webp` sebelum diunggah ke Supabase Storage.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="h-10 px-4 rounded-lg bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center gap-2 cursor-pointer hover:bg-primary-container transition-colors">
                  {uploadingImage ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Mengompres &amp; Upload...</span>
                    </>
                  ) : (
                    <>
                      <ImagePlus className="w-4 h-4" />
                      <span>Pilih Foto</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingImage}
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
                {uploadStats && (
                  <span className="font-mono text-[11px] font-semibold text-secondary">
                    {uploadStats}
                  </span>
                )}
              </div>

              <input
                type="text"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                placeholder="Atau tempel URL gambar..."
                className="w-full h-9 px-3 rounded-lg bg-surface-white border border-border-subtle font-mono text-xs text-on-surface focus:outline-2 focus:outline-primary"
              />
            </div>
          </div>

          {/* Core Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1">
              <label className="font-mono text-[11px] uppercase text-text-muted">Nama Produk</label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (mode === 'create') setSlug(slugify(val));
                }}
                placeholder="Heavyweight Boxy Tee - Olive"
                className="h-10 px-3 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[11px] uppercase text-text-muted">Slug URL</label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(slugify(e.target.value))}
                placeholder="heavyweight-boxy-tee-olive"
                className="h-10 px-3 rounded-lg bg-surface-container font-mono text-xs text-on-surface focus:outline-2 focus:outline-primary"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[11px] uppercase text-text-muted">Harga (IDR)</label>
              <input
                type="number"
                min={0}
                step={1000}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="h-10 px-3 rounded-lg bg-surface-container font-mono text-sm font-bold text-on-surface focus:outline-2 focus:outline-primary"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[11px] uppercase text-text-muted">Segmen</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as 'PRIA' | 'WANITA' | 'UNISEX')}
                className="h-10 px-3 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
              >
                <option value="PRIA">PRIA</option>
                <option value="WANITA">WANITA</option>
                <option value="UNISEX">UNISEX</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[11px] uppercase text-text-muted">Warna Utama</label>
              <input
                type="text"
                value={colorway}
                onChange={(e) => {
                  const val = e.target.value;
                  setColorway(val);
                  if (mode === 'create' && !colorOptionsText.includes(',')) {
                    setColorOptionsText(val);
                  }
                }}
                placeholder="Washed Charcoal"
                className="h-10 px-3 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[11px] uppercase text-text-muted">
                Varian Warna (pisahkan koma)
              </label>
              <input
                type="text"
                value={colorOptionsText}
                onChange={(e) => setColorOptionsText(e.target.value)}
                placeholder="Washed Charcoal, Slate Grey, Jet Black"
                className="h-10 px-3 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[11px] uppercase text-text-muted">Material</label>
              <input
                type="text"
                value={fabricSpec}
                onChange={(e) => setFabricSpec(e.target.value)}
                className="h-10 px-3 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[11px] uppercase text-text-muted">Potongan (Fit)</label>
              <input
                type="text"
                value={fitSilhouette}
                onChange={(e) => setFitSilhouette(e.target.value)}
                className="h-10 px-3 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[11px] uppercase text-text-muted">Tag Badge</label>
                <input
                  type="text"
                  value={shortTag}
                  onChange={(e) => setShortTag(e.target.value)}
                  placeholder="Best Seller"
                  className="h-10 px-3 rounded-lg bg-surface-container text-xs text-on-surface focus:outline-2 focus:outline-primary"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[11px] uppercase text-text-muted">Warna Tag</label>
                <select
                  value={tagVariant}
                  onChange={(e) =>
                    setTagVariant(e.target.value as 'volt' | 'primary' | 'secondary' | 'danger')
                  }
                  className="h-10 px-2 rounded-lg bg-surface-container text-xs text-on-surface focus:outline-2 focus:outline-primary"
                >
                  <option value="primary">Primary</option>
                  <option value="volt">Volt</option>
                  <option value="secondary">Green</option>
                  <option value="danger">Danger</option>
                </select>
              </div>
            </div>
          </div>

          {/* Filter Tags */}
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[11px] uppercase text-text-muted">Tag Filter Katalog</span>
            <div className="flex flex-wrap gap-2">
              {FILTER_TAGS.filter((t) => t !== 'Semua').map((tag) => {
                const active = filterTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleFilterTag(tag)}
                    className={`h-8 px-3 rounded-lg font-display text-xs font-bold transition-colors ${
                      active
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Description */}
          <div className="flex flex-col gap-1">
            <label className="font-mono text-[11px] uppercase text-text-muted">Deskripsi</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deskripsi bahan, jahitan, dan karakter potongan..."
              className="p-3 rounded-lg bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
            />
          </div>

          {/* Stock & 1:1 Measurements per Size */}
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[11px] uppercase text-text-muted">
              Stok &amp; Dimensi 1:1 (cm) per Ukuran
            </span>
            <div className="overflow-x-auto border border-border-subtle rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface-container font-mono text-[10px] uppercase text-text-muted">
                  <tr>
                    <th className="py-2 px-3">Size</th>
                    <th className="py-2 px-2">Stok</th>
                    <th className="py-2 px-2">Lebar/Pinggang</th>
                    <th className="py-2 px-2">Panjang</th>
                    <th className="py-2 px-2">Bahu/Paha</th>
                    <th className="py-2 px-2">Lengan/Leg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle font-mono">
                  {SIZES.map((sz) => (
                    <tr key={sz}>
                      <td className="py-2 px-3 font-bold">{sz}</td>
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          min={0}
                          value={stockBySize[sz]}
                          onChange={(e) =>
                            setStockBySize((p) => ({ ...p, [sz]: Math.max(0, Number(e.target.value)) }))
                          }
                          className="w-16 h-8 px-2 rounded bg-surface-container text-xs"
                        />
                      </td>
                      {(['chest', 'length', 'shoulder', 'sleeve'] as const).map((field) => (
                        <td key={field} className="py-1.5 px-2">
                          <input
                            type="number"
                            min={1}
                            value={measurements[sz][field]}
                            onChange={(e) =>
                              setMeasurements((p) => ({
                                ...p,
                                [sz]: { ...p[sz], [field]: Math.max(1, Number(e.target.value)) },
                              }))
                            }
                            className="w-16 h-8 px-2 rounded bg-surface-container text-xs"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 accent-primary"
            />
            <span>Tampilkan produk di etalase (Aktif)</span>
          </label>

          {error && (
            <p className="text-xs font-semibold text-crimson-danger bg-crimson-danger/10 p-3 rounded-xl">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-xl bg-surface-container text-xs font-bold text-on-surface"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || uploadingImage}
              className="h-11 px-5 rounded-xl bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-primary-container disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : mode === 'create' ? 'Buat Produk' : 'Simpan Perubahan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
