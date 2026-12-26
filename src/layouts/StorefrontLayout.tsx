import { Suspense, lazy } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { Header } from '../components/Header';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { ActiveTab } from '../types';

const AiCustomerServiceWidget = lazy(() =>
  import('../components/AiCustomerServiceWidget').then((m) => ({
    default: m.AiCustomerServiceWidget,
  }))
);

function getActiveTabFromPath(pathname: string): ActiveTab {
  if (pathname === '/pria' || pathname.startsWith('/pria/')) return 'pria';
  if (pathname === '/wanita' || pathname.startsWith('/wanita/')) return 'wanita';
  if (pathname.startsWith('/orkestra-gaya')) return 'orchestra';
  if (pathname.startsWith('/koleksi') || pathname.startsWith('/produk')) return 'garment';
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
  const { cartCount, toastMessage } = useStore();
  const activeTab = getActiveTabFromPath(location.pathname);

  const handleSelectTab = (tab: ActiveTab) => {
    if (tab === 'lookbook') navigate('/');
    else if (tab === 'pria') navigate('/pria');
    else if (tab === 'wanita') navigate('/wanita');
    else if (tab === 'orchestra') navigate('/orkestra-gaya');
    else if (tab === 'garment') navigate('/koleksi');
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
        onOpenCartDrawer={() => navigate('/keranjang')}
        onOpenSearch={() => navigate('/koleksi?focus=search')}
        isAuthenticated={Boolean(user)}
        isAdmin={isAdmin}
        onOpenAuth={() => navigate(user ? '/settings' : '/login')}
        onOpenAdmin={() => navigate('/admin/dashboard')}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 flex flex-col w-full pt-16 pb-24 md:pb-10 outline-none"
      >
        <Outlet />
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
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-primary text-surface-white font-sans text-xs font-medium shadow-xl border border-white/10 whitespace-nowrap max-w-[90vw] truncate"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
