import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Mail,
  User,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { resolveSafePostAuthRedirect } from '../utils/security';

interface GoogleAuthCardProps {
  mode: 'login' | 'register';
}

function GoogleLogoIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function GoogleAuthCard({ mode }: GoogleAuthCardProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const searchRedirect = new URLSearchParams(location.search).get('redirect') || undefined;
  const fromPath = (location.state as { from?: string } | null)?.from || searchRedirect;

  const { isConfigured, signIn, signUp, signInWithGoogle } = useAuth();
  const { showToast } = useStore();

  const [customerName, setCustomerName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submittingGoogle, setSubmittingGoogle] = useState(false);
  const [submittingManual, setSubmittingManual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<'name' | 'email' | 'password' | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const isRegister = mode === 'register';
  const busy = submittingGoogle || submittingManual;

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const oauthError = params.get('error_description') || params.get('error');
    if (oauthError) {
      setError(decodeURIComponent(oauthError));
    }
  }, [location.search]);

  const handleGoogleContinue = async () => {
    setError(null);
    setInfoMessage(null);
    setSubmittingGoogle(true);
    try {
      await signInWithGoogle(fromPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulai autentikasi Google.');
      setSubmittingGoogle(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInvalidField(null);
    setInfoMessage(null);

    if (isRegister && customerName.trim().length < 2) {
      setInvalidField('name');
      setError('Masukkan nama lengkap Anda (minimal 2 karakter).');
      nameInputRef.current?.focus();
      return;
    }

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setInvalidField('email');
      setError('Masukkan alamat email yang valid.');
      emailInputRef.current?.focus();
      return;
    }
    const minPasswordLen = isRegister ? 8 : 6;
    if (password.length < minPasswordLen) {
      setInvalidField('password');
      setError(`Password minimal ${minPasswordLen} karakter.`);
      passwordInputRef.current?.focus();
      return;
    }

    setSubmittingManual(true);
    try {
      if (isRegister) {
        const result = await signUp(trimmedEmail, password, customerName);
        if (result.needsConfirmation) {
          setInfoMessage('Pendaftaran berhasil! Cek email Anda untuk verifikasi sebelum masuk.');
        } else {
          showToast('Akun customer berhasil dibuat dan langsung masuk.');
          navigate(resolveSafePostAuthRedirect(fromPath, false), { replace: true });
        }
      } else {
        const loggedInProfile = await signIn(trimmedEmail, password);
        showToast('Berhasil masuk ke akun Anda.');
        navigate(
          resolveSafePostAuthRedirect(fromPath, loggedInProfile?.role === 'admin'),
          { replace: true }
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRegister
            ? 'Gagal mendaftarkan akun.'
            : 'Gagal masuk ke akun.'
      );
    } finally {
      setSubmittingManual(false);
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

        <div className="bg-surface-white rounded-2xl p-6 sm:p-8 shadow-sm border border-border-subtle/60 flex flex-col gap-5">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-secondary font-bold">
              {isRegister ? 'CUSTOMER REGISTRATION' : 'OERBANSTORE ACCOUNT'}
            </span>
            <h1 className="font-display text-2xl font-bold text-on-surface mt-1">
              {isRegister ? 'Daftar Akun Baru' : 'Masuk ke OerbanStore'}
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
              {isRegister
                ? 'Daftar cepat dengan Google atau isi email & password manual di bawah.'
                : 'Masuk dengan Google atau gunakan email & password Anda.'}
            </p>
          </div>

          {!isConfigured && (
            <div className="p-3.5 rounded-xl bg-crimson-danger/10 text-crimson-danger text-xs font-medium">
              Konfigurasi Supabase belum terdeteksi di `.env`.
            </div>
          )}

          {error && (
            <div
              id="auth-form-error"
              role="alert"
              className="p-3.5 rounded-xl bg-crimson-danger/10 border border-crimson-danger/25 text-crimson-danger text-xs font-semibold"
            >
              {error}
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              aria-live="polite"
              className="p-3.5 rounded-xl bg-emerald-primary/10 border border-emerald-primary/25 text-emerald-primary text-xs font-semibold"
            >
              {infoMessage}
            </div>
          )}

          {/* Google OAuth CTA */}
          <button
            type="button"
            disabled={!isConfigured || busy}
            onClick={handleGoogleContinue}
            className="w-full h-12 px-5 rounded-xl bg-surface-white hover:bg-surface-container-low border border-border-strong text-on-surface font-display text-sm font-bold inline-flex items-center justify-center gap-3 shadow-xs transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
          >
            {submittingGoogle ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
                <span>Menghubungkan ke Google...</span>
              </>
            ) : (
              <>
                <GoogleLogoIcon />
                <span>Lanjutkan dengan Google</span>
              </>
            )}
          </button>

          {/* Divider */}
          <div className="relative flex items-center justify-center">
            <span className="h-px w-full bg-border-subtle" />
            <span className="px-3 bg-surface-white font-mono text-[10px] uppercase tracking-wider text-text-muted whitespace-nowrap">
              atau dengan email
            </span>
            <span className="h-px w-full bg-border-subtle" />
          </div>

          {/* Manual Email & Password Form */}
          <form onSubmit={handleManualSubmit} className="flex flex-col gap-3.5">
            {isRegister && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="auth-name" className="font-mono text-[11px] uppercase text-text-muted">
                  Nama Lengkap
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={nameInputRef}
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    aria-invalid={invalidField === 'name'}
                    aria-describedby={invalidField === 'name' ? 'auth-form-error' : undefined}
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      if (invalidField === 'name') setInvalidField(null);
                    }}
                    disabled={busy}
                    placeholder="Nama lengkap Anda"
                    className={`w-full h-11 pl-10 pr-3.5 rounded-xl bg-surface-container-low border text-sm text-on-surface ${
                      invalidField === 'name' ? 'border-crimson-danger' : 'border-border-subtle'
                    }`}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="auth-email" className="font-mono text-[11px] uppercase text-text-muted">
                Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={emailInputRef}
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={invalidField === 'email'}
                  aria-describedby={invalidField === 'email' ? 'auth-form-error' : undefined}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (invalidField === 'email') setInvalidField(null);
                  }}
                  disabled={busy}
                  placeholder="nama@email.com"
                  className={`w-full h-11 pl-10 pr-3.5 rounded-xl bg-surface-container-low border text-sm text-on-surface ${
                    invalidField === 'email' ? 'border-crimson-danger' : 'border-border-subtle'
                  }`}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="auth-password" className="font-mono text-[11px] uppercase text-text-muted">
                  Password
                </label>
                {!isRegister && (
                  <Link
                    to="/lupa-password"
                    className="text-xs font-medium text-on-surface underline hover:opacity-75"
                  >
                    Lupa password?
                  </Link>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={passwordInputRef}
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  aria-invalid={invalidField === 'password'}
                  aria-describedby={invalidField === 'password' ? 'auth-form-error' : undefined}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (invalidField === 'password') setInvalidField(null);
                  }}
                  disabled={busy}
                  placeholder={isRegister ? 'Minimal 8 karakter' : 'Minimal 6 karakter'}
                  className={`w-full h-11 pl-10 pr-11 rounded-xl bg-surface-container-low border text-sm text-on-surface ${
                    invalidField === 'password' ? 'border-crimson-danger' : 'border-border-subtle'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-text-muted hover:text-on-surface absolute right-1.5 top-1/2 -translate-y-1/2"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={!isConfigured || busy}
              className="w-full h-12 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 mt-1 cursor-pointer"
            >
              {isRegister ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
              <span>
                {submittingManual
                  ? 'Memproses...'
                  : isRegister
                    ? 'Daftar Sekarang'
                    : 'Masuk dengan Email'}
              </span>
            </button>
          </form>

          <p className="text-xs text-center text-on-surface-variant pt-2 border-t border-border-subtle">
            {isRegister ? (
              <>
                Sudah punya akun?{' '}
                <Link
                  to="/login"
                  state={fromPath ? { from: fromPath } : undefined}
                  className="font-bold text-primary hover:underline"
                >
                  Masuk ke Akun
                </Link>
              </>
            ) : (
              <>
                Belum punya akun?{' '}
                <Link
                  to="/register"
                  state={fromPath ? { from: fromPath } : undefined}
                  className="font-bold text-primary hover:underline"
                >
                  Daftar Akun Customer
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
