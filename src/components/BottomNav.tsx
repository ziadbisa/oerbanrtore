import { LayoutGrid, Shirt } from 'lucide-react';
import { ActiveTab } from '../types';
import { BuildingCrestLogo } from './BuildingCrestLogo';

interface BottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  isAdmin: boolean;
  onOpenAdmin: () => void;
}

export function BottomNav({ activeTab, onSelectTab, isAdmin, onOpenAdmin }: BottomNavProps) {
  const renderTab = (id: ActiveTab, label: string, Icon: typeof LayoutGrid) => {
    const isActive = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectTab(id)}
        aria-current={isActive ? 'page' : undefined}
        className={`relative flex flex-col items-center justify-center min-h-[44px] transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
          isActive ? 'text-primary font-bold' : 'text-on-surface-variant hover:text-primary'
        }`}
      >
        <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.7} />
        <span className="font-display text-[10px] uppercase tracking-wider mt-0.5 whitespace-nowrap">
          {label}
        </span>
      </button>
    );
  };

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 pb-safe bg-surface-white/95 backdrop-blur-xl border-t border-border-subtle shadow-[0_-4px_16px_rgba(0,0,0,0.04)]"
      aria-label="Navigasi Mobile"
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center h-16 px-4 gap-4">
        {renderTab('lookbook', 'Home', LayoutGrid)}

        {isAdmin ? (
          <button
            type="button"
            onClick={onOpenAdmin}
            aria-label="Dashboard Admin"
            title="Dashboard Admin"
            aria-current={activeTab === 'admin' ? 'page' : undefined}
            className={`relative flex items-center justify-center px-3 py-1.5 rounded-xl transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-primary ${
              activeTab === 'admin' ? 'bg-volt-accent/60 ring-1 ring-primary' : 'hover:bg-surface-container'
            }`}
          >
            <BuildingCrestLogo className="w-[24px] h-[30px]" />
            <span
              aria-hidden="true"
              className="absolute top-0.5 right-2 w-2 h-2 rounded-full bg-secondary ring-2 ring-surface-white"
            />
          </button>
        ) : (
          <div aria-hidden="true" className="flex items-center justify-center px-3">
            <BuildingCrestLogo className="w-[24px] h-[30px]" />
          </div>
        )}

        {renderTab('garment', 'Koleksi', Shirt)}
      </div>
    </nav>
  );
}
