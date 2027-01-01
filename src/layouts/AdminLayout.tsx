import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  Store,
  Tag,
  X,
} from 'lucide-react';
import { BuildingCrestLogo } from '../components/BuildingCrestLogo';
import { NotificationBell } from '../components/NotificationBell';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const ADMIN_NAV_ITEMS = [
  { to: '/admin/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/admin/pesanan', label: 'Pesanan', Icon: Package },
  { to: '/admin/produk', label: 'Produk & Stok', Icon: ShoppingBag },
  { to: '/admin/laporan', label: 'Laporan Penjualan', Icon: BarChart3 },
  { to: '/admin/landing-pages', label: 'Landing Pages', Icon: Megaphone },
  { to: '/admin/promo', label: 'Promo', Icon: Tag },
  { to: '/admin/curation', label: 'Kurasi Urban', Icon: BookOpen },
];

export function AdminLayout() {
  const navigate = useNavigate();
  const { profile, signOut } = useAuth();
  const { toastMessage, showToast } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <SeoHead title="Admin Console — OerbanStore" noindex />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-primary focus:text-on-primary focus:font-display focus:text-xs focus:font-bold focus:shadow-xl"
      >
        Lewati ke konten utama
      </a>

      {/* Clean Single-Row Admin Topbar */}
      <header className="sticky top-0 z-40 h-16 bg-surface-white/95 backdrop-blur-xl border-b border-border-subtle">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-expanded={sidebarOpen}
              aria-controls="admin-sidebar-drawer"
              aria-label={sidebarOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              className="w-9 h-9 rounded-lg bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface transition-colors cursor-pointer"
            >
              {sidebarOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Menu className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <Link
              to="/admin/dashboard"
              className="flex items-center gap-2.5 px-2.5 py-1 rounded-xl bg-primary/5 ring-1 ring-primary/15 hover:bg-primary/10 transition-colors"
              aria-label="OerbanStore Admin Dashboard"
            >
              <BuildingCrestLogo className="w-[20px] h-[26px]" />
              <div className="text-left">
                <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-primary block leading-none">
                  OERBANSTORE
                </span>
                <span className="font-mono text-[9px] font-bold uppercase text-secondary block mt-0.5 leading-none">
                  ADMIN
                </span>
              </div>
            </Link>
          </div>

          <div className="flex items-center justify-end gap-1.5 shrink-0">
            <span className="hidden lg:inline font-mono text-[11px] text-text-muted mr-1">
              {profile?.email}
            </span>

            <NotificationBell />

            <Link
              to="/"
              title="Lihat Toko"
              aria-label="Lihat Toko"
              className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high font-display text-xs font-bold inline-flex items-center gap-1.5 text-on-surface transition-colors"
            >
              <Store className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Toko</span>
            </Link>

            <Link
              to="/admin/settings"
              aria-label="Pengaturan Admin & Toko"
              title="Pengaturan Admin & Toko"
              className="w-9 h-9 rounded-lg bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface transition-colors"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={async () => {
                await signOut();
                showToast('Anda telah keluar dari akun admin.');
                navigate('/login');
              }}
              aria-label="Keluar"
              title="Keluar"
              className="w-9 h-9 rounded-lg bg-surface-container hover:bg-crimson-danger/10 text-crimson-danger flex items-center justify-center transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Auto-Hide Left Vertical Sidebar (Reveals on Left-Edge Hover or Menu Click) */}
      <div
        onMouseEnter={() => setSidebarOpen(true)}
        onMouseLeave={() => setSidebarOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setSidebarOpen(false);
          }
        }}
        className="fixed top-16 left-0 bottom-0 z-30 pointer-events-none"
      >
        {/* Invisible Left-Edge Hover Sensor Strip + Subtle Handle */}
        <div
          aria-hidden="true"
          className={`pointer-events-auto fixed top-16 left-0 bottom-0 w-4 flex items-center justify-start transition-opacity duration-200 ${
            sidebarOpen ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <span className="w-4 h-12 rounded-r-lg bg-surface-white/95 border border-l-0 border-border-subtle shadow-sm flex items-center justify-center text-on-surface-variant">
            <ChevronRight className="w-3 h-3" />
          </span>
        </div>

        {/* Vertical Slide-Out Navigation Panel */}
        <aside
          id="admin-sidebar-drawer"
          aria-label="Navigasi Admin"
          aria-hidden={!sidebarOpen}
          className={`h-full w-60 bg-surface-white/96 backdrop-blur-xl border-r border-border-subtle shadow-xl p-3 flex flex-col gap-1.5 transition-all duration-200 ease-out ${
            sidebarOpen
              ? 'pointer-events-auto visible translate-x-0'
              : 'pointer-events-none invisible -translate-x-full'
          }`}
        >
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted px-3 pt-1 pb-1.5">
            Menu Admin
          </span>

          <nav aria-label="Menu Admin" className="flex flex-col gap-1">
            {ADMIN_NAV_ITEMS.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                tabIndex={sidebarOpen ? 0 : -1}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `h-10 px-3.5 rounded-xl font-display text-xs font-bold inline-flex items-center gap-2.5 transition-colors ${
                    isActive
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </aside>
      </div>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-10 pb-12 outline-none"
      >
        <Outlet />
      </main>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-primary text-surface-white font-sans text-xs font-medium shadow-xl border border-white/10 max-w-[90vw] whitespace-normal text-center"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
