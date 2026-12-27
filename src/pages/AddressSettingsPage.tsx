import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  MapPin,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { IndonesianRegionFields } from '../components/IndonesianRegionFields';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { SavedAddress } from '../types';
import { validateBuyerProfileInput } from '../utils/checkout';

const LABEL_SUGGESTIONS = ['Rumah', 'Kantor', 'Kos', 'Studio'];

export function AddressSettingsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    savedAddresses,
    saveAddress,
    deleteAddress,
    setDefaultAddress,
    showToast,
  } = useStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(savedAddresses.length === 0);

  const [label, setLabel] = useState('Rumah');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [address, setAddress] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [notes, setNotes] = useState('');
  const [isDefault, setIsDefault] = useState(savedAddresses.length === 0);
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<
    'customerName' | 'phone' | 'email' | 'address' | null
  >(null);
  const [saving, setSaving] = useState(false);

  const errorRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const addressInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!error) return;
    if (invalidField === 'customerName') {
      nameInputRef.current?.focus();
    } else if (invalidField === 'phone') {
      phoneInputRef.current?.focus();
    } else if (invalidField === 'email') {
      emailInputRef.current?.focus();
    } else if (invalidField === 'address') {
      addressInputRef.current?.focus();
    } else {
      errorRef.current?.focus();
    }
  }, [error, invalidField]);

  const openCreateForm = () => {
    setEditingId(null);
    setLabel('Rumah');
    setCustomerName('');
    setPhone('');
    setEmail(user?.email || '');
    setAddress('');
    setProvince('');
    setCity('');
    setDistrict('');
    setPostalCode('');
    setNotes('');
    setIsDefault(savedAddresses.length === 0);
    setError(null);
    setInvalidField(null);
    setShowForm(true);
  };

  const openEditForm = (item: SavedAddress) => {
    setEditingId(item.id);
    setLabel(item.label || 'Rumah');
    setCustomerName(item.customerName);
    setPhone(item.phone);
    setEmail(item.email || user?.email || '');
    setAddress(item.address);
    setProvince(item.province);
    setCity(item.city);
    setDistrict(item.district);
    setPostalCode(item.postalCode);
    setNotes(item.notes || '');
    setIsDefault(item.isDefault);
    setError(null);
    setInvalidField(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      if (!customerName.trim()) {
        setInvalidField('customerName');
      } else if (!phone.trim() || result.error.includes('WhatsApp')) {
        setInvalidField('phone');
      } else if (result.error.includes('email')) {
        setInvalidField('email');
      } else if (!address.trim()) {
        setInvalidField('address');
      } else {
        setInvalidField(null);
      }
      setError(result.error);
      return;
    }

    setError(null);
    setInvalidField(null);
    setSaving(true);
    try {
      await saveAddress({
        id: editingId || undefined,
        label: label.trim() || 'Alamat Pengiriman',
        ...result.profile,
        notes: notes.trim() || undefined,
        isDefault,
      });
      showToast(editingId ? 'Alamat berhasil diperbarui.' : 'Alamat baru berhasil ditambahkan.');
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan alamat.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead title="Kelola Alamat Pengiriman — OerbanStore" noindex />
      <div className="max-w-3xl mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
                Daftar Alamat Pengiriman ({savedAddresses.length})
              </h1>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Simpan banyak alamat dan pilih satu alamat utama yang otomatis dipakai saat checkout.
              </p>
            </div>
          </div>

          {!showForm && (
            <button
              type="button"
              onClick={openCreateForm}
              className="h-10 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-primary-container shrink-0"
            >
              <Plus className="w-4 h-4" />
              Tambah Alamat
            </button>
          )}
        </div>

        {/* Address List */}
        {savedAddresses.length > 0 && (
          <div className="flex flex-col gap-3">
            {savedAddresses.map((item) => (
              <div
                key={item.id}
                className={`bg-surface-white rounded-2xl p-5 border shadow-xs flex flex-col gap-3 transition-colors ${
                  item.isDefault
                    ? 'border-emerald-primary/50 ring-1 ring-emerald-primary/20'
                    : 'border-border-subtle/70'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-surface-container font-display text-xs font-bold text-on-surface">
                      {item.label}
                    </span>
                    {item.isDefault && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-primary/15 text-emerald-primary font-display text-[11px] font-bold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Alamat Utama (Default)
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!item.isDefault && (
                      <button
                        type="button"
                        onClick={() => setDefaultAddress(item.id)}
                        className="h-8 px-3 rounded-lg border border-emerald-primary/40 text-emerald-primary font-display text-[11px] font-bold inline-flex items-center gap-1 hover:bg-emerald-primary/5"
                      >
                        <Star className="w-3 h-3" />
                        Jadikan Utama
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      className="h-8 px-3 rounded-lg border border-border-subtle font-display text-[11px] font-bold text-on-surface hover:bg-surface-container inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3 h-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Hapus alamat "${item.label}"?`)) {
                          deleteAddress(item.id);
                        }
                      }}
                      aria-label={`Hapus alamat ${item.label}`}
                      className="h-8 w-8 rounded-lg border border-crimson-danger/40 text-crimson-danger hover:bg-crimson-danger/5 inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                  <div className="font-bold text-on-surface">
                    {item.customerName} · {item.phone}
                  </div>
                  <div>
                    {item.address}, Kec. {item.district}, {item.city}, {item.province}{' '}
                    {item.postalCode}
                  </div>
                  {item.notes && (
                    <div className="text-xs text-text-muted mt-0.5">Catatan: {item.notes}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Create / Edit Address Form */}
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="bg-surface-white rounded-2xl p-5 sm:p-7 border border-border-subtle/60 shadow-xs flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-subtle/60">
              <div className="flex items-center gap-2 text-on-surface">
                <MapPin className="w-4 h-4" />
                <span className="font-display text-sm font-bold uppercase tracking-wider">
                  {editingId ? 'Edit Alamat Pengiriman' : 'Tambah Alamat Pengiriman Baru'}
                </span>
              </div>
              {savedAddresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                  className="text-xs font-semibold text-text-muted hover:text-on-surface"
                >
                  Tutup
                </button>
              )}
            </div>

            {error && (
              <div
                id="address-form-error"
                ref={errorRef}
                tabIndex={-1}
                role="alert"
                className="p-3.5 rounded-xl bg-crimson-danger/10 border border-crimson-danger/30 text-crimson-danger text-xs font-semibold outline-none focus:ring-2 focus:ring-crimson-danger/40"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="addr-label"
                className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5"
              >
                Label Alamat
              </label>
              <div
                className="flex flex-wrap items-center gap-2 mb-2"
                role="group"
                aria-label="Saran label alamat"
              >
                {LABEL_SUGGESTIONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={label === preset}
                    onClick={() => setLabel(preset)}
                    className={`h-7 px-3 rounded-full text-xs font-bold transition-colors ${
                      label === preset
                        ? 'bg-primary text-white'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                id="addr-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Mis. Rumah, Kantor, Alamat Orang Tua"
                className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="addr-name"
                  className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5"
                >
                  Nama Penerima
                </label>
                <input
                  ref={nameInputRef}
                  id="addr-name"
                  type="text"
                  autoComplete="name"
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    if (invalidField === 'customerName') setInvalidField(null);
                  }}
                  aria-invalid={invalidField === 'customerName' ? 'true' : undefined}
                  aria-describedby={invalidField === 'customerName' ? 'address-form-error' : undefined}
                  placeholder="Nama lengkap penerima"
                  className={`w-full h-11 px-3.5 rounded-xl bg-surface-container-low border text-sm text-on-surface ${
                    invalidField === 'customerName' ? 'border-crimson-danger' : 'border-border-subtle'
                  }`}
                />
              </div>

              <div>
                <label
                  htmlFor="addr-phone"
                  className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5"
                >
                  WhatsApp / Telepon
                </label>
                <input
                  ref={phoneInputRef}
                  id="addr-phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (invalidField === 'phone') setInvalidField(null);
                  }}
                  aria-invalid={invalidField === 'phone' ? 'true' : undefined}
                  aria-describedby={invalidField === 'phone' ? 'address-form-error' : undefined}
                  placeholder="0812xxxxxxxx"
                  className={`w-full h-11 px-3.5 rounded-xl bg-surface-container-low border text-sm text-on-surface ${
                    invalidField === 'phone' ? 'border-crimson-danger' : 'border-border-subtle'
                  }`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="addr-email"
                className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5"
              >
                Email Invoice (Opsional)
              </label>
              <input
                ref={emailInputRef}
                id="addr-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (invalidField === 'email') setInvalidField(null);
                }}
                aria-invalid={invalidField === 'email' ? 'true' : undefined}
                aria-describedby={invalidField === 'email' ? 'address-form-error' : undefined}
                placeholder="nama@email.com"
                className={`w-full h-11 px-3.5 rounded-xl bg-surface-container-low border text-sm text-on-surface ${
                  invalidField === 'email' ? 'border-crimson-danger' : 'border-border-subtle'
                }`}
              />
            </div>

            <IndonesianRegionFields
              province={province}
              city={city}
              district={district}
              postalCode={postalCode}
              onChange={(next) => {
                setProvince(next.province);
                setCity(next.city);
                setDistrict(next.district);
                setPostalCode(next.postalCode);
              }}
            />

            <div>
              <label
                htmlFor="addr-street"
                className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5"
              >
                Alamat Lengkap
              </label>
              <textarea
                ref={addressInputRef}
                id="addr-street"
                rows={2}
                autoComplete="street-address"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  if (invalidField === 'address') setInvalidField(null);
                }}
                aria-invalid={invalidField === 'address' ? 'true' : undefined}
                aria-describedby={invalidField === 'address' ? 'address-form-error' : undefined}
                placeholder="Nama jalan, nomor rumah, gedung/apartemen, patokan"
                className={`w-full p-3.5 rounded-xl bg-surface-container-low border text-sm text-on-surface resize-none ${
                  invalidField === 'address' ? 'border-crimson-danger' : 'border-border-subtle'
                }`}
              />
            </div>

            <div>
              <label
                htmlFor="addr-notes"
                className="text-[11px] font-semibold uppercase tracking-wider text-text-muted block mb-1.5"
              >
                Catatan Kurir (Opsional)
              </label>
              <input
                id="addr-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Titip satpam / hubungi via WA"
                className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-on-surface min-h-8 py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 accent-primary"
              />
              Jadikan sebagai alamat pengiriman utama (default) saat checkout
            </label>

            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 h-12 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container transition-colors disabled:opacity-60"
              >
                {saving
                  ? 'Menyimpan...'
                  : editingId
                    ? 'Simpan Perubahan Alamat'
                    : 'Simpan Alamat Baru'}
              </button>
              <Link
                to="/checkout"
                className="h-12 px-5 rounded-xl border border-border-subtle font-display text-xs font-bold uppercase tracking-wider text-on-surface inline-flex items-center justify-center hover:bg-surface-container-low"
              >
                Ke Checkout
              </Link>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
