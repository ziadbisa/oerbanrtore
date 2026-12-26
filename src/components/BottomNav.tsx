import { Link } from 'react-router-dom';
import { Compass, LayoutGrid, ShoppingBag } from 'lucide-react';
import { ActiveTab } from '../types';
import { BuildingCrestLogo } from './BuildingCrestLogo';

interface BottomNavProps {
  activeTab: ActiveTab;
  onSelectTab?: (tab: ActiveTab) => void;
  isAuthenticated: boolean;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
}

export function BottomNav({ activeTab, isAuthenticated }: BottomNavProps) {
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
      <div className="grid grid-cols-[1fr_auto_1fr] items-center h-16 px-4 gap-4">
        {renderTab('urban', '/urban', 'Urban', Compass)}

        {isAuthenticated ? (
          <Link
            to="/orkestra-gaya"
            aria-label="Orkestra AI — Fitur Spesial Member"
            title="Orkestra AI (Member)"
            aria-current={activeTab === 'orchestra' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center min-h-[44px] rounded-xl transition-all duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-primary ${
              activeTab === 'orchestra'
                ? 'px-3 py-1 bg-primary/5 backdrop-blur-xs shadow-sm ring-1 ring-primary/15 text-primary font-bold'
                : 'px-3 text-on-surface-variant hover:text-primary'
            }`}
          >
            <BuildingCrestLogo className="w-[20px] h-[24px]" />
            <span className="font-display text-[9px] uppercase tracking-wider mt-0.5 whitespace-nowrap">
              Orkestra AI
            </span>
          </Link>
        ) : (
          <div aria-hidden="true" className="flex items-center justify-center px-3">
            <BuildingCrestLogo className="w-[24px] h-[30px]" />
          </div>
        )}

        {renderTab('store', '/store', 'Store', ShoppingBag)}
      </div>
    </nav>
  );
}
