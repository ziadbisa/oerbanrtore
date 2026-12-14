import { useEffect, useState } from 'react';
import { ArrowLeft, BookmarkCheck, Package, Ruler, Search, ShieldCheck, User, X } from 'lucide-react';
import { SIZE_SPOTLIGHT_CHART, formatIDR } from '../data/catalog';
import { BuyerProfile, GarmentSize, OrderReceipt, Product, UtilityModalType } from '../types';
import { validateBuyerProfileInput } from '../utils/checkout';
import { PaymentCountdown } from './PaymentCountdown';
import { ResilientImage } from './ResilientImage';

interface UtilityModalsProps {
  products: Product[];
  activeModal: UtilityModalType;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  latestOrder: OrderReceipt | null;
  userOrders?: OrderReceipt[];
  onLookupOrder?: (orderNumber: string) => Promise<OrderReceipt | null>;
  buyerProfile: BuyerProfile | null;
  onSaveBuyerProfile: (profile: BuyerProfile) => void;
}

const STATUS_LABELS: Record<string, string> = {
  pending_payment: 'MENUNGGU PEMBAYARAN',
  packed: 'DIKEMAS DI GUDANG JKT',
  shipped: 'DALAM PENGIRIMAN',
  completed: 'SELESAI',
  cancelled: 'DIBATALKAN',
  expired: 'KEDALUWARSA',
};

