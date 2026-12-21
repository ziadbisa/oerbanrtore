import { Plus, Trash2 } from 'lucide-react';
import {
  AdminStoreSettings,
  StoreBannerSlide,
  StoreLayoutMode,
  StoreOperationalStatus,
} from '../../../utils/adminSettings';

interface StorefrontSettingsTabProps {
  value: AdminStoreSettings['storefront'];
  onChange: (next: AdminStoreSettings['storefront']) => void;
}

export function StorefrontSettingsTab({ value, onChange }: StorefrontSettingsTabProps) {
  const addBannerSlide = () => {
    const nextSlide: StoreBannerSlide = {
      id: `banner-${Date.now()}`,
      title: 'KOLEKSI TERBARU',
      subtitle: 'Deskripsi singkat banner promosi.',
      ctaLabel: 'Lihat Produk',
      imageUrl: '',
      isActive: true,
    };
    onChange({ ...value, banners: [...value.banners, nextSlide] });
  };

  return (
    <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-6">
      <div>
        <h2 className="font-display text-base font-bold text-on-surface">
          1. Identitas Toko &amp; Kontak Resmi
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-3">
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Nama Toko
            </span>
            <input
              type="text"
              value={value.storeName}
              onChange={(e) => onChange({ ...value, storeName: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              WhatsApp CS
            </span>
            <input
              type="text"
              value={value.whatsappCs}
              onChange={(e) => onChange({ ...value, whatsappCs: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Tagline Toko
            </span>
            <input
              type="text"
              value={value.tagline}
              onChange={(e) => onChange({ ...value, tagline: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              URL Logo
            </span>
            <input
              type="text"
              value={value.logoUrl}
              onChange={(e) => onChange({ ...value, logoUrl: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-xs"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              URL Favicon
            </span>
            <input
              type="text"
              value={value.faviconUrl}
              onChange={(e) => onChange({ ...value, faviconUrl: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-xs"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Instagram
            </span>
            <input
              type="text"
              value={value.instagramHandle}
              onChange={(e) => onChange({ ...value, instagramHandle: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              TikTok
            </span>
            <input
              type="text"
              value={value.tiktokHandle}
              onChange={(e) => onChange({ ...value, tiktokHandle: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>
        </div>
      </div>

      <div className="pt-5 border-t border-border-subtle/60">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-base font-bold text-on-surface">
            2. Banner Utama &amp; Slider Promosi
          </h2>
          <button
            type="button"
            onClick={addBannerSlide}
            className="h-8 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high font-display text-[11px] font-bold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Tambah Banner
          </button>
        </div>

        <div className="flex flex-col gap-3">
          {value.banners.map((banner, idx) => (
            <div
              key={banner.id}
              className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold text-text-muted">
                  BANNER #{idx + 1}
                </span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold min-h-6 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={banner.isActive}
                      onChange={(e) =>
                        onChange({
                          ...value,
                          banners: value.banners.map((b) =>
                            b.id === banner.id ? { ...b, isActive: e.target.checked } : b
                          ),
                        })
                      }
                    />
                    Aktif
                  </label>
                  {value.banners.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Hapus banner ${idx + 1}`}
                      onClick={() =>
                        onChange({
                          ...value,
                          banners: value.banners.filter((b) => b.id !== banner.id),
                        })
                      }
                      className="text-crimson-danger w-7 h-7 rounded-md inline-flex items-center justify-center hover:bg-crimson-danger/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  aria-label={`Judul banner ${idx + 1}`}
                  value={banner.title}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      banners: value.banners.map((b) =>
                        b.id === banner.id ? { ...b, title: e.target.value } : b
                      ),
                    })
                  }
                  placeholder="Judul Banner"
                  className="h-9 px-3 rounded-lg bg-surface-white border border-border-subtle text-xs font-semibold"
                />
                <input
                  type="text"
                  aria-label={`Teks tombol CTA banner ${idx + 1}`}
                  value={banner.ctaLabel}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      banners: value.banners.map((b) =>
                        b.id === banner.id ? { ...b, ctaLabel: e.target.value } : b
                      ),
                    })
                  }
                  placeholder="Teks Tombol CTA"
                  className="h-9 px-3 rounded-lg bg-surface-white border border-border-subtle text-xs"
                />
              </div>
              <input
                type="text"
                aria-label={`Subjudul banner ${idx + 1}`}
                value={banner.subtitle}
                onChange={(e) =>
                  onChange({
                    ...value,
                    banners: value.banners.map((b) =>
                      b.id === banner.id ? { ...b, subtitle: e.target.value } : b
                    ),
                  })
                }
                placeholder="Subjudul / Deskripsi Promo"
                className="h-9 px-3 rounded-lg bg-surface-white border border-border-subtle text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="pt-5 border-t border-border-subtle/60">
        <h2 className="font-display text-base font-bold text-on-surface mb-3">
          3. Tema, Tata Letak &amp; Status Operasional Toko
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Aksen Tema
            </span>
            <select
              value={value.themeAccent}
              onChange={(e) =>
                onChange({
                  ...value,
                  themeAccent: e.target.value as 'obsidian' | 'emerald' | 'volt',
                })
              }
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            >
              <option value="obsidian">Obsidian Minimal (Default)</option>
              <option value="emerald">Emerald Street</option>
              <option value="volt">Volt Neon Accent</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Tata Letak Katalog
            </span>
            <select
              value={value.layoutMode}
              onChange={(e) =>
                onChange({
                  ...value,
                  layoutMode: e.target.value as StoreLayoutMode,
                })
              }
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            >
              <option value="editorial">Editorial Lookbook</option>
              <option value="compact">Grid Katalog Padat</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Status Operasional
            </span>
            <select
              value={value.operationalStatus}
              onChange={(e) =>
                onChange({
                  ...value,
                  operationalStatus: e.target.value as StoreOperationalStatus,
                })
              }
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm font-semibold"
            >
              <option value="open">Buka (Normal)</option>
              <option value="closed">Tutup Sementara</option>
              <option value="maintenance">Mode Maintenance</option>
            </select>
          </label>
        </div>
        {value.operationalStatus !== 'open' && (
          <input
            type="text"
            aria-label="Pesan pengumuman saat toko tutup atau maintenance"
            value={value.maintenanceMessage}
            onChange={(e) => onChange({ ...value, maintenanceMessage: e.target.value })}
            placeholder="Pesan banner untuk pengunjung saat toko tutup/maintenance"
            className="w-full h-10 px-3 mt-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs"
          />
        )}
      </div>
    </div>
  );
}
