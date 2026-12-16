import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crown,
  KeyRound,
  Package,
  Palette,
  Plus,
  Save,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { supabase } from '../../lib/supabase';
import {
  addAdminByEmailOwnerRpc,
  fetchAdminAccountsOwnerRpc,
  fetchStoreSettingsDb,
  removeAdminOwnerRpc,
  saveStoreSettingsDb,
} from '../../services/supabaseApi';
import type { AdminAccountRecord } from '../../types';
import {
  AdminStoreSettings,
  DEFAULT_ADMIN_SETTINGS,
  StoreBannerSlide,
  StoreLayoutMode,
  StoreOperationalStatus,
  loadAdminSettingsFromStorage,
  mergeAdminSettings,
  saveAdminSettingsToStorage,
  validatePasswordChange,
} from '../../utils/adminSettings';

type SettingsTabId = 'storefront' | 'orders' | 'products' | 'security';

const SETTINGS_TABS: Array<{
  id: SettingsTabId;
  label: string;
  description: string;
  Icon: typeof Palette;
}> = [
  {
    id: 'storefront',
    label: 'Tampilan & Toko',
    description: 'Identitas, banner promo, tema, & status toko',
    Icon: Palette,
  },
  {
    id: 'orders',
    label: 'Pesanan & Ongkir',
    description: 'Metode bayar, kurir, gratis ongkir, & otomasi',
    Icon: ShoppingBag,
  },
  {
    id: 'products',
    label: 'Produk & Stok',
    description: 'Kategori, batas stok menipis, & visibilitas SKU',
    Icon: Package,
  },
  {
    id: 'security',
    label: 'Akun & Keamanan',
    description: 'Profil admin, ubah sandi, & kontrol peran RBAC',
    Icon: ShieldCheck,
  },
];

const ALL_CATEGORIES = ['Semua', 'Pria', 'Wanita', 'Outerwear', 'Tees', 'Bottoms'];
const ALL_SIZES = ['S', 'M', 'L', 'XL'];

