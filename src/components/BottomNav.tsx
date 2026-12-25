import { Link } from 'react-router-dom';
import { LayoutGrid, Ruler, Shirt, Sparkles } from 'lucide-react';
import { ActiveTab } from '../types';
import { BuildingCrestLogo } from './BuildingCrestLogo';

interface BottomNavProps {
  activeTab: ActiveTab;
  onSelectTab?: (tab: ActiveTab) => void;
  isAdmin: boolean;
  onOpenAdmin?: () => void;
}

export function BottomNav({ activeTab, isAdmin }: BottomNavProps) {
  const renderTab = (id: ActiveTab, to: string, label: string, Icon: typeof LayoutGrid) => {
    const isActive = activeTab === id;
    return (
      <Link
        key={id}
        to={to}
        aria-current={isActive ? 'page' : undefined}
        className={`relative flex flex-col items-center justify-center min-h-[44px] transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
          isActive ? 'text-primary font-bold' : 'text-on-surface-variant hover:text-primary'
        }`}
      >
        <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.7} aria-hidden="true" />
        <span className="font-display text-[10px] uppercase tracking-wider mt-0.5 whitespace-nowrap">
          {label}
        </span>
      </Link>
    );
  };

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 pb-safe bg-surface-white/95 backdrop-blur-xl border-t border-border-subtle shadow-[0_-4px_16px_rgba(0,0,0,0.04)]"
      aria-label="Navigasi Mobile"
    >
      <div className="grid grid-cols-[1fr_1fr_auto_1fr_1fr] items-center h-16 px-2 gap-1">
        {renderTab('lookbook', '/', 'Home', LayoutGrid)}
        {renderTab('garment', '/koleksi', 'Kurasi', Shirt)}

        {isAdmin ? (
          <Link
            to="/admin/dashboard"
            aria-label="Dashboard Admin"
            title="Dashboard Admin"
            aria-current={activeTab === 'admin' ? 'page' : undefined}
            className={`flex items-center justify-center min-h-[40px] rounded-xl transition-all duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-primary ${
              activeTab === 'admin'
                ? 'px-2.5 py-1 bg-primary/5 backdrop-blur-xs shadow-sm ring-1 ring-primary/15'
                : 'px-2'
            }`}
          >
            <BuildingCrestLogo className="w-[24px] h-[30px]" />
          </Link>
        ) : (
          <div aria-hidden="true" className="flex items-center justify-center px-2">
            <BuildingCrestLogo className="w-[24px] h-[30px]" />
          </div>
        )}

        {renderTab('orchestra', '/orkestra-gaya', 'Orkestra AI', Sparkles)}
        {renderTab('size', '/panduan-ukuran', 'Ukuran', Ruler)}
      </div>
    </nav>
  );
}
