import { Suspense, lazy } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { BottomNav } from '../components/BottomNav';
import { Header } from '../components/Header';
import { StorefrontFooter } from '../components/StorefrontFooter';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { ActiveTab } from '../types';

const AiCustomerServiceWidget = lazy(() =>
  import('../components/AiCustomerServiceWidget').then((m) => ({
    default: m.AiCustomerServiceWidget,
  }))
);

function getActiveTabFromPath(pathname: string): ActiveTab {
  if (pathname === '/urban' || pathname.startsWith('/urban/')) return 'urban';
  if (pathname === '/store' || pathname.startsWith('/store/') || pathname.startsWith('/koleksi') || pathname.startsWith('/produk')) return 'store';
  if (pathname.startsWith('/orkestra-gaya')) return 'orchestra';
  if (pathname.startsWith('/favorit')) return 'wishlist';
  if (pathname.startsWith('/keranjang')) return 'cart';
  if (pathname.startsWith('/checkout')) return 'pay';
  if (pathname.startsWith('/pesanan')) return 'orders';
  if (pathname.startsWith('/panduan-ukuran')) return 'size';
  if (pathname.startsWith('/settings')) return 'settings';
  if (pathname.startsWith('/login') || pathname.startsWith('/register')) return 'auth';
  if (pathname.startsWith('/admin')) return 'admin';
  return 'lookbook';
}

export function StorefrontLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin } = useAuth();
  const { cartCount, wishlistIds, storeSettings } = useStore();
  const { toastMessage } = useToast();
  const activeTab = getActiveTabFromPath(location.pathname);
  const operationalStatus = storeSettings.storefront.operationalStatus;

  const handleSelectTab = (tab: ActiveTab) => {
    if (tab === 'lookbook') navigate('/');
    else if (tab === 'urban') navigate('/urban');
    else if (tab === 'store') navigate('/store');
    else if (tab === 'orchestra') navigate('/orkestra-gaya');
    else if (tab === 'wishlist') navigate('/favorit');
    else if (tab === 'garment') navigate('/store');
    else if (tab === 'cart') navigate('/keranjang');
    else if (tab === 'pay') navigate('/checkout');
    else if (tab === 'orders') navigate('/pesanan');
    else if (tab === 'size') navigate('/panduan-ukuran');
    else if (tab === 'settings') navigate('/settings');
    else if (tab === 'auth') navigate('/login');
    else if (tab === 'admin') navigate('/admin/dashboard');
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-primary focus:text-on-primary focus:font-display focus:text-xs focus:font-bold focus:shadow-xl"
      >
        Lewati ke konten utama
      </a>

      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        cartCount={cartCount}
        wishlistCount={wishlistIds.length}
        onOpenCartDrawer={() => navigate('/keranjang')}
        onOpenSearch={() => navigate('/store?focus=search')}
        isAuthenticated={Boolean(user)}
        isAdmin={isAdmin}
        onOpenAuth={() => navigate(user ? '/settings' : '/login')}
        onOpenAdmin={() => navigate('/admin/dashboard')}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 flex flex-col w-full pt-16 pb-20 md:pb-0 outline-none"
      >
        {operationalStatus !== 'open' && (
          <div
            role="status"
            className="w-full bg-amber-500/15 border-b border-amber-500/35 px-4 sm:px-6 py-2.5 text-amber-950"
          >
            <div className="max-w-6xl mx-auto flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-center">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                <strong className="font-display uppercase tracking-wider mr-1.5">
                  {operationalStatus === 'maintenance'
                    ? 'Mode Maintenance:'
                    : 'Toko Tutup Sementara:'}
                </strong>
                {storeSettings.storefront.maintenanceMessage}
              </span>
            </div>
          </div>
        )}
        <div className="flex-1 flex flex-col">
          <Outlet />
        </div>
        <StorefrontFooter />
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        isAuthenticated={Boolean(user)}
        isAdmin={isAdmin}
        onOpenAdmin={() => navigate('/admin/dashboard')}
      />

      <Suspense fallback={null}>
        <AiCustomerServiceWidget />
      </Suspense>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-36 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-primary text-surface-white font-sans text-xs font-medium shadow-xl border border-white/10 max-w-[90vw] whitespace-normal text-center"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
