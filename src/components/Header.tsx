import { LogIn, Search, Settings, ShoppingBag } from 'lucide-react';
import { ActiveTab } from '../types';
import { BuildingCrestLogo } from './BuildingCrestLogo';
import { NotificationBell } from './NotificationBell';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  cartCount: number;
  onOpenCartDrawer: () => void;
  onOpenSearch: () => void;
  isAuthenticated: boolean;
  isAdmin: boolean;
  onOpenAuth: () => void;
  onOpenAdmin: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  cartCount,
  onOpenCartDrawer,
  onOpenSearch,
  isAuthenticated,
  isAdmin,
  onOpenAuth,
  onOpenAdmin,
}: HeaderProps) {
  const renderNavButton = (id: ActiveTab, label: string) => {
    const isActive = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectTab(id)}
        aria-current={isActive ? 'page' : undefined}
        className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary ${
          isActive
            ? 'text-primary font-semibold'
            : 'text-on-surface-variant hover:text-primary'
        }`}
      >
        {label}
        <span
          className={`absolute bottom-0 left-0 right-0 h-0.5 bg-primary transition-opacity duration-150 ${
            isActive ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </button>
    );
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 pt-safe bg-surface-white/92 backdrop-blur-xl border-b border-border-subtle/70">
      <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 lg:px-10 flex md:grid md:grid-cols-[1fr_auto_1fr] items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('lookbook')}
          className="flex items-center py-2 text-left whitespace-nowrap shrink-0 justify-self-start focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          aria-label="OerbanStore Beranda"
        >
          <span className="font-display text-sm font-bold tracking-[0.14em] text-on-surface uppercase">
            OERBANSTORE
          </span>
        </button>

        {/* Zone 2: Desktop Navigation with Centered Building Crest (Admin Trigger for Admins) */}
        <nav
          className="hidden md:flex items-center justify-center gap-8 lg:gap-12 justify-self-center"
          aria-label="Navigasi Utama"
        >
          {renderNavButton('lookbook', 'Home')}

          {isAdmin ? (
            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label="Dashboard Admin"
              title="Dashboard Admin"
              aria-current={activeTab === 'admin' ? 'page' : undefined}
              className={`flex items-center justify-center rounded-xl transition-all duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary ${
                activeTab === 'admin'
                  ? 'px-2.5 py-1 bg-primary/5 backdrop-blur-xs shadow-sm ring-1 ring-primary/15'
                  : 'px-1'
              }`}
            >
              <BuildingCrestLogo className="w-[28px] h-[36px]" />
            </button>
          ) : (
            <div
              aria-hidden="true"
              className="flex items-center justify-center select-none pointer-events-none px-1"
            >
              <BuildingCrestLogo className="w-[28px] h-[36px]" />
            </div>
          )}

          {renderNavButton('garment', 'Koleksi')}
        </nav>

        {/* Zone 3: Minimal Right-Aligned Utilities (Search, Notifications, Bag, Settings/Login) */}
        <div className="flex items-center justify-end gap-1 shrink-0 ml-auto md:ml-0 justify-self-end">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Cari Item Koleksi"
            title="Cari Koleksi"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-on-surface hover:bg-surface-container transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <Search className="w-5 h-5" strokeWidth={1.8} />
          </button>

          <NotificationBell />

          <button
            type="button"
            onClick={onOpenCartDrawer}
            aria-label={`Keranjang Belanja (${cartCount} item)`}
            title="Keranjang Belanja"
            aria-current={activeTab === 'cart' ? 'page' : undefined}
            className={`relative w-10 h-10 flex items-center justify-center rounded-lg transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-primary ${
              activeTab === 'cart'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface hover:bg-surface-container'
            }`}
          >
            <ShoppingBag className="w-5 h-5" strokeWidth={1.8} />
            {cartCount > 0 && (
              <span
                className={`absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full font-mono text-[10px] font-bold flex items-center justify-center tabular-nums ${
                  activeTab === 'cart'
                    ? 'bg-volt-accent text-primary'
                    : 'bg-primary text-on-primary'
                }`}
              >
                {cartCount}
              </span>
            )}
          </button>

          {isAuthenticated ? (
            <button
              type="button"
              onClick={onOpenAuth}
              aria-label="Pengaturan Akun & Belanja"
              title="Pengaturan"
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              className={`w-10 h-10 flex items-center justify-center rounded-lg transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-primary ${
                activeTab === 'settings'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface hover:bg-surface-container'
              }`}
            >
              <Settings className="w-5 h-5" strokeWidth={1.8} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              aria-label="Masuk / Daftar"
              title="Masuk / Daftar"
              className={`h-9 px-3 rounded-lg font-display text-xs font-bold inline-flex items-center gap-1.5 transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-primary ${
                activeTab === 'auth'
                  ? 'bg-primary text-on-primary'
                  : 'bg-primary text-on-primary hover:bg-primary-container'
              }`}
            >
              <LogIn className="w-4 h-4" strokeWidth={2} />
              <span className="hidden sm:inline">Masuk</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
