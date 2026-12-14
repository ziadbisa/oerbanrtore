import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Lock, LogIn, LogOut, Mail, Package, Shield, User, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthViewProps {
  onBack: () => void;
  onNavigateHome: (redirectTo?: string) => void;
  onNavigateOrders: () => void;
  onNavigateAdmin: () => void;
  onNotify: (msg: string) => void;
}

export function AuthView({
  onBack,
  onNavigateHome,
  onNavigateOrders,
  onNavigateAdmin,
  onNotify,
}: AuthViewProps) {
  const location = useLocation();
  const redirectTarget = (location.state as { from?: string } | null)?.from;
  const { user, profile, isAdmin, isConfigured, signIn, signUp, signOut } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [customerName, setCustomerName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Masukkan alamat email yang valid.');
      return;
    }
    if (password.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }
    if (mode === 'register' && customerName.trim().length < 2) {
      setError('Masukkan nama lengkap Anda.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(trimmedEmail, password);
        onNotify('Berhasil masuk ke akun Anda.');
        onNavigateHome(redirectTarget);
      } else {
        const result = await signUp(trimmedEmail, password, customerName);
        if (result.needsConfirmation) {
          setInfoMessage(
            'Pendaftaran berhasil! Cek email Anda untuk verifikasi sebelum masuk.'
          );
          setMode('login');
        } else {
          onNotify('Akun customer berhasil dibuat dan langsung masuk.');
          onNavigateHome(redirectTarget);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan autentikasi.');
    } finally {
      setSubmitting(false);
    }
  };

  if (user && profile) {
    return (
      <section className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-14 bg-surface">
        <div className="max-w-lg mx-auto flex flex-col gap-5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali"
            className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors self-start"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="bg-surface-white rounded-2xl p-6 sm:p-8 shadow-sm border border-border-subtle/60 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-primary text-on-primary flex items-center justify-center shrink-0">
                  {isAdmin ? <Shield className="w-6 h-6 text-volt-accent" /> : <User className="w-6 h-6" />}
                </div>
                <div>
                  <h1 className="font-display text-xl font-bold text-on-surface">
                    {profile.customerName || 'Akun OerbanStore'}
                  </h1>
                  <p className="font-mono text-xs text-text-muted">{profile.email}</p>
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-full font-mono text-[11px] font-bold uppercase tracking-wider ${
                  isAdmin
                    ? 'bg-volt-accent text-primary'
                    : 'bg-surface-container text-on-surface'
                }`}
              >
                {profile.role}
              </span>
            </div>

            <div className="flex flex-col gap-2.5 pt-2 border-t border-border-subtle">
              {isAdmin && (
                <button
                  type="button"
                  onClick={onNavigateAdmin}
                  className="w-full h-11 rounded-xl bg-volt-accent text-primary font-display text-sm font-bold flex items-center justify-center gap-2 hover:brightness-95 transition-all"
                >
                  <Shield className="w-4 h-4" />
                  <span>Buka Dashboard Admin</span>
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateOrders}
                className="w-full h-11 rounded-xl bg-surface-container text-on-surface font-display text-sm font-bold flex items-center justify-center gap-2 hover:bg-surface-container-high transition-colors"
              >
                <Package className="w-4 h-4" />
                <span>Pesanan Saya &amp; Invoice</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateHome()}
                className="w-full h-11 rounded-xl bg-primary text-on-primary font-display text-sm font-bold hover:bg-primary-container transition-colors"
              >
                Lanjut Belanja
              </button>
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  onNotify('Anda telah keluar dari akun.');
                }}
                className="w-full h-11 rounded-xl bg-surface-container text-crimson-danger font-display text-sm font-bold flex items-center justify-center gap-2 hover:bg-surface-container-high transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-14 bg-surface">
      <div className="max-w-md mx-auto flex flex-col gap-5">
        <button
          type="button"
          onClick={onBack}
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
              {mode === 'login' ? 'Masuk ke Akun' : 'Daftar Akun Baru'}
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
              {mode === 'login'
                ? 'Masuk sebagai Customer untuk checkout & riwayat pesanan, atau Admin untuk kelola toko.'
                : 'Akun baru otomatis terdaftar sebagai Customer. Simpan keranjang & lacak pesanan Anda.'}
            </p>
          </div>

          {!isConfigured && (
            <div className="p-3.5 rounded-xl bg-crimson-danger/10 text-crimson-danger text-xs font-medium">
              Konfigurasi Supabase belum terdeteksi di `.env` (`supabase_project_url` &amp; `supabase_publishable_key`).
            </div>
          )}

          {/* Tab Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-container">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`h-10 rounded-lg font-display text-xs font-bold uppercase tracking-wider transition-all ${
                mode === 'login'
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`h-10 rounded-lg font-display text-xs font-bold uppercase tracking-wider transition-all ${
                mode === 'register'
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Daftar
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {mode === 'register' && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="auth-name" className="font-mono text-[11px] uppercase text-text-muted">
                  Nama Lengkap
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-name"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nama lengkap Anda"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-surface-container text-sm text-on-surface focus:outline-2 focus:outline-primary"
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
                  id="auth-email"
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
              <label htmlFor="auth-pass" className="font-mono text-[11px] uppercase text-text-muted">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-pass"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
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

            {infoMessage && (
              <p className="text-xs font-semibold text-secondary bg-secondary/10 p-3 rounded-xl">
                {infoMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="w-full h-12 rounded-xl bg-primary text-on-primary font-display text-sm font-bold flex items-center justify-center gap-2 hover:bg-primary-container disabled:opacity-50 transition-all"
            >
              {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              <span>
                {submitting
                  ? 'Memproses...'
                  : mode === 'login'
                    ? 'Masuk'
                    : 'Buat Akun Customer'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
