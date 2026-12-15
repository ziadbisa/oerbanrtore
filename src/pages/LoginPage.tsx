import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Lock, LogIn, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from;

  const { isConfigured, signIn } = useAuth();
  const { showToast } = useStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Masukkan alamat email yang valid.');
      return;
    }
    if (password.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedInProfile = await signIn(trimmedEmail, password);
      showToast('Berhasil masuk ke akun Anda.');
      if (loggedInProfile?.role === 'admin') {
        const adminTarget =
          fromPath && fromPath.startsWith('/admin') ? fromPath : '/admin/dashboard';
        navigate(adminTarget, { replace: true });
      } else {
        const customerTarget =
          fromPath && !fromPath.startsWith('/admin') ? fromPath : '/';
        navigate(customerTarget, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke akun.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-14 bg-surface">
      <div className="max-w-md mx-auto flex flex-col gap-5">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Kembali"
          className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors self-start"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="bg-surface-white rounded-2xl p-6 sm:p-8 shadow-sm border border-border-subtle/60 flex flex-col gap-6">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-secondary font-bold">
              OERBANSTORE ACCOUNT
            </span>
            <h1 className="font-display text-2xl font-bold text-on-surface mt-1">
              Masuk ke Akun
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
              Masuk dengan email &amp; password Anda untuk checkout dan melacak pesanan.
            </p>
          </div>

          {!isConfigured && (
            <div className="p-3.5 rounded-xl bg-crimson-danger/10 text-crimson-danger text-xs font-medium">
              Konfigurasi Supabase belum terdeteksi di `.env`.
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="login-email" className="font-mono text-[11px] uppercase text-text-muted">
                Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="login-pass" className="font-mono text-[11px] uppercase text-text-muted">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-pass"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full h-11 pl-10 pr-11 rounded-xl bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-text-muted hover:text-on-surface"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-xs font-semibold text-crimson-danger bg-crimson-danger/10 p-3 rounded-xl">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="w-full h-12 rounded-xl bg-primary text-on-primary font-display text-sm font-bold flex items-center justify-center gap-2 hover:bg-primary-container disabled:opacity-50 transition-all"
            >
              <LogIn className="w-4 h-4" />
              <span>{submitting ? 'Memproses...' : 'Masuk'}</span>
            </button>
          </form>

          <p className="text-xs text-center text-on-surface-variant pt-2 border-t border-border-subtle">
            Belum punya akun?{' '}
            <Link
              to="/register"
              state={fromPath ? { from: fromPath } : undefined}
              className="font-bold text-primary hover:underline"
            >
              Daftar Akun Customer
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
