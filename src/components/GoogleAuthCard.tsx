import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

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
  const fromPath = (location.state as { from?: string } | null)?.from;

  const { isConfigured, signInWithGoogle } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const oauthError = params.get('error_description') || params.get('error');
    if (oauthError) {
      setError(decodeURIComponent(oauthError));
    }
  }, [location.search]);

  const handleGoogleContinue = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle(fromPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulai autentikasi Google.');
      setSubmitting(false);
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-10 lg:py-16 bg-surface">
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
              {mode === 'register' ? 'Daftar atau Masuk Cepat' : 'Masuk ke OerbanStore'}
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-1.5 leading-relaxed">
              Satu klik dengan akun Google untuk masuk atau mendaftar otomatis. Role{' '}
              <strong className="text-on-surface">Customer</strong> masuk ke Beranda, sedangkan{' '}
              <strong className="text-on-surface">Admin</strong> diarahkan langsung ke Dashboard Admin.
            </p>
          </div>

          {!isConfigured && (
            <div className="p-3.5 rounded-xl bg-crimson-danger/10 text-crimson-danger text-xs font-medium">
              Konfigurasi Supabase belum terdeteksi di `.env`.
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-crimson-danger/10 border border-crimson-danger/25 text-crimson-danger text-xs font-semibold">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={!isConfigured || submitting}
            onClick={handleGoogleContinue}
            className="w-full h-12 px-5 rounded-xl bg-surface-white hover:bg-surface-container-low border border-border-strong text-on-surface font-display text-sm font-bold inline-flex items-center justify-center gap-3 shadow-xs transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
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

          <div className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle/60 flex items-start gap-2.5 text-[11px] text-on-surface-variant leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-primary shrink-0 mt-0.5" />
            <span>
              Autentikasi aman melalui Google OAuth 2.0 &amp; Supabase Auth. Akun baru otomatis mendapat hak akses Customer, sementara akun terdaftar dengan role Admin tetap terjaga.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
