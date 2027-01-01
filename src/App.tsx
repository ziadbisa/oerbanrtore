import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { PrintLayout } from './layouts/PrintLayout';
import { StorefrontLayout } from './layouts/StorefrontLayout';
import { AdminRoute, GuestOnlyRoute, ProtectedRoute } from './routes/RouteGuards';

const LookbookPage = lazy(() =>
  import('./pages/LookbookPage').then((m) => ({ default: m.LookbookPage }))
);
const WishlistPage = lazy(() =>
  import('./pages/WishlistPage').then((m) => ({ default: m.WishlistPage }))
);

const AdminLayout = lazy(() =>
  import('./layouts/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const CatalogPage = lazy(() =>
  import('./pages/CatalogPage').then((m) => ({ default: m.CatalogPage }))
);
const UrbanPage = lazy(() =>
  import('./pages/UrbanPage').then((m) => ({ default: m.UrbanPage }))
);
const UrbanArticlePage = lazy(() =>
  import('./pages/UrbanArticlePage').then((m) => ({ default: m.UrbanArticlePage }))
);
const LandingPagePromoPage = lazy(() =>
  import('./pages/LandingPagePromoPage').then((m) => ({ default: m.LandingPagePromoPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

const CartPage = lazy(() => import('./pages/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const OrdersPage = lazy(() =>
  import('./pages/OrdersPage').then((m) => ({ default: m.OrdersPage }))
);
const OrderDetailPage = lazy(() =>
  import('./pages/OrderDetailPage').then((m) => ({ default: m.OrderDetailPage }))
);
const OrderInvoicePage = lazy(() =>
  import('./pages/OrderInvoicePage').then((m) => ({ default: m.OrderInvoicePage }))
);
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const AddressSettingsPage = lazy(() =>
  import('./pages/AddressSettingsPage').then((m) => ({ default: m.AddressSettingsPage }))
);
const SizeGuidePage = lazy(() =>
  import('./pages/SizeGuidePage').then((m) => ({ default: m.SizeGuidePage }))
);
const ReturnPolicyPage = lazy(() =>
  import('./pages/ReturnPolicyPage').then((m) => ({ default: m.ReturnPolicyPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const StyleOrchestraPage = lazy(() =>
  import('./pages/StyleOrchestraPage').then((m) => ({ default: m.StyleOrchestraPage }))
);
const TrackOrderPage = lazy(() =>
  import('./pages/TrackOrderPage').then((m) => ({ default: m.TrackOrderPage }))
);

const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminOrdersPage = lazy(() =>
  import('./pages/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage }))
);
const AdminOrderDetailPage = lazy(() =>
  import('./pages/admin/AdminOrderDetailPage').then((m) => ({ default: m.AdminOrderDetailPage }))
);
const AdminProductsPage = lazy(() =>
  import('./pages/admin/AdminProductsPage').then((m) => ({ default: m.AdminProductsPage }))
);
const AdminProductFormPage = lazy(() =>
  import('./pages/admin/AdminProductFormPage').then((m) => ({ default: m.AdminProductFormPage }))
);
const AdminPromosPage = lazy(() =>
  import('./pages/admin/AdminPromosPage').then((m) => ({ default: m.AdminPromosPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminSalesReportPage = lazy(() =>
  import('./pages/admin/AdminSalesReportPage').then((m) => ({ default: m.AdminSalesReportPage }))
);
const AdminCurationPage = lazy(() =>
  import('./pages/admin/AdminCurationPage').then((m) => ({ default: m.AdminCurationPage }))
);
const AdminLandingPagesPage = lazy(() =>
  import('./pages/admin/AdminLandingPagesPage').then((m) => ({ default: m.AdminLandingPagesPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center px-6">
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="font-display text-xs font-bold uppercase tracking-widest text-on-surface">
          OERBANSTORE
        </span>
        <span className="text-xs text-text-muted">Memuat halaman...</span>
      </div>
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <ScrollToTop />
      <Routes>
        {/* Dedicated Distraction-Free Promo Landing Pages (/lp/:slug) */}
        <Route path="/lp/:slug" element={<LandingPagePromoPage />} />

        {/* Storefront Public & Protected User Routes */}
        <Route element={<StorefrontLayout />}>
          <Route path="/" element={<LookbookPage />} />
          <Route path="/urban" element={<UrbanPage />} />
          <Route path="/urban/:pillar" element={<UrbanPage />} />
          <Route path="/urban/:pillar/:slug" element={<UrbanArticlePage />} />
          <Route path="/store" element={<CatalogPage />} />
          <Route path="/koleksi" element={<CatalogPage />} />
          <Route path="/pria" element={<Navigate to="/store" replace />} />
          <Route path="/wanita" element={<Navigate to="/store" replace />} />
          <Route path="/produk/:slug" element={<ProductDetailPage />} />
          <Route path="/favorit" element={<WishlistPage />} />
          <Route path="/keranjang" element={<CartPage />} />
          <Route path="/panduan-ukuran" element={<SizeGuidePage />} />
          <Route path="/kebijakan-retur" element={<ReturnPolicyPage />} />
          <Route path="/kebijakan-privasi" element={<PrivacyPolicyPage />} />
          <Route path="/syarat-ketentuan" element={<TermsPage />} />
          <Route path="/lacak-pesanan" element={<TrackOrderPage />} />
          <Route path="/lacak-pesanan/:orderNumber" element={<TrackOrderPage />} />

          {/* Recovery Link Route (outside GuestOnlyRoute so PASSWORD_RECOVERY session stays accessible) */}
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Guest-Only Auth Routes */}
          <Route element={<GuestOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/lupa-password" element={<ForgotPasswordPage />} />
          </Route>

          {/* Protected User Routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="/orkestra-gaya" element={<StyleOrchestraPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/pesanan" element={<OrdersPage />} />
            <Route path="/pesanan/:orderNumber" element={<OrderDetailPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/alamat" element={<AddressSettingsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Printable Invoice Route (Clean PrintLayout) */}
        <Route element={<ProtectedRoute />}>
          <Route element={<PrintLayout />}>
            <Route path="/pesanan/:orderNumber/invoice" element={<OrderInvoicePage />} />
          </Route>
        </Route>

        {/* Admin RBAC Console */}
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="pesanan" element={<AdminOrdersPage />} />
            <Route path="pesanan/:orderNumber" element={<AdminOrderDetailPage />} />
            <Route path="produk" element={<AdminProductsPage />} />
            <Route path="produk/baru" element={<AdminProductFormPage />} />
            <Route path="produk/:id/edit" element={<AdminProductFormPage />} />
            <Route path="laporan" element={<AdminSalesReportPage />} />
            <Route path="promo" element={<AdminPromosPage />} />
            <Route path="landing-pages" element={<AdminLandingPagesPage />} />
            <Route path="curation" element={<AdminCurationPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
          </Route>
        </Route>

        {/* Fallback */}
        <Route path="*" element={<StorefrontLayout />}>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
