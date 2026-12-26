import { AdminStoreSettings } from '../../../utils/adminSettings';

const ALL_CATEGORIES = [
  'Semua',
  'Pria',
  'Wanita',
  'Head',
  'Baju',
  'Celana',
  'Sepatu',
  'Asesoris',
  'Perhiasan',
  'Skincare',
  'Tools',
  'Outerwear',
  'Tees',
  'Bottoms',
] as const;
const ALL_SIZES = ['S', 'M', 'L', 'XL'] as const;

interface ProductStockSettingsTabProps {
  value: AdminStoreSettings['products'];
  onChange: (next: AdminStoreSettings['products']) => void;
  onResetDefaults: () => void;
}

export function ProductStockSettingsTab({
  value,
  onChange,
  onResetDefaults,
}: ProductStockSettingsTabProps) {
  return (
    <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-6">
      <div>
        <h2 className="font-display text-base font-bold text-on-surface mb-3">
          1. Kategori, Ukuran, &amp; Varian Global
        </h2>
        <div
          className="flex flex-wrap gap-2 mb-4"
          role="group"
          aria-label="Kategori produk aktif"
        >
          {ALL_CATEGORIES.map((cat) => {
            const active = value.activeCategories.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onChange({
                    ...value,
                    activeCategories: active
                      ? value.activeCategories.filter((c) => c !== cat)
                      : [...value.activeCategories, cat],
                  })
                }
                className={`h-9 px-3.5 rounded-full text-xs font-bold transition-colors ${
                  active
                    ? 'bg-primary text-white'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Ukuran Global Tersedia
            </span>
            <div className="flex gap-2" role="group" aria-label="Ukuran global tersedia">
              {ALL_SIZES.map((sz) => {
                const active = value.defaultSizes.includes(sz);
                return (
                  <button
                    key={sz}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onChange({
                        ...value,
                        defaultSizes: active
                          ? value.defaultSizes.filter((s) => s !== sz)
                          : [...value.defaultSizes, sz],
                      })
                    }
                    className={`w-10 h-10 rounded-lg font-mono text-xs font-bold ${
                      active
                        ? 'bg-primary text-white'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Varian Warna Default
            </span>
            <input
              type="text"
              value={value.defaultColors}
              onChange={(e) => onChange({ ...value, defaultColors: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs"
            />
          </label>
        </div>
      </div>

      <div className="pt-5 border-t border-border-subtle/60">
        <h2 className="font-display text-base font-bold text-on-surface mb-3">
          2. Ambang Batas Peringatan Stok Menipis &amp; Aturan Visibilitas
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Batas Peringatan Stok Menipis (Unit)
            </span>
            <input
              type="number"
              min={1}
              max={50}
              value={value.lowStockThreshold}
              onChange={(e) =>
                onChange({ ...value, lowStockThreshold: Math.max(1, Number(e.target.value)) })
              }
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Batas Pembelian Maksimal / Item
            </span>
            <input
              type="number"
              min={1}
              max={100}
              value={value.maxQtyPerItem}
              onChange={(e) =>
                onChange({ ...value, maxQtyPerItem: Math.max(1, Number(e.target.value)) })
              }
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
            />
          </label>
        </div>

        <div className="flex flex-col gap-2.5 text-xs sm:text-sm font-semibold">
          <label className="inline-flex items-center gap-2 min-h-6 cursor-pointer">
            <input
              type="checkbox"
              checked={value.hideOutOfStock}
              onChange={(e) => onChange({ ...value, hideOutOfStock: e.target.checked })}
              className="w-4 h-4 accent-primary"
            />
            Sembunyikan produk dengan seluruh varian stok 0 (Habis) dari katalog publik
          </label>

          <label className="inline-flex items-center gap-2 min-h-6 cursor-pointer">
            <input
              type="checkbox"
              checked={value.allowPreOrder}
              onChange={(e) => onChange({ ...value, allowPreOrder: e.target.checked })}
              className="w-4 h-4 accent-primary"
            />
            Izinkan opsi Pre-Order saat stok varian habis
          </label>
        </div>

        <div className="mt-4 pt-4 border-t border-border-subtle/60 flex justify-end">
          <button
            type="button"
            onClick={onResetDefaults}
            className="text-xs font-semibold text-text-muted hover:text-on-surface underline min-h-6"
          >
            Reset ke Pengaturan Awal
          </button>
        </div>
      </div>
    </div>
  );
}