export function AdminSettingsPage() {
  const { user, profile, isOwner, refreshProfile } = useAuth();
  const { showToast } = useStore();

  const [activeTab, setActiveTab] = useState<SettingsTabId>('storefront');
  const [settings, setSettings] = useState<AdminStoreSettings>(() => loadAdminSettingsFromStorage());
  const [saving, setSaving] = useState(false);

  // Admin Account & Security state
  const [adminName, setAdminName] = useState(profile?.customerName || 'Admin OerbanStore');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [updatingSecurity, setUpdatingSecurity] = useState(false);

  // Owner Super Admin state
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountRecord[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [adminManageBusy, setAdminManageBusy] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [adminManageStatus, setAdminManageStatus] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchStoreSettingsDb().then((remote) => {
      if (!mounted || !remote) return;
      const merged = mergeAdminSettings(remote as Partial<AdminStoreSettings>);
      setSettings(merged);
      saveAdminSettingsToStorage(merged);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (profile?.customerName) {
      setAdminName(profile.customerName);
    }
  }, [profile?.customerName]);

  const loadAdminAccounts = async () => {
    if (!isOwner) return;
    setLoadingAdmins(true);
    try {
      const list = await fetchAdminAccountsOwnerRpc();
      setAdminAccounts(list);
    } catch (err) {
      setAdminManageStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat daftar akun admin.',
      });
    } finally {
      setLoadingAdmins(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'security' && isOwner) {
      loadAdminAccounts();
    }
  }, [activeTab, isOwner]);

  const handleAddAdminAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminManageStatus(null);
    const trimmed = newAdminEmail.trim().toLowerCase();
    if (!trimmed) {
      setAdminManageStatus({ type: 'err', text: 'Masukkan email akun yang ingin dijadikan admin.' });
      return;
    }
    setAdminManageBusy(true);
    try {
      const added = await addAdminByEmailOwnerRpc(trimmed);
      setAdminAccounts((prev) => {
        const filtered = prev.filter((item) => item.id !== added.id);
        return [...filtered, added].sort((a, b) => Number(b.isOwner) - Number(a.isOwner));
      });
      setNewAdminEmail('');
      setAdminManageStatus({
        type: 'ok',
        text: `${added.email} berhasil ditambahkan sebagai Admin.`,
      });
      showToast(`${added.email} kini menjadi Admin.`);
    } catch (err) {
      setAdminManageStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menambahkan admin.',
      });
    } finally {
      setAdminManageBusy(false);
    }
  };

  const handleRemoveAdminAccount = async (target: AdminAccountRecord) => {
    setAdminManageStatus(null);
    setAdminManageBusy(true);
    try {
      await removeAdminOwnerRpc(target.id);
      setAdminAccounts((prev) => prev.filter((item) => item.id !== target.id));
      setConfirmRemoveId(null);
      setAdminManageStatus({
        type: 'ok',
        text: `Akses admin untuk ${target.email} telah dicabut.`,
      });
      showToast(`Akses admin ${target.email} dicabut.`);
    } catch (err) {
      setAdminManageStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mencabut akses admin.',
      });
    } finally {
      setAdminManageBusy(false);
    }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      saveAdminSettingsToStorage(settings);
      await saveStoreSettingsDb(settings);
      showToast('Pengaturan toko berhasil disimpan.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Pengaturan tersimpan secara lokal.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateAdminSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);
    setUpdatingSecurity(true);
    try {
      if (supabase && user && adminName.trim()) {
        await supabase
          .from('profiles')
          .update({ customer_name: adminName.trim() })
          .eq('id', user.id);
        await refreshProfile();
      }

      if (newPassword || confirmPassword) {
        const check = validatePasswordChange(newPassword, confirmPassword);
        if (check.valid === false) {
          setPasswordStatus({ type: 'err', text: check.error });
          setUpdatingSecurity(false);
          return;
        }
        if (!supabase) {
          setPasswordStatus({
            type: 'err',
            text: 'Supabase belum aktif untuk mengubah kata sandi.',
          });
          setUpdatingSecurity(false);
          return;
        }
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) {
          setPasswordStatus({ type: 'err', text: error.message });
          setUpdatingSecurity(false);
          return;
        }
        setNewPassword('');
        setConfirmPassword('');
      }

      setPasswordStatus({
        type: 'ok',
        text: 'Profil admin & pengaturan keamanan berhasil diperbarui.',
      });
      showToast('Keamanan akun admin diperbarui.');
    } catch (err) {
      setPasswordStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui akun admin.',
      });
    } finally {
      setUpdatingSecurity(false);
    }
  };

  const addBannerSlide = () => {
    const nextSlide: StoreBannerSlide = {
      id: `banner-${Date.now()}`,
      title: 'KOLEKSI TERBARU',
      subtitle: 'Deskripsi singkat banner promosi.',
      ctaLabel: 'Lihat Produk',
      imageUrl: '',
      isActive: true,
    };
    setSettings((prev) => ({
      ...prev,
      storefront: { ...prev.storefront, banners: [...prev.storefront.banners, nextSlide] },
    }));
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Pengaturan Toko &amp; Admin
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Kelola identitas storefront, konfigurasi order &amp; kurir, aturan stok produk, serta keamanan admin.
          </p>
        </div>

        {activeTab !== 'security' && (
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveSettings}
            className="h-10 px-5 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:bg-primary-container disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Category Tabs */}
        <aside className="lg:col-span-4 bg-surface-white rounded-2xl border border-border-subtle/60 shadow-xs p-2.5 flex flex-col gap-1">
          {SETTINGS_TABS.map(({ id, label, description, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full text-left p-3.5 rounded-xl flex items-start gap-3 transition-colors ${
                  isActive
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'hover:bg-surface-container-low text-on-surface'
                }`}
              >
                <Icon
                  className={`w-4 h-4 mt-0.5 shrink-0 ${isActive ? 'text-volt-accent' : 'text-on-surface-variant'}`}
                />
                <div className="min-w-0">
                  <span className="font-display text-xs font-bold uppercase tracking-wider block">
                    {label}
                  </span>
                  <span
                    className={`text-[11px] block mt-0.5 ${
                      isActive ? 'text-white/75' : 'text-on-surface-variant'
                    }`}
                  >
                    {description}
                  </span>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Right Content Panel */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {/* TAB 1: STOREFRONT_APPEARANCE */}
          {activeTab === 'storefront' && (
            <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-6">
              <div>
                <h2 className="font-display text-base font-bold text-on-surface">
                  1. Identitas Toko &amp; Kontak Resmi
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-3">
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Nama Toko
                    </label>
                    <input
                      type="text"
                      value={settings.storefront.storeName}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          storefront: { ...prev.storefront, storeName: e.target.value },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      WhatsApp CS
                    </label>
                    <input
                      type="text"
                      value={settings.storefront.whatsappCs}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          storefront: { ...prev.storefront, whatsappCs: e.target.value },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Tagline Toko
                    </label>
                    <input
                      type="text"
                      value={settings.storefront.tagline}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          storefront: { ...prev.storefront, tagline: e.target.value },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      URL Logo
                    </label>
                    <input
                      type="text"
                      value={settings.storefront.logoUrl}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          storefront: { ...prev.storefront, logoUrl: e.target.value },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      URL Favicon
                    </label>
                    <input
                      type="text"
                      value={settings.storefront.faviconUrl}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          storefront: { ...prev.storefront, faviconUrl: e.target.value },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Instagram
                    </label>
                    <input
                      type="text"
                      value={settings.storefront.instagramHandle}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          storefront: { ...prev.storefront, instagramHandle: e.target.value },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      TikTok
                    </label>
                    <input
                      type="text"
                      value={settings.storefront.tiktokHandle}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          storefront: { ...prev.storefront, tiktokHandle: e.target.value },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
                    />
                  </div>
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
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Banner
                  </button>
                </div>

                <div className="flex flex-col gap-3">
                  {settings.storefront.banners.map((banner, idx) => (
                    <div
                      key={banner.id}
                      className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-text-muted">
                          BANNER #{idx + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 text-xs font-semibold">
                            <input
                              type="checkbox"
                              checked={banner.isActive}
                              onChange={(e) =>
                                setSettings((prev) => ({
                                  ...prev,
                                  storefront: {
                                    ...prev.storefront,
                                    banners: prev.storefront.banners.map((b) =>
                                      b.id === banner.id ? { ...b, isActive: e.target.checked } : b
                                    ),
                                  },
                                }))
                              }
                            />
                            Aktif
                          </label>
                          {settings.storefront.banners.length > 1 && (
                            <button
                              type="button"
                              aria-label="Hapus banner"
                              onClick={() =>
                                setSettings((prev) => ({
                                  ...prev,
                                  storefront: {
                                    ...prev.storefront,
                                    banners: prev.storefront.banners.filter(
                                      (b) => b.id !== banner.id
                                    ),
                                  },
                                }))
                              }
                              className="text-crimson-danger p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={banner.title}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              storefront: {
                                ...prev.storefront,
                                banners: prev.storefront.banners.map((b) =>
                                  b.id === banner.id ? { ...b, title: e.target.value } : b
                                ),
                              },
                            }))
                          }
                          placeholder="Judul Banner"
                          className="h-9 px-3 rounded-lg bg-surface-white border border-border-subtle text-xs font-semibold"
                        />
                        <input
                          type="text"
                          value={banner.ctaLabel}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              storefront: {
                                ...prev.storefront,
                                banners: prev.storefront.banners.map((b) =>
                                  b.id === banner.id ? { ...b, ctaLabel: e.target.value } : b
                                ),
                              },
                            }))
                          }
                          placeholder="Teks Tombol CTA"
                          className="h-9 px-3 rounded-lg bg-surface-white border border-border-subtle text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        value={banner.subtitle}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            storefront: {
                              ...prev.storefront,
                              banners: prev.storefront.banners.map((b) =>
                                b.id === banner.id ? { ...b, subtitle: e.target.value } : b
                              ),
                            },
                          }))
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
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Aksen Tema
                    </label>
                    <select
                      value={settings.storefront.themeAccent}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          storefront: {
                            ...prev.storefront,
                            themeAccent: e.target.value as 'obsidian' | 'emerald' | 'volt',
                          },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
                    >
                      <option value="obsidian">Obsidian Minimal (Default)</option>
                      <option value="emerald">Emerald Street</option>
                      <option value="volt">Volt Neon Accent</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Tata Letak Katalog
                    </label>
                    <select
                      value={settings.storefront.layoutMode}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          storefront: {
                            ...prev.storefront,
                            layoutMode: e.target.value as StoreLayoutMode,
                          },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
                    >
                      <option value="editorial">Editorial Lookbook</option>
                      <option value="compact">Grid Katalog Padat</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Status Operasional
                    </label>
                    <select
                      value={settings.storefront.operationalStatus}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          storefront: {
                            ...prev.storefront,
                            operationalStatus: e.target.value as StoreOperationalStatus,
                          },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm font-semibold"
                    >
                      <option value="open">Buka (Normal)</option>
                      <option value="closed">Tutup Sementara</option>
                      <option value="maintenance">Mode Maintenance</option>
                    </select>
                  </div>
                </div>
                {settings.storefront.operationalStatus !== 'open' && (
                  <input
                    type="text"
                    value={settings.storefront.maintenanceMessage}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        storefront: { ...prev.storefront, maintenanceMessage: e.target.value },
                      }))
                    }
                    placeholder="Pesan banner untuk pengunjung saat toko tutup/maintenance"
                    className="w-full h-10 px-3 mt-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs"
                  />
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ORDER_MANAGEMENT_CONFIG */}
          {activeTab === 'orders' && (
            <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-6">
              <div>
                <h2 className="font-display text-base font-bold text-on-surface mb-3">
                  1. Metode Pembayaran Aktif
                </h2>
                <div className="flex flex-col gap-2.5">
                  {settings.orders.paymentMethods.map((pm) => (
                    <div
                      key={pm.id}
                      className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <span className="font-display text-sm font-bold text-on-surface block">
                          {pm.label}
                        </span>
                        <span className="text-xs text-on-surface-variant">{pm.note}</span>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pm.enabled}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              orders: {
                                ...prev.orders,
                                paymentMethods: prev.orders.paymentMethods.map((item) =>
                                  item.id === pm.id ? { ...item, enabled: e.target.checked } : item
                                ),
                              },
                            }))
                          }
                          className="w-4 h-4 accent-primary"
                        />
                        {pm.enabled ? 'Aktif' : 'Nonaktif'}
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-5 border-t border-border-subtle/60">
                <h2 className="font-display text-base font-bold text-on-surface mb-3">
                  2. Kurir, Tarif, &amp; Batas Gratis Ongkir
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Tarif Reguler (IDR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={settings.orders.regulerCost}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          orders: { ...prev.orders, regulerCost: Number(e.target.value) },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Tarif Instant (IDR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={settings.orders.instantCost}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          orders: { ...prev.orders, instantCost: Number(e.target.value) },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Min. Gratis Ongkir (IDR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={settings.orders.freeShippingMinSubtotal}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          orders: {
                            ...prev.orders,
                            freeShippingMinSubtotal: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-border-subtle/60">
                <h2 className="font-display text-base font-bold text-on-surface mb-3">
                  3. Otomatisasi Alur Status Pesanan
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Batas Waktu Pembayaran (Menit)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={1440}
                      value={settings.orders.paymentDeadlineMinutes}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          orders: {
                            ...prev.orders,
                            paymentDeadlineMinutes: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Auto-Complete Setelah Dikirim (Hari)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={settings.orders.autoCompleteDays}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          orders: { ...prev.orders, autoCompleteDays: Number(e.target.value) },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold mt-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.orders.autoCancelUnpaid}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        orders: { ...prev.orders, autoCancelUnpaid: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-primary"
                  />
                  Otomatis batalkan &amp; kembalikan stok jika melewati batas pembayaran tanpa bukti transfer
                </label>
              </div>
            </div>
          )}

          {/* TAB 3: PRODUCT_MANAGEMENT_CONFIG */}
          {activeTab === 'products' && (
            <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-6">
              <div>
                <h2 className="font-display text-base font-bold text-on-surface mb-3">
                  1. Kategori, Ukuran, &amp; Varian Global
                </h2>
                <div className="flex flex-wrap gap-2 mb-4">
                  {ALL_CATEGORIES.map((cat) => {
                    const active = settings.products.activeCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            products: {
                              ...prev.products,
                              activeCategories: active
                                ? prev.products.activeCategories.filter((c) => c !== cat)
                                : [...prev.products.activeCategories, cat],
                            },
                          }))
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
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Ukuran Global Tersedia
                    </label>
                    <div className="flex gap-2">
                      {ALL_SIZES.map((sz) => {
                        const active = settings.products.defaultSizes.includes(sz);
                        return (
                          <button
                            key={sz}
                            type="button"
                            onClick={() =>
                              setSettings((prev) => ({
                                ...prev,
                                products: {
                                  ...prev.products,
                                  defaultSizes: active
                                    ? prev.products.defaultSizes.filter((s) => s !== sz)
                                    : [...prev.products.defaultSizes, sz],
                                },
                              }))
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
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Varian Warna Default
                    </label>
                    <input
                      type="text"
                      value={settings.products.defaultColors}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          products: { ...prev.products, defaultColors: e.target.value },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-border-subtle/60">
                <h2 className="font-display text-base font-bold text-on-surface mb-3">
                  2. Ambang Batas Peringatan Stok Menipis &amp; Aturan Visibilitas
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Batas Peringatan Stok Menipis (Unit)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={settings.products.lowStockThreshold}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          products: {
                            ...prev.products,
                            lowStockThreshold: Math.max(1, Number(e.target.value)),
                          },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                      Batas Pembelian Maksimal / Item
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={settings.products.maxQtyPerItem}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          products: {
                            ...prev.products,
                            maxQtyPerItem: Math.max(1, Number(e.target.value)),
                          },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 text-xs sm:text-sm font-semibold">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.products.hideOutOfStock}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          products: { ...prev.products, hideOutOfStock: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-primary"
                    />
                    Sembunyikan produk dengan seluruh varian stok 0 (Habis) dari katalog publik
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.products.allowPreOrder}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          products: { ...prev.products, allowPreOrder: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-primary"
                    />
                    Izinkan opsi Pre-Order saat stok varian habis
                  </label>
                </div>

                <div className="mt-4 pt-4 border-t border-border-subtle/60 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setSettings(DEFAULT_ADMIN_SETTINGS);
                      showToast('Konfigurasi direset ke nilai default (belum disimpan).');
                    }}
                    className="text-xs font-semibold text-text-muted hover:text-on-surface underline"
                  >
                    Reset ke Pengaturan Awal
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: ADMIN_ACCOUNT_AND_SECURITY */}
          {activeTab === 'security' && (
            <div className="flex flex-col gap-5">
              <form
                onSubmit={handleUpdateAdminSecurity}
                className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-5"
              >
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-border-subtle/60">
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="w-4 h-4 text-on-surface" />
                    <h2 className="font-display text-base font-bold text-on-surface">
                      Profil Admin &amp; Keamanan Akun
                    </h2>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-primary text-volt-accent font-mono text-[10px] font-bold uppercase inline-flex items-center gap-1.5">
                    {isOwner && <Crown className="w-3 h-3" />}
                    {isOwner ? 'Role: OWNER (SUPER ADMIN)' : 'Role: ADMIN'}
                  </span>
                </div>

              {passwordStatus && (
                <div
                  className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    passwordStatus.type === 'ok'
                      ? 'bg-emerald-primary/10 text-emerald-primary border border-emerald-primary/25'
                      : 'bg-crimson-danger/10 text-crimson-danger border border-crimson-danger/25'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{passwordStatus.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                    Nama Admin
                  </label>
                  <input
                    type="text"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                    Email Admin (Read-Only)
                  </label>
                  <input
                    type="email"
                    readOnly
                    value={user?.email || profile?.email || ''}
                    className="w-full h-10 px-3 rounded-xl bg-surface-container border border-border-subtle text-sm text-text-muted"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                    Kata Sandi Baru (Opsional)
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
                    Konfirmasi Kata Sandi Baru
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
                  />
                </div>
              </div>

                <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface-variant flex flex-col gap-1.5">
                  <span className="font-display font-bold text-on-surface">
                    Kontrol Akses Peran (RBAC)
                  </span>
                  <span>
                    - Owner (Super Admin): Kontrol penuh termasuk menambah atau mencabut hak akses akun Admin.
                  </span>
                  <span>
                    - Admin: Akses penuh ke `/admin/*`, verifikasi pembayaran, ubah status order, CRUD produk, promo, &amp; konfigurasi toko.
                  </span>
                  <span>
                    - Customer: Terbatas pada storefront, keranjang, checkout, alamat pengiriman, dan riwayat pesanan pribadi (dilindungi `AdminRoute` &amp; Supabase RLS).
                  </span>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={updatingSecurity}
                    className="h-11 px-5 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container disabled:opacity-60"
                  >
                    {updatingSecurity ? 'Memperbarui...' : 'Simpan Profil & Keamanan'}
                  </button>
                </div>
              </form>

              {/* Owner-Only Admin Account Management */}
              <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border-subtle/60">
                  <div className="flex items-center gap-2.5">
                    <Crown className="w-4 h-4 text-on-surface" />
                    <div>
                      <h2 className="font-display text-base font-bold text-on-surface">
                        Manajemen Akun Admin
                      </h2>
                      <p className="text-xs text-on-surface-variant">
                        Kelola daftar pengguna yang memiliki hak akses dashboard admin.
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-surface-container font-mono text-[10px] font-bold uppercase text-text-muted">
                    Khusus Owner
                  </span>
                </div>

                {!isOwner ? (
                  <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface-variant flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-on-surface shrink-0 mt-0.5" />
                    <span>
                      Hanya akun <strong>Owner (Super Admin)</strong> yang dapat menambahkan atau mencabut akses akun Admin.
                    </span>
                  </div>
                ) : (
                  <>
                    {adminManageStatus && (
                      <div
                        className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                          adminManageStatus.type === 'ok'
                            ? 'bg-emerald-primary/10 text-emerald-primary border border-emerald-primary/25'
                            : 'bg-crimson-danger/10 text-crimson-danger border border-crimson-danger/25'
                        }`}
                      >
                        {adminManageStatus.type === 'ok' ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <AlertCircle className="w-4 h-4 shrink-0" />
                        )}
                        <span>{adminManageStatus.text}</span>
                      </div>
                    )}

                    <form
                      onSubmit={handleAddAdminAccount}
                      className="flex flex-col sm:flex-row gap-2.5"
                    >
                      <input
                        type="email"
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        disabled={adminManageBusy}
                        placeholder="Masukkan email akun terdaftar (misal: staf@email.com)"
                        className="flex-1 h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm focus:outline-none focus:border-on-surface"
                      />
                      <button
                        type="submit"
                        disabled={adminManageBusy}
                        className="h-11 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container disabled:opacity-60 inline-flex items-center justify-center gap-2 shrink-0"
                      >
                        <UserPlus className="w-4 h-4" />
                        {adminManageBusy ? 'Memproses...' : 'Tambah Admin'}
                      </button>
                    </form>
                    <p className="text-[11px] text-text-muted -mt-2">
                      Catatan: Pengguna harus sudah mendaftar/login minimal satu kali di UrbanStore sebelum dipromosikan menjadi Admin.
                    </p>

                    <div className="flex flex-col gap-2.5">
                      {loadingAdmins ? (
                        <div className="py-6 text-center text-xs text-text-muted">
                          Memuat daftar admin...
                        </div>
                      ) : adminAccounts.length === 0 ? (
                        <div className="py-6 text-center text-xs text-text-muted bg-surface-container-low rounded-xl border border-border-subtle">
                          Belum ada data admin ditemukan. Pastikan migrasi SQL Owner sudah dijalankan.
                        </div>
                      ) : (
                        adminAccounts.map((acc) => {
                          const isSelf = acc.id === user?.id;
                          const isConfirming = confirmRemoveId === acc.id;
                          return (
                            <div
                              key={acc.id}
                              className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center font-display text-xs font-bold text-on-surface uppercase shrink-0">
                                  {(acc.customerName || acc.email).slice(0, 2)}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-display text-sm font-bold text-on-surface truncate">
                                      {acc.customerName || acc.email}
                                    </span>
                                    {acc.isOwner ? (
                                      <span className="px-2 py-0.5 rounded-full bg-primary text-volt-accent font-mono text-[10px] font-bold uppercase inline-flex items-center gap-1">
                                        <Crown className="w-2.5 h-2.5" />
                                        Owner
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface font-mono text-[10px] font-bold uppercase">
                                        Admin
                                      </span>
                                    )}
                                    {isSelf && (
                                      <span className="font-mono text-[10px] text-text-muted">
                                        (Akun Anda)
                                      </span>
                                    )}
                                  </div>
                                  <span className="font-mono text-xs text-on-surface-variant block truncate">
                                    {acc.email}
                                  </span>
                                </div>
                              </div>

                              {!acc.isOwner && !isSelf && (
                                <div className="flex items-center gap-2">
                                  {isConfirming ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={adminManageBusy}
                                        onClick={() => handleRemoveAdminAccount(acc)}
                                        className="h-8 px-3 rounded-lg bg-crimson-danger text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                                      >
                                        Ya, Cabut
                                      </button>
                                      <button
                                        type="button"
                                        disabled={adminManageBusy}
                                        onClick={() => setConfirmRemoveId(null)}
                                        className="h-8 px-3 rounded-lg border border-border-strong text-xs font-semibold text-on-surface hover:bg-surface-container"
                                      >
                                        Batal
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={adminManageBusy}
                                      onClick={() => setConfirmRemoveId(acc.id)}
                                      className="h-8 px-3 rounded-lg border border-crimson-danger/30 text-crimson-danger text-xs font-semibold hover:bg-crimson-danger/10 inline-flex items-center gap-1.5"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Hapus Admin
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
