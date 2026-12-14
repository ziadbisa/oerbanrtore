import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  LogOut,
  Package,
  PlusSquare,
  Settings,
  ShoppingBag,
  Store,
  Tag,
} from 'lucide-react';
import { BuildingCrestLogo } from '../components/BuildingCrestLogo';
import { NotificationBell } from '../components/NotificationBell';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';

const ADMIN_NAV_ITEMS = [
  { to: '/admin/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/admin/pesanan', label: 'Pesanan', Icon: Package },
  { to: '/admin/produk', label: 'Produk & Stok', Icon: ShoppingBag },
  { to: '/admin/produk/baru', label: 'Tambah Produk', Icon: PlusSquare },
  { to: '/admin/promo', label: 'Promo', Icon: Tag },
  { to: '/admin/settings', label: 'Pengaturan', Icon: Settings },
];

export function AdminLayout() {
  const navigate = useNavigate();
  const { profile, signOut } = useAuth();
  const { toastMessage, showToast } = useStore();

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Dedicated Admin Topbar */}
      <header className="sticky top-0 z-40 bg-surface-white/95 backdrop-blur-xl border-b border-border-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/admin/dashboard')}
              className="flex items-center gap-2.5 px-2.5 py-1 rounded-xl bg-primary/5 shadow-sm ring-1 ring-primary/15"
              aria-label="OerbanStore Admin Dashboard"
            >
              <BuildingCrestLogo className="w-[22px] h-[28px]" />
              <div className="text-left">
                <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-primary block leading-none">
                  OERBANSTORE
                </span>
                <span className="font-mono text-[10px] font-bold uppercase text-secondary block mt-0.5 leading-none">
                  ADMIN WORKSPACE
                </span>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline font-mono text-xs text-text-muted mr-1">
              {profile?.email}
            </span>
            <NotificationBell />
            <button
              type="button"
              onClick={() => navigate('/')}
              className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high font-display text-xs font-bold inline-flex items-center gap-1.5 text-on-surface"
            >
              <Store className="w-3.5 h-3.5" />
              <span>Lihat Toko</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/settings')}
              aria-label="Pengaturan Admin & Toko"
              title="Pengaturan Admin & Toko"
              className="w-9 h-9 rounded-lg bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={async () => {
                await signOut();
                showToast('Anda telah keluar dari akun admin.');
                navigate('/login');
              }}
              aria-label="Keluar"
              className="w-9 h-9 rounded-lg bg-surface-container hover:bg-crimson-danger/10 text-crimson-danger flex items-center justify-center"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Dedicated Sub-Route Navigation Bar */}
        <nav
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2.5"
          aria-label="Navigasi Admin"
        >
          {ADMIN_NAV_ITEMS.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin/produk'}
              className={({ isActive }) =>
                `h-9 px-3.5 rounded-lg font-display text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                  isActive
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'bg-surface-container-low text-on-surface-variant hover:text-primary hover:bg-surface-container'
                }`
              }
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
        <Outlet />
      </main>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-primary text-surface-white font-sans text-xs font-medium shadow-xl border border-white/10 whitespace-nowrap max-w-[90vw] truncate"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
