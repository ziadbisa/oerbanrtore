import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
} from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { validatePasswordChange } from '../utils/adminSettings';

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, loading, isAdmin, isConfigured, updatePassword } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validation = validatePasswordChange(newPassword, confirmPassword);
    if (validation.valid === false) {
      setError(validation.error);
      return;
    }

    setBusy(true);
    try {
      await updatePassword(newPassword);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <SeoHead title="Atur Password Baru — OerbanStore" noindex />
      <div className="w-full max-w-md bg-surface-white border border-border-subtle rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center">
            <KeyRound className="w-5 h-5 text-on-surface" aria-hidden="true" />
          </div>
          <div>
            <span className="font-mono text-[10px] uppercase tracking-widest text-text-muted block">
              Keamanan Akun
            </span>
            <h1 className="font-display font-bold text-xl tracking-tight text-on-surface">
              Atur Password Baru
            </h1>
          </div>
        </div>

        {!isConfigured ? (
          <div
            role="alert"
            className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs"
          >
            Konfigurasi Supabase belum terdeteksi di `.env`.
          </div>
        ) : loading ? (
          <div
            role="status"
            aria-live="polite"
            className="py-10 flex flex-col items-center justify-center gap-3 text-text-muted"
          >
            <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
            <span className="text-xs font-medium">Memverifikasi tautan pemulihan...</span>
          </div>
        ) : done ? (
          <div className="flex flex-col gap-4">
            <div
              role="status"
              aria-live="polite"
              className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-3"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold mb-1">Password berhasil diperbarui</p>
                <p>
                  Password baru Anda sudah aktif. Anda dapat langsung melanjutkan berbelanja di OerbanStore.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate(isAdmin ? '/admin/dashboard' : '/', { replace: true })}
              className="w-full h-11 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-primary-container transition-colors"
            >
              Lanjutkan ke {isAdmin ? 'Dashboard Admin' : 'Beranda'}
            </button>
          </div>
        ) : !user ? (
          <div className="flex flex-col gap-4">
            <div
              role="alert"
              className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
              <div>
                <p className="font-semibold mb-1">Tautan reset tidak valid atau kedaluwarsa</p>
                <p>
                  Buka tautan terbaru yang dikirim ke email Anda, atau ajukan ulang link reset password.
                </p>
              </div>
            </div>
            <Link
              to="/lupa-password"
              className="w-full h-11 rounded-xl bg-primary text-on-primary text-sm font-semibold flex items-center justify-center hover:bg-primary-container transition-colors"
            >
              Kirim Ulang Link Reset Password
            </Link>
            <Link
              to="/login"
              className="w-full h-11 rounded-xl border border-border-strong text-sm font-medium text-on-surface flex items-center justify-center hover:bg-surface-container-low transition-colors"
            >
              Kembali ke Halaman Masuk
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Buat password baru untuk akun{' '}
              <span className="font-mono font-semibold text-on-surface">{user.email}</span>.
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
              <label htmlFor="reset-new-password" className="font-mono text-[11px] uppercase text-text-muted">
                Password Baru
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="reset-new-password"
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  aria-invalid={Boolean(error)}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={busy}
                  placeholder="Minimal 8 karakter"
                  className="w-full h-11 pl-10 pr-11 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'Sembunyikan password baru' : 'Tampilkan password baru'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-text-muted hover:text-on-surface"
                >
                  {showNew ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="reset-confirm-password" className="font-mono text-[11px] uppercase text-text-muted">
                Konfirmasi Password Baru
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="reset-confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  aria-invalid={Boolean(error)}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={busy}
                  placeholder="Ulangi password baru"
                  className="w-full h-11 pl-10 pr-11 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-text-muted hover:text-on-surface"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-primary-container disabled:opacity-50 transition-colors"
            >
              {busy ? 'Menyimpan...' : 'Simpan Password Baru'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
