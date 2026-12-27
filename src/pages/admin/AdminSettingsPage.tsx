import { useEffect, useRef, useState } from 'react';
import { Package, Palette, Save, ShieldCheck, ShoppingBag } from 'lucide-react';
import { AdminSecurityTab } from '../../components/admin/settings/AdminSecurityTab';
import { OrderShippingSettingsTab } from '../../components/admin/settings/OrderShippingSettingsTab';
import { ProductStockSettingsTab } from '../../components/admin/settings/ProductStockSettingsTab';
import { StorefrontSettingsTab } from '../../components/admin/settings/StorefrontSettingsTab';
import { SeoHead } from '../../components/SeoHead';
import { useStore } from '../../context/StoreContext';
import { fetchStoreSettingsDb, saveStoreSettingsDb } from '../../services/supabaseApi';
import {
  AdminStoreSettings,
  DEFAULT_ADMIN_SETTINGS,
  loadAdminSettingsFromStorage,
  mergeAdminSettings,
  saveAdminSettingsToStorage,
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

export function AdminSettingsPage() {
  const { showToast, refreshStoreSettings } = useStore();
  const [activeTab, setActiveTab] = useState<SettingsTabId>('storefront');
  const [settings, setSettings] = useState<AdminStoreSettings>(() => loadAdminSettingsFromStorage());
  const [saving, setSaving] = useState(false);
  const hasEditedRef = useRef(false);
  const tabButtonRefs = useRef<Record<SettingsTabId, HTMLButtonElement | null>>({
    storefront: null,
    orders: null,
    products: null,
    security: null,
  });

  useEffect(() => {
    let mounted = true;
    fetchStoreSettingsDb()
      .then((remote) => {
        if (!mounted || !remote || hasEditedRef.current) return;
        const merged = mergeAdminSettings(remote as Partial<AdminStoreSettings>);
        setSettings(merged);
        saveAdminSettingsToStorage(merged);
      })
      .catch(() => {
        // Keep local fallback settings on transient network error
      });
    return () => {
      mounted = false;
    };
  }, []);

  const updateSettings = (updater: (prev: AdminStoreSettings) => AdminStoreSettings) => {
    hasEditedRef.current = true;
    setSettings(updater);
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      saveAdminSettingsToStorage(settings);
      await saveStoreSettingsDb(settings);
      await refreshStoreSettings();
      showToast('Pengaturan toko berhasil disimpan.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Pengaturan tersimpan secara lokal.');
    } finally {
      setSaving(false);
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = -1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % SETTINGS_TABS.length;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = SETTINGS_TABS.length - 1;
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      const targetTab = SETTINGS_TABS[nextIdx].id;
      setActiveTab(targetTab);
      tabButtonRefs.current[targetTab]?.focus();
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <SeoHead title="Pengaturan Toko & Admin — Admin OerbanStore" noindex />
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
            <Save className="w-4 h-4" aria-hidden="true" />
            {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          role="tablist"
          aria-label="Kategori Pengaturan Toko dan Admin"
          aria-orientation="vertical"
          className="lg:col-span-4 bg-surface-white rounded-2xl border border-border-subtle/60 shadow-xs p-2.5 flex flex-col gap-1"
        >
          {SETTINGS_TABS.map(({ id, label, description, Icon }, idx) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabButtonRefs.current[id] = el;
                }}
                type="button"
                role="tab"
                id={`settings-tab-${id}`}
                aria-selected={isActive}
                aria-controls={`settings-panel-${id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveTab(id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`w-full text-left p-3.5 rounded-xl flex items-start gap-3 transition-colors ${
                  isActive
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'hover:bg-surface-container-low text-on-surface'
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    isActive ? 'text-volt-accent' : 'text-on-surface-variant'
                  }`}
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
        </div>

        <div
          role="tabpanel"
          id={`settings-panel-${activeTab}`}
          aria-labelledby={`settings-tab-${activeTab}`}
          className="lg:col-span-8 flex flex-col gap-5"
        >
          {activeTab === 'storefront' && (
            <StorefrontSettingsTab
              value={settings.storefront}
              onChange={(storefront) => updateSettings((prev) => ({ ...prev, storefront }))}
            />
          )}

          {activeTab === 'orders' && (
            <OrderShippingSettingsTab
              value={settings.orders}
              onChange={(orders) => updateSettings((prev) => ({ ...prev, orders }))}
            />
          )}

          {activeTab === 'products' && (
            <ProductStockSettingsTab
              value={settings.products}
              onChange={(products) => updateSettings((prev) => ({ ...prev, products }))}
              onResetDefaults={() => {
                hasEditedRef.current = true;
                setSettings(DEFAULT_ADMIN_SETTINGS);
                showToast('Konfigurasi direset ke nilai default (belum disimpan).');
              }}
            />
          )}

          {activeTab === 'security' && <AdminSecurityTab />}
        </div>
      </div>
    </div>
  );
}
