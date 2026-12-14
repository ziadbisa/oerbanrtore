import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AiCustomerServiceWidget } from '../components/AiCustomerServiceWidget';
import { BottomNav } from '../components/BottomNav';
import { Header } from '../components/Header';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { ActiveTab } from '../types';

function getActiveTabFromPath(pathname: string): ActiveTab {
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
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        cartCount={cartCount}
        onOpenCartDrawer={() => navigate('/keranjang')}
        onOpenSearch={() => navigate('/koleksi?focus=search')}
        onOpenProfile={() => navigate(user ? '/settings/alamat' : '/login')}
        onOpenSizeCheck={() => navigate('/panduan-ukuran')}
        isAuthenticated={Boolean(user)}
        isAdmin={isAdmin}
        onOpenOrders={() => navigate('/pesanan')}
        onOpenAuth={() => navigate(user ? '/settings' : '/login')}
        onOpenAdmin={() => navigate('/admin/dashboard')}
      />

      <main className="flex-1 flex flex-col w-full pt-16 pb-20 md:pb-8">
        <Outlet />
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        isAdmin={isAdmin}
        onOpenAdmin={() => navigate('/admin/dashboard')}
      />

      <AiCustomerServiceWidget />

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
