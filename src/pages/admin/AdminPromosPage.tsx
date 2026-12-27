import { useEffect, useState } from 'react';
import { Plus, RefreshCw, Tag, Trash2 } from 'lucide-react';
import { SeoHead } from '../../components/SeoHead';
import { useStore } from '../../context/StoreContext';
import { formatIDR } from '../../data/catalog';
import {
  deletePromoCodeAdmin,
  fetchPromoCodesAdmin,
  upsertPromoCodeAdmin,
} from '../../services/supabaseApi';
import { PromoCodeRecord } from '../../types';

export function AdminPromosPage() {
  const { showToast } = useStore();
  const [promos, setPromos] = useState<PromoCodeRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [code, setCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState<number>(10);
  const [minSubtotal, setMinSubtotal] = useState<number>(300000);
  const [saving, setSaving] = useState(false);

  const loadPromos = async () => {
    setLoading(true);
    try {
      const data = await fetchPromoCodesAdmin();
      setPromos(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPromos();
  }, []);

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = code.trim().toUpperCase();
    if (!normalized) {
      showToast('Kode promo wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      await upsertPromoCodeAdmin({
        code: normalized,
        discountPercent,
        minSubtotal,
        isActive: true,
      });
      setCode('');
      await loadPromos();
      showToast(`Kode promo ${normalized} berhasil disimpan.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan kode promo.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (promo: PromoCodeRecord) => {
    try {
      await upsertPromoCodeAdmin({ ...promo, isActive: !promo.isActive });
      await loadPromos();
      showToast(`Promo ${promo.code} ${!promo.isActive ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status promo.');
    }
  };

  const handleDelete = async (promoCode: string) => {
    if (!window.confirm(`Hapus kode promo "${promoCode}"?`)) return;
    try {
      await deletePromoCodeAdmin(promoCode);
      setPromos((prev) => prev.filter((p) => p.code !== promoCode));
      showToast(`Kode promo ${promoCode} dihapus.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus promo.');
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <SeoHead title="Kelola Kode Promo — Admin OerbanStore" noindex />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Manajemen Kode Promo
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Buat voucher diskon persentase dengan syarat minimal belanja.
          </p>
        </div>

        <button
          type="button"
          onClick={loadPromos}
          disabled={loading}
          className="h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-container"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Form Tambah Promo */}
      <form
        onSubmit={handleCreatePromo}
        className="bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-xs grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label
            htmlFor="promo-code"
            className="text-[11px] font-semibold uppercase text-text-muted block mb-1.5"
          >
            Kode Promo
          </label>
          <input
            id="promo-code"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="OERBAN15"
            className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm uppercase"
          />
        </div>

        <div>
          <label
            htmlFor="promo-discount"
            className="text-[11px] font-semibold uppercase text-text-muted block mb-1.5"
          >
            Diskon (%)
          </label>
          <input
            id="promo-discount"
            type="number"
            min={1}
            max={90}
            value={discountPercent}
            onChange={(e) => setDiscountPercent(Number(e.target.value))}
            className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
          />
        </div>

        <div>
          <label
            htmlFor="promo-min-subtotal"
            className="text-[11px] font-semibold uppercase text-text-muted block mb-1.5"
          >
            Min. Belanja (IDR)
          </label>
          <input
            id="promo-min-subtotal"
            type="number"
            min={0}
            step={50000}
            value={minSubtotal}
            onChange={(e) => setMinSubtotal(Number(e.target.value))}
            className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="h-11 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Simpan Promo
        </button>
      </form>

      {/* Daftar Promo */}
      <div className="bg-surface-white rounded-2xl border border-border-subtle/60 shadow-xs divide-y divide-border-subtle/60">
        {promos.length === 0 ? (
          <div className="p-8 text-center text-sm text-on-surface-variant">
            {loading ? 'Memuat promo...' : 'Belum ada kode promo terdaftar.'}
          </div>
        ) : (
          promos.map((promo) => (
            <div
              key={promo.code}
              className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-mono text-base font-bold text-on-surface block">
                    {promo.code}
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    Diskon {promo.discountPercent}% · Min. belanja {formatIDR(promo.minSubtotal)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleActive(promo)}
                  className={`h-9 px-3.5 rounded-xl text-xs font-bold transition-colors ${
                    promo.isActive
                      ? 'bg-emerald-primary/15 text-emerald-primary'
                      : 'bg-surface-container text-text-muted'
                  }`}
                >
                  {promo.isActive ? 'Aktif' : 'Nonaktif'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(promo.code)}
                  aria-label={`Hapus ${promo.code}`}
                  className="h-9 w-9 rounded-xl border border-crimson-danger/40 text-crimson-danger hover:bg-crimson-danger/5 inline-flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