export function UtilityModals({
  products,
  activeModal,
  onClose,
  onSelectProduct,
  latestOrder,
  userOrders = [],
  onLookupOrder,
  buyerProfile,
  onSaveBuyerProfile,
}: UtilityModalsProps) {
  const [query, setQuery] = useState('');
  const [resiInput, setResiInput] = useState(latestOrder?.orderNumber || '');
  const [resiLookedUp, setResiLookedUp] = useState(false);
  const [lookedUpOrder, setLookedUpOrder] = useState<OrderReceipt | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const [customerName, setCustomerName] = useState(buyerProfile?.customerName || '');
  const [phone, setPhone] = useState(buyerProfile?.phone || '');
  const [email, setEmail] = useState(buyerProfile?.email || '');
  const [address, setAddress] = useState(buyerProfile?.address || '');
  const [province, setProvince] = useState(buyerProfile?.province || '');
  const [city, setCity] = useState(buyerProfile?.city || '');
  const [district, setDistrict] = useState(buyerProfile?.district || '');
  const [postalCode, setPostalCode] = useState(buyerProfile?.postalCode || '');
  const [notes, setNotes] = useState(buyerProfile?.notes || '');
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (activeModal === 'profile') {
      setCustomerName(buyerProfile?.customerName || '');
      setPhone(buyerProfile?.phone || '');
      setEmail(buyerProfile?.email || '');
      setAddress(buyerProfile?.address || '');
      setProvince(buyerProfile?.province || '');
      setCity(buyerProfile?.city || '');
      setDistrict(buyerProfile?.district || '');
      setPostalCode(buyerProfile?.postalCode || '');
      setNotes(buyerProfile?.notes || '');
      setProfileError(null);
    }
    if (activeModal === 'track-order') {
      setResiInput(latestOrder?.orderNumber || userOrders[0]?.orderNumber || '');
      setLookedUpOrder(latestOrder || userOrders[0] || null);
      setResiLookedUp(Boolean(latestOrder || userOrders[0]));
    }
  }, [activeModal, buyerProfile, latestOrder, userOrders]);

  if (!activeModal) return null;

  const searchResults = products.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.fabricSpec.toLowerCase().includes(q) ||
      p.colorway.toLowerCase().includes(q)
    );
  });

  const handleSaveProfile = (e: React.FormEvent) => {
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
      setProfileError(result.error);
      return;
    }
    setProfileError(null);
    onSaveBuyerProfile({
      ...result.profile,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full sm:max-w-xl bg-surface-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[85vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-border-subtle flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Kembali"
              className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-surface-container text-on-surface shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            {activeModal === 'search' && <Search className="w-4 h-4 text-primary shrink-0" />}
            {activeModal === 'profile' && <User className="w-4 h-4 text-primary shrink-0" />}
            {activeModal === 'size-guide' && <Ruler className="w-4 h-4 text-primary shrink-0" />}
            {activeModal === 'returns' && <ShieldCheck className="w-4 h-4 text-secondary shrink-0" />}
            {activeModal === 'track-order' && <Package className="w-4 h-4 text-primary shrink-0" />}
            <h2 className="font-display text-base font-bold text-on-surface truncate">
              {activeModal === 'search' && 'Cari Produk OerbanStore'}
              {activeModal === 'profile' && 'Informasi Pembeli & Alamat'}
              {activeModal === 'size-guide' && 'Panduan Ukuran'}
              {activeModal === 'returns' && 'Syarat Tukar Ukuran & Retur'}
              {activeModal === 'track-order' && 'Lacak Pesanan'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-surface-container text-on-surface"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {activeModal === 'search' && (
            <div className="flex flex-col gap-4">
              <div className="relative">
                <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari kaos boxy, jaket, cargo, hoodie..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                />
              </div>

              <div className="flex flex-col divide-y divide-border-subtle">
                {searchResults.length === 0 ? (
                  <p className="py-8 text-center text-sm text-text-muted">
                    Tidak ada item yang cocok dengan &ldquo;{query}&rdquo;.
                  </p>
                ) : (
                  searchResults.map((product) => (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => {
                        onSelectProduct(product);
                        onClose();
                      }}
                      className="py-3 flex items-center gap-3 text-left hover:bg-surface-container-low px-2 rounded-lg transition-colors"
                    >
                      <div className="w-12 aspect-[3/4] rounded-md overflow-hidden bg-surface-container shrink-0">
                        <ResilientImage
                          src={product.image}
                          alt={product.imageAlt}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-display text-sm font-semibold text-on-surface truncate">
                          {product.name}
                        </p>
                        <p className="font-mono text-[11px] text-text-muted">
                          {product.category} · {product.colorway}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-bold text-on-surface tabular-nums shrink-0">
                        {product.soldOut ? 'HABIS' : formatIDR(product.price)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {activeModal === 'profile' && (
            <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prof-name" className="font-mono text-[11px] uppercase text-text-muted">
                    Nama Lengkap
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    placeholder="Nama penerima"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="h-11 px-3.5 rounded-xl bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prof-phone" className="font-mono text-[11px] uppercase text-text-muted">
                    Nomor WhatsApp
                  </label>
                  <input
                    id="prof-phone"
                    type="tel"
                    placeholder="08xx-xxxx-xxxx"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="h-11 px-3.5 rounded-xl bg-surface-container text-sm font-mono text-on-surface focus:outline-2 focus:outline-primary"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prof-email" className="font-mono text-[11px] uppercase text-text-muted">
                  Email (Opsional)
                </label>
                <input
                  id="prof-email"
                  type="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 px-3.5 rounded-xl bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prof-addr" className="font-mono text-[11px] uppercase text-text-muted">
                  Alamat Lengkap
                </label>
                <input
                  id="prof-addr"
                  type="text"
                  placeholder="Nama jalan, nomor rumah, RT/RW"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="h-11 px-3.5 rounded-xl bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prof-prov" className="font-mono text-[11px] uppercase text-text-muted">
                    Provinsi
                  </label>
                  <input
                    id="prof-prov"
                    type="text"
                    placeholder="DKI Jakarta"
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    className="h-11 px-3.5 rounded-xl bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prof-city" className="font-mono text-[11px] uppercase text-text-muted">
                    Kota / Kabupaten
                  </label>
                  <input
                    id="prof-city"
                    type="text"
                    placeholder="Jakarta Selatan"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="h-11 px-3.5 rounded-xl bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prof-dist" className="font-mono text-[11px] uppercase text-text-muted">
                    Kecamatan
                  </label>
                  <input
                    id="prof-dist"
                    type="text"
                    placeholder="Kebayoran Baru"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="h-11 px-3.5 rounded-xl bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prof-zip" className="font-mono text-[11px] uppercase text-text-muted">
                    Kode Pos
                  </label>
                  <input
                    id="prof-zip"
                    type="text"
                    placeholder="12190"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="h-11 px-3.5 rounded-xl bg-surface-container text-sm font-mono text-on-surface focus:outline-2 focus:outline-primary"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prof-notes" className="font-mono text-[11px] uppercase text-text-muted">
                  Patokan / Catatan Kurir (Opsional)
                </label>
                <input
                  id="prof-notes"
                  type="text"
                  placeholder="Contoh: Rumah pagar hitam, sebelah minimarket"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="h-11 px-3.5 rounded-xl bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                />
              </div>

              {profileError && (
                <p className="text-xs font-semibold text-crimson-danger bg-crimson-danger/10 p-3 rounded-lg">
                  {profileError}
                </p>
              )}

              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-primary text-on-primary font-display text-sm font-bold flex items-center justify-center gap-2 hover:bg-primary-container transition-colors"
              >
                <BookmarkCheck className="w-4 h-4 text-volt-accent" />
                <span>Simpan Data Pembeli</span>
              </button>
            </form>
          )}

          {activeModal === 'size-guide' && (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-on-surface-variant">
                Detail ukuran baju OerbanStore dalam satuan sentimeter (toleransi jahit ±1 cm).
              </p>
              <div className="overflow-x-auto border border-border-subtle rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-container font-mono uppercase text-text-muted">
                    <tr>
                      <th className="py-3 px-4">Size</th>
                      <th className="py-3 px-4">Lebar Dada</th>
                      <th className="py-3 px-4">Panjang</th>
                      <th className="py-3 px-4">Bahu</th>
                      <th className="py-3 px-4">Siluet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle font-mono tabular-nums">
                    {(['S', 'M', 'L', 'XL'] as GarmentSize[]).map((sz) => {
                      const row = SIZE_SPOTLIGHT_CHART[sz];
                      return (
                        <tr key={sz}>
                          <td className="py-3 px-4 font-bold text-primary">{sz}</td>
                          <td className="py-3 px-4">{row.chest} cm</td>
                          <td className="py-3 px-4">{row.length} cm</td>
                          <td className="py-3 px-4">{row.shoulder} cm</td>
                          <td className="py-3 px-4 font-sans text-on-surface-variant">{row.fitLabel}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeModal === 'returns' && (
            <div className="flex flex-col gap-3 text-sm text-on-surface-variant leading-relaxed">
              <p className="text-on-surface font-semibold">
                Gratis Tukar Ukuran 7 Hari
              </p>
              <ul className="list-disc pl-5 flex flex-col gap-2">
                <li>Berlaku hingga 7 hari kalender sejak paket diterima menurut status resi kurir.</li>
                <li>Hangtag masih terpasang dan pakaian belum dicuci atau dipakai beraktivitas luar ruang.</li>
                <li>Biaya penjemputan &amp; pengiriman ulang size pengganti 100% ditanggung OerbanStore.</li>
              </ul>
            </div>
          )}

          {activeModal === 'track-order' && (
            <div className="flex flex-col gap-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const normalized = resiInput.trim().toUpperCase();
                  if (!normalized) {
                    setLookedUpOrder(null);
                    setResiLookedUp(true);
                    return;
                  }
                  setLookingUp(true);
                  try {
                    let found: OrderReceipt | null = null;
                    if (onLookupOrder) {
                      found = await onLookupOrder(normalized);
                    }
                    if (!found) {
                      found =
                        userOrders.find(
                          (o) => o.orderNumber.toUpperCase() === normalized
                        ) ||
                        (latestOrder &&
                        latestOrder.orderNumber.toUpperCase() === normalized
                          ? latestOrder
                          : null);
                    }
                    setLookedUpOrder(found);
                    setResiLookedUp(true);
                  } finally {
                    setLookingUp(false);
                  }
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={resiInput}
                  onChange={(e) => {
                    setResiInput(e.target.value);
                    setResiLookedUp(false);
                  }}
                  placeholder="Masukkan nomor order (contoh: OER-2026-8412)"
                  className="flex-1 h-11 px-3.5 rounded-xl bg-surface-container font-mono text-xs text-on-surface uppercase focus:outline-2 focus:outline-primary"
                />
                <button
                  type="submit"
                  disabled={lookingUp}
                  className="h-11 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider shrink-0 disabled:opacity-50"
                >
                  {lookingUp ? '...' : 'Lacak'}
                </button>
              </form>

              {userOrders.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono text-[10px] uppercase text-text-muted">
                    Order Anda:
                  </span>
                  {userOrders.slice(0, 4).map((ord) => (
                    <button
                      key={ord.orderNumber}
                      type="button"
                      onClick={() => {
                        setResiInput(ord.orderNumber);
                        setLookedUpOrder(ord);
                        setResiLookedUp(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-volt-accent font-mono text-[11px] font-bold text-on-surface transition-colors"
                    >
                      {ord.orderNumber}
                    </button>
                  ))}
                </div>
              )}

              {resiLookedUp && (() => {
                const normalizedInput = resiInput.trim().toUpperCase();
                if (!normalizedInput) {
                  return (
                    <p className="text-xs text-text-muted">
                      Masukkan nomor order Anda untuk melihat status pesanan.
                    </p>
                  );
                }

                if (lookedUpOrder) {
                  const statusLabel =
                    (lookedUpOrder.status && STATUS_LABELS[lookedUpOrder.status]) ||
                    'TERCATAT';
                  return (
                    <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-primary">
                          {lookedUpOrder.orderNumber}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-secondary">
                          {statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant">
                        Penerima: <strong className="text-on-surface">{lookedUpOrder.customerName}</strong> ({lookedUpOrder.city}) · Total{' '}
                        <span className="font-mono font-semibold text-on-surface">
                          {formatIDR(lookedUpOrder.totalAmount)}
                        </span>
                      </p>
                      <p className="text-[11px] text-text-muted">
                        Dibuat pada {lookedUpOrder.createdAt} · Kode bayar: {lookedUpOrder.paymentCode}
                      </p>
                      <PaymentCountdown
                        expiresAt={lookedUpOrder.paymentExpiresAt}
                        status={lookedUpOrder.status}
                      />
                    </div>
                  );
                }

                return (
                  <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-1.5">
                    <span className="font-mono text-xs font-bold text-on-surface">
                      Nomor order {normalizedInput} tidak ditemukan
                    </span>
                    <p className="text-xs text-on-surface-variant">
                      Pastikan nomor order sesuai struk checkout dan Anda masuk dengan akun pemesan.
                    </p>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
