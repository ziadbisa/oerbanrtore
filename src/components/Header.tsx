import { Ruler, Search, ShoppingBag, User } from 'lucide-react';
import { ActiveTab } from '../types';
import { BuildingCrestLogo } from './BuildingCrestLogo';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  cartCount: number;
  onOpenCartDrawer: () => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
  onOpenSizeCheck: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  cartCount,
  onOpenCartDrawer,
  onOpenSearch,
  onOpenProfile,
  onOpenSizeCheck,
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
      <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('lookbook')}
          className="flex items-center py-2 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          aria-label="OerbanStore Beranda"
        >
          <span className="font-display text-sm font-bold tracking-[0.14em] text-on-surface uppercase">
            OERBANSTORE
          </span>
        </button>

        {/* Zone 2: Desktop Navigation with Wide Spacing & Centered Building Crest */}
        <nav
          className="hidden md:flex items-center gap-8 lg:gap-12"
          aria-label="Navigasi Utama"
        >
          {renderNavButton('lookbook', 'Home')}

          <div
            aria-hidden="true"
            className="flex items-center justify-center select-none pointer-events-none px-1"
          >
            <BuildingCrestLogo className="w-[28px] h-[36px]" />
          </div>

          {renderNavButton('garment', 'Koleksi')}
        </nav>

        {/* Zone 3: Search (only inside Koleksi), Bag, Profile, and Ruler */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          {activeTab === 'garment' && (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Cari Item Koleksi"
              className="w-10 h-11 sm:w-11 flex items-center justify-center rounded-lg text-on-surface hover:bg-surface-container transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Search className="w-5 h-5" strokeWidth={1.8} />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCartDrawer}
            aria-label={`Keranjang Belanja (${cartCount} item)`}
            aria-current={activeTab === 'cart' ? 'page' : undefined}
            className={`relative w-10 h-11 sm:w-11 flex items-center justify-center rounded-lg transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-primary ${
              activeTab === 'cart'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface hover:bg-surface-container'
            }`}
          >
            <ShoppingBag className="w-5 h-5" strokeWidth={1.8} />
            {cartCount > 0 && (
              <span
                className={`absolute top-1.5 right-1 sm:right-1.5 min-w-[18px] h-[18px] px-1 rounded-full font-mono text-[10px] font-bold flex items-center justify-center tabular-nums ${
                  activeTab === 'cart'
                    ? 'bg-volt-accent text-primary'
                    : 'bg-primary text-on-primary'
                }`}
              >
                {cartCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Profil & Alamat Pembeli"
            className="w-10 h-11 sm:w-11 flex items-center justify-center rounded-lg text-on-surface hover:bg-surface-container transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <User className="w-5 h-5" strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={onOpenSizeCheck}
            aria-label="Cek Ukuran"
            title="Cek Ukuran"
            className="w-10 h-11 sm:w-11 flex items-center justify-center rounded-lg text-on-surface hover:bg-surface-container transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <Ruler className="w-5 h-5" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </header>
  );
}
