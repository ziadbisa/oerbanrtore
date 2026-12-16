import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, CheckCircle2, AlertCircle, KeyRound } from 'lucide-react';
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
      <div className="w-full max-w-md bg-surface-elevated border border-border-subtle rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center">
              <KeyRound className="w-5 h-5 text-on-surface" />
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
            className="text-xs font-medium text-text-muted hover:text-on-surface inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Masuk
          </Link>
        </div>

        {!isConfigured && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
            Konfigurasi Supabase belum terdeteksi di `.env`. Pemulihan password membutuhkan koneksi Supabase.
          </div>
        )}

        {sentTo ? (
          <div className="flex flex-col gap-4">
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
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
              className="w-full h-11 rounded-xl bg-inverse-surface text-inverse-on-surface text-sm font-semibold flex items-center justify-center hover:opacity-90 transition-opacity"
            >
              Kembali ke Halaman Masuk
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <p className="text-xs text-text-muted leading-relaxed">
              Masukkan email akun UrbanStore yang terdaftar. Kami akan mengirimkan tautan aman untuk membuat password baru.
            </p>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="forgot-email" className="font-mono text-[11px] uppercase text-text-muted">
                Email Terdaftar
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy || !isConfigured}
                  placeholder="nama@email.com"
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface focus:outline-none focus:border-on-surface"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !isConfigured}
              className="w-full h-11 rounded-xl bg-inverse-surface text-inverse-on-surface text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {busy ? 'Mengirim tautan...' : 'Kirim Link Reset Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
