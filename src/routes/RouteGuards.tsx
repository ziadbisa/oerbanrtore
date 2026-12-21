import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { OAUTH_FROM_STORAGE_KEY, useAuth } from '../context/AuthContext';
import { resolveSafePostAuthRedirect } from '../utils/security';

function consumeStoredOAuthFrom(): string | null {
  try {
    const val = window.sessionStorage.getItem(OAUTH_FROM_STORAGE_KEY);
    if (val) {
      window.sessionStorage.removeItem(OAUTH_FROM_STORAGE_KEY);
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function RouteAuthLoading() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <p className="font-mono text-xs text-text-muted uppercase tracking-wider">
          Memeriksa sesi akun...
        </p>
      </div>
    </div>
  );
}

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <RouteAuthLoading />;

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  return (
    <>
      <SeoHead title="Akun Pelanggan — OerbanStore" noindex />
      <Outlet />
    </>
  );
}

export function GuestOnlyRoute() {
  const { user, isAdmin, loading, profile } = useAuth();
  const location = useLocation();

  if (loading || (user && !profile)) return <RouteAuthLoading />;

  if (user) {
    const stateFrom = (location.state as { from?: string } | null)?.from;
    const from = stateFrom || consumeStoredOAuthFrom();
    const target = resolveSafePostAuthRedirect(from, isAdmin);
    return <Navigate to={target} replace />;
  }

  return (
    <>
      <SeoHead title="Akun Pelanggan — OerbanStore" noindex />
      <Outlet />
    </>
  );
}

export function AdminRoute() {
  const { user, profile, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) return <RouteAuthLoading />;

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  if (!isAdmin) {
    return (
      <section className="min-h-[70vh] w-full px-4 py-16 flex items-center justify-center bg-surface">
        <div className="max-w-md w-full bg-surface-white rounded-2xl p-7 shadow-sm border border-border-subtle text-center flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-crimson-danger/10 text-crimson-danger flex items-center justify-center">
            <Shield className="w-7 h-7" />
          </div>
          <h1 className="font-display text-xl font-bold text-on-surface">
            403 — Akses Terbatas
          </h1>
          <p className="text-sm text-on-surface-variant">
            Halaman ini hanya dapat diakses oleh akun ber-role <strong>admin</strong>. Akun Anda (
            <span className="font-mono">{profile?.email}</span>) memiliki role{' '}
            <span className="font-mono">{profile?.role || 'customer'}</span>.
          </p>
          <Link
            to="/"
            className="h-11 px-6 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center"
          >
            Kembali ke Toko
          </Link>
        </div>
      </section>
    );
  }

  return (
    <>
      <SeoHead title="Akun Pelanggan — OerbanStore" noindex />
      <Outlet />
    </>
  );
}
