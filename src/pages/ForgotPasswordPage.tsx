import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, CheckCircle2, AlertCircle, KeyRound } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';

export const ForgotPasswordPage: React.FC = () => {
  const { sendPasswordResetEmail, isConfigured } = useAuth();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Masukkan alamat email yang terdaftar.');
      return;
    }

    setBusy(true);
    try {
      await sendPasswordResetEmail(trimmed);
      setSentTo(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim tautan reset password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <SeoHead title="Lupa Password — OerbanStore" noindex />
      <div className="w-full max-w-md bg-surface-white border border-border-subtle rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center">
              <KeyRound className="w-5 h-5 text-on-surface" aria-hidden="true" />
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-widest text-text-muted block">
                Pemulihan Akun
              </span>
              <h1 className="font-display font-bold text-xl tracking-tight text-on-surface">
                Lupa Password
              </h1>
            </div>
          </div>
          <Link
            to="/login"
            className="min-h-8 px-2 text-xs font-medium text-text-muted hover:text-on-surface inline-flex items-center gap-1 rounded-lg"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Masuk
          </Link>
        </div>

        {!isConfigured && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs"
          >
            Konfigurasi Supabase belum terdeteksi di `.env`. Pemulihan password membutuhkan koneksi Supabase.
          </div>
        )}

        {sentTo ? (
          <div className="flex flex-col gap-4">
            <div
              role="status"
              aria-live="polite"
              className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-3"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold mb-1">Link reset password dikirim</p>
                <p>
                  Jika email <span className="font-mono font-semibold">{sentTo}</span> terdaftar, kami telah mengirimkan tautan untuk mengatur ulang password ke kotak masuk atau folder spam Anda.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSentTo(null);
                setError(null);
              }}
              className="w-full h-11 rounded-xl border border-border-strong text-sm font-medium text-on-surface hover:bg-surface-container-low transition-colors"
            >
              Kirim ulang ke email lain
            </button>

            <Link
              to="/login"
              className="w-full h-11 rounded-xl bg-primary text-on-primary text-sm font-semibold flex items-center justify-center hover:bg-primary-container transition-colors"
            >
              Kembali ke Halaman Masuk
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Masukkan email akun OerbanStore yang terdaftar. Kami akan mengirimkan tautan aman untuk membuat password baru.
            </p>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-crimson-danger/10 border border-crimson-danger/25 text-crimson-danger text-xs font-semibold flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="forgot-email" className="font-mono text-[11px] uppercase text-text-muted">
                Email Terdaftar
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={Boolean(error)}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy || !isConfigured}
                  placeholder="nama@email.com"
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !isConfigured}
              className="w-full h-11 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-primary-container disabled:opacity-50 transition-colors"
            >
              {busy ? 'Mengirim tautan...' : 'Kirim Link Reset Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
