import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronRight,
  FileText,
  Heart,
  Lock,
  LogOut,
  MapPin,
  Package,
  RefreshCw,
  Ruler,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
} from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';

export function SettingsPage() {
  const navigate = useNavigate();
  const { user, profile, isAdmin, signOut } = useAuth();
  const {
    buyerProfile,
    savedAddresses,
    defaultAddress,
    userOrders,
    wishlistIds,
    cartCount,
    showToast,
  } = useStore();

  const handleSignOut = async () => {
    await signOut();
    showToast('Anda telah keluar dari akun.');
    navigate('/', { replace: true });
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead title="Pengaturan & Akun — OerbanStore" noindex />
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
              Pengaturan &amp; Akun
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Kelola akun, daftar alamat, pesanan, dan panduan belanja dalam satu tempat.
            </p>
          </div>
        </div>

        {/* 1. Profil Akun */}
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

          <div className="pt-4 border-t border-border-subtle/60 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-surface-container-low">
              <span className="text-text-muted block">No. WhatsApp</span>
              <span className="font-semibold text-on-surface mt-0.5 block truncate">
                {defaultAddress?.phone || buyerProfile?.phone || profile?.phone || 'Belum diisi'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface-container-low">
              <span className="text-text-muted block">Pesanan Saya</span>
              <span className="font-semibold text-on-surface mt-0.5 block">
                {userOrders.length} pesanan
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface-container-low">
              <span className="text-text-muted block">Keranjang Aktif</span>
              <span className="font-semibold text-on-surface mt-0.5 block">{cartCount} item</span>
            </div>
          </div>
        </div>

        {/* 2. Aktivitas Belanja Customer */}
        <div className="flex flex-col gap-2">
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-text-muted px-1">
            Aktivitas Belanja
          </span>
          <div className="bg-surface-white rounded-2xl border border-border-subtle/60 shadow-xs divide-y divide-border-subtle/60 overflow-hidden">
            <Link
              to="/settings/alamat"
              className="flex items-center justify-between gap-4 p-4 sm:p-5 hover:bg-surface-container-low transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="font-display text-sm font-bold text-on-surface block">
                    Alamat Pengiriman ({savedAddresses.length})
                  </span>
                  <span className="text-xs text-on-surface-variant truncate block">
                    {defaultAddress
                      ? `Utama (${defaultAddress.label}): ${defaultAddress.address}, ${defaultAddress.city}`
                      : buyerProfile?.address
                        ? `${buyerProfile.address}, ${buyerProfile.city}`
                        : 'Tambah & pilih alamat pengiriman utama'}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
            </Link>

            <Link
              to="/pesanan"
              className="flex items-center justify-between gap-4 p-4 sm:p-5 hover:bg-surface-container-low transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-display text-sm font-bold text-on-surface block">
                    Pesanan Saya &amp; Invoice PDF
                  </span>
                  <span className="text-xs text-on-surface-variant block">
                    Countdown bayar 1 jam, upload bukti transfer, dan unduh invoice.
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
            </Link>

            <Link
              to="/favorit"
              className="flex items-center justify-between gap-4 p-4 sm:p-5 hover:bg-surface-container-low transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                  <Heart className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-display text-sm font-bold text-on-surface block">
                    Daftar Favorit ({wishlistIds.length})
                  </span>
                  <span className="text-xs text-on-surface-variant block">
                    {wishlistIds.length > 0
                      ? `${wishlistIds.length} produk incaran tersimpan`
                      : 'Belum ada produk yang disimpan di favorit'}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
            </Link>

            <Link
              to="/keranjang"
              className="flex items-center justify-between gap-4 p-4 sm:p-5 hover:bg-surface-container-low transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-display text-sm font-bold text-on-surface block">
                    Keranjang Belanja
                  </span>
                  <span className="text-xs text-on-surface-variant block">
                    {cartCount > 0
                      ? `${cartCount} item siap dilanjutkan ke checkout`
                      : 'Keranjang Anda saat ini kosong'}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
            </Link>

            <Link
              to="/lacak-pesanan"
              className="flex items-center justify-between gap-4 p-4 sm:p-5 hover:bg-surface-container-low transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                  <Search className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-display text-sm font-bold text-on-surface block">
                    Lacak Status Pesanan
                  </span>
                  <span className="text-xs text-on-surface-variant block">
                    Cek progres pengiriman menggunakan nomor order OER-2026-XXXX.
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
            </Link>
          </div>
        </div>

        {/* 3. Panduan & Bantuan Belanja */}
        <div className="flex flex-col gap-2">
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-text-muted px-1">
            Panduan &amp; Layanan
          </span>
          <div className="bg-surface-white rounded-2xl border border-border-subtle/60 shadow-xs divide-y divide-border-subtle/60 overflow-hidden">
            <Link
              to="/panduan-ukuran"
              className="flex items-center justify-between gap-4 p-4 sm:p-5 hover:bg-surface-container-low transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                  <Ruler className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-display text-sm font-bold text-on-surface block">
                    Panduan Ukuran &amp; Kalkulator BB/TB
                  </span>
                  <span className="text-xs text-on-surface-variant block">
                    Hitung size S/M/L/XL yang paling pas sebelum checkout.
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
            </Link>

            <Link
              to="/kebijakan-retur"
              className="flex items-center justify-between gap-4 p-4 sm:p-5 hover:bg-surface-container-low transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                  <RefreshCw className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-display text-sm font-bold text-on-surface block">
                    Kebijakan Retur &amp; Tukar Size 7 Hari
                  </span>
                  <span className="text-xs text-on-surface-variant block">
                    Syarat penukaran ukuran dan garansi produk cacat.
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
            </Link>

            <Link
              to="/kebijakan-privasi"
              className="flex items-center justify-between gap-4 p-4 sm:p-5 hover:bg-surface-container-low transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-display text-sm font-bold text-on-surface block">
                    Kebijakan Privasi &amp; Data AI
                  </span>
                  <span className="text-xs text-on-surface-variant block">
                    Perlindungan data pribadi (UU PDP) &amp; pemrosesan foto Orkestra AI.
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
            </Link>

            <Link
              to="/syarat-ketentuan"
              className="flex items-center justify-between gap-4 p-4 sm:p-5 hover:bg-surface-container-low transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-on-surface shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-display text-sm font-bold text-on-surface block">
                    Syarat &amp; Ketentuan Belanja
                  </span>
                  <span className="text-xs text-on-surface-variant block">
                    Ketentuan transaksi Midtrans, ongkir nasional &amp; pengembalian dana.
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-text-muted shrink-0" />
            </Link>

            {isAdmin && (
              <Link
                to="/admin/dashboard"
                className="flex items-center justify-between gap-4 p-4 sm:p-5 bg-primary/[0.03] hover:bg-primary/[0.06] transition-colors"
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
                      Verifikasi pembayaran, status pesanan, produk, &amp; promo.
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-on-surface shrink-0" />
              </Link>
            )}
          </div>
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
