import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { validateBuyerProfileInput } from '../utils/checkout';

export function AddressSettingsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { buyerProfile, saveBuyerProfile, showToast } = useStore();

  const [customerName, setCustomerName] = useState(buyerProfile?.customerName || '');
  const [phone, setPhone] = useState(buyerProfile?.phone || '');
  const [email, setEmail] = useState(buyerProfile?.email || user?.email || '');
  const [address, setAddress] = useState(buyerProfile?.address || '');
  const [province, setProvince] = useState(buyerProfile?.province || '');
  const [city, setCity] = useState(buyerProfile?.city || '');
  const [district, setDistrict] = useState(buyerProfile?.district || '');
  const [postalCode, setPostalCode] = useState(buyerProfile?.postalCode || '');
  const [notes, setNotes] = useState(buyerProfile?.notes || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    setCustomerName(buyerProfile?.customerName || '');
    setPhone(buyerProfile?.phone || '');
    setEmail(buyerProfile?.email || user?.email || '');
    setAddress(buyerProfile?.address || '');
    setProvince(buyerProfile?.province || '');
    setCity(buyerProfile?.city || '');
    setDistrict(buyerProfile?.district || '');
    setPostalCode(buyerProfile?.postalCode || '');
    setNotes(buyerProfile?.notes || '');
  }, [buyerProfile, user?.email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedBanner(false);

    const result = validateBuyerProfileInput({
      customerName,
      phone,
      email,
      address,
      province,
      city,
      district,
      postalCode,
    });

    if (result.valid === false) {
      setError(result.error);
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await saveBuyerProfile({
        ...result.profile,
        notes: notes.trim() || undefined,
      });
      setSavedBanner(true);
      showToast('Alamat pengiriman default berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan alamat.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <div className="max-w-2xl mx-auto flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/settings')}
            aria-label="Kembali ke Pengaturan"
            className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
              Alamat Pengiriman Default
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Digunakan otomatis saat Anda melanjutkan ke halaman Checkout.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-surface-white rounded-2xl p-5 sm:p-7 border border-border-subtle/60 shadow-xs flex flex-col gap-4"
        >
          <div className="flex items-center gap-2 text-on-surface pb-2 border-b border-border-subtle/60">
            <MapPin className="w-4 h-4" />
            <span className="font-display text-sm font-bold uppercase tracking-wider">
              Detail Penerima & Wilayah
            </span>
          </div>

          {savedBanner && (
            <div className="p-3.5 rounded-xl bg-emerald-primary/10 border border-emerald-primary/25 text-emerald-primary text-xs font-semibold flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Alamat pengiriman tersimpan ke profil akun Anda.
              </span>
              <Link to="/checkout" className="underline font-bold shrink-0">
                Ke Checkout →
              </Link>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-crimson-danger/10 border border-crimson-danger/30 text-crimson-danger text-xs font-semibold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5">
                Nama Penerima
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nama lengkap penerima"
                className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5">
                WhatsApp / Telepon
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5">
              Email Invoice (Opsional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5">
                Provinsi
              </label>
              <input
                type="text"
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                placeholder="DKI Jakarta"
                className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5">
                Kota / Kabupaten
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Jakarta Selatan"
                className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5">
                Kecamatan
              </label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="Kebayoran Baru"
                className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5">
                Kode Pos
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={5}
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="12190"
                className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5">
              Alamat Lengkap
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Nama jalan, nomor rumah, gedung/apartemen, patokan"
              className="w-full p-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface resize-none"
            />
          </div>

          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5">
              Catatan Kurir Default (Opsional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Titip satpam / hubungi via WA"
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface"
            />
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-12 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container transition-colors disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Alamat Default'}
            </button>
            <Link
              to="/settings"
              className="h-12 px-5 rounded-xl border border-border-subtle font-display text-xs font-bold uppercase tracking-wider text-on-surface inline-flex items-center justify-center hover:bg-surface-container-low"
            >
              Batal
            </Link>
          </div>
        </form>
      </div>
    </section>
  );
}
