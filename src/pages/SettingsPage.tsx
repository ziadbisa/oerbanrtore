import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  LogOut,
  MapPin,
  Package,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';

export function SettingsPage() {
  const navigate = useNavigate();
  const { user, profile, isAdmin, signOut } = useAuth();
  const { buyerProfile, userOrders, showToast } = useStore();

  const handleSignOut = async () => {
    await signOut();
    showToast('Anda telah keluar dari akun.');
    navigate('/', { replace: true });
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <div className="max-w-2xl mx-auto flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Kembali"
            className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
              Pengaturan Akun
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Kelola profil, alamat pengiriman default, dan akses riwayat pesanan Anda.
            </p>
          </div>
        </div>

        {/* Identity Card */}
        <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-primary text-white flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-on-surface truncate">
                  {profile?.customerName || buyerProfile?.customerName || 'Member OerbanStore'}
                </h2>
                <p className="text-xs text-on-surface-variant truncate">
                  {user?.email || profile?.email}
                </p>
              </div>
            </div>

            <span
              className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider shrink-0 ${
                isAdmin
                  ? 'bg-primary text-volt-accent'
                  : 'bg-surface-container text-on-surface-variant'
              }`}
            >
              {isAdmin ? 'Admin' : 'Customer'}
            </span>
          </div>

          <div className="pt-4 border-t border-border-subtle/60 flex flex-col gap-2 text-xs text-on-surface-variant">
            <div className="flex items-center justify-between gap-2">
              <span>Nomor WhatsApp</span>
              <span className="font-semibold text-on-surface">
                {buyerProfile?.phone || profile?.phone || 'Belum diisi'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Total Pesanan Tersimpan</span>
              <span className="font-semibold text-on-surface">{userOrders.length} pesanan</span>
            </div>
          </div>
        </div>

        {/* Navigation Menu */}
        <div className="bg-surface-white rounded-2xl border border-border-subtle/60 shadow-xs divide-y divide-border-subtle/60 overflow-hidden">
          <Link
            to="/settings/alamat"
            className="flex items-center justify-between gap-4 p-5 hover:bg-surface-container-low transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="font-display text-sm font-bold text-on-surface block">
                  Alamat Pengiriman Default
                </span>
                <span className="text-xs text-on-surface-variant truncate block">
                  {buyerProfile?.address
                    ? `${buyerProfile.address}, ${buyerProfile.city}`
                    : 'Atur alamat lengkap agar checkout lebih cepat'}
                </span>
              </div>
            </div>
            <span className="font-display text-xs font-bold text-on-surface shrink-0">Ubah →</span>
          </Link>

          <Link
            to="/pesanan"
            className="flex items-center justify-between gap-4 p-5 hover:bg-surface-container-low transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                <Package className="w-4 h-4" />
              </div>
              <div>
                <span className="font-display text-sm font-bold text-on-surface block">
                  Pesanan & Invoice PDF
                </span>
                <span className="text-xs text-on-surface-variant block">
                  Pantau countdown bayar 1 jam, upload bukti transfer, dan unduh invoice.
                </span>
              </div>
            </div>
            <span className="font-display text-xs font-bold text-on-surface shrink-0">Buka →</span>
          </Link>

          {isAdmin && (
            <Link
              to="/admin/dashboard"
              className="flex items-center justify-between gap-4 p-5 bg-primary/[0.03] hover:bg-primary/[0.06] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary text-volt-accent flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-display text-sm font-bold text-on-surface block">
                    Admin Console Workspace
                  </span>
                  <span className="text-xs text-on-surface-variant block">
                    Kelola verifikasi pembayaran, status pesanan, katalog produk, & kode promo.
                  </span>
                </div>
              </div>
              <span className="font-display text-xs font-bold text-on-surface shrink-0">
                Masuk →
              </span>
            </Link>
          )}
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="h-12 px-5 rounded-xl border border-crimson-danger/40 text-crimson-danger font-display text-xs font-bold uppercase tracking-wider hover:bg-crimson-danger/5 inline-flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Keluar dari Akun
        </button>
      </div>
    </section>
  );
}
