import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crown,
  KeyRound,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useStore } from '../../../context/StoreContext';
import { supabase } from '../../../lib/supabase';
import {
  addAdminByEmailOwnerRpc,
  fetchAdminAccountsOwnerRpc,
  removeAdminOwnerRpc,
} from '../../../services/supabaseApi';
import type { AdminAccountRecord } from '../../../types';
import { validatePasswordChange } from '../../../utils/adminSettings';

export function AdminSecurityTab() {
  const { user, profile, isOwner, refreshProfile } = useAuth();
  const { showToast } = useStore();

  const [adminName, setAdminName] = useState(profile?.customerName || 'Admin OerbanStore');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [updatingSecurity, setUpdatingSecurity] = useState(false);

  const [adminAccounts, setAdminAccounts] = useState<AdminAccountRecord[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [adminManageBusy, setAdminManageBusy] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [adminManageStatus, setAdminManageStatus] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (profile?.customerName) {
      setAdminName(profile.customerName);
    }
  }, [profile?.customerName]);

  useEffect(() => {
    if (!isOwner) return;
    let mounted = true;
    setLoadingAdmins(true);
    fetchAdminAccountsOwnerRpc()
      .then((list) => {
        if (mounted) setAdminAccounts(list);
      })
      .catch((err) => {
        if (mounted) {
          setAdminManageStatus({
            type: 'err',
            text: err instanceof Error ? err.message : 'Gagal memuat daftar akun admin.',
          });
        }
      })
      .finally(() => {
        if (mounted) setLoadingAdmins(false);
      });
    return () => {
      mounted = false;
    };
  }, [isOwner]);

  const handleUpdateAdminSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);
    setUpdatingSecurity(true);
    try {
      if (supabase && user && adminName.trim()) {
        await supabase
          .from('profiles')
          .update({ customer_name: adminName.trim() })
          .eq('id', user.id);
        await refreshProfile();
      }

      if (newPassword || confirmPassword) {
        const check = validatePasswordChange(newPassword, confirmPassword);
        if (check.valid === false) {
          setPasswordStatus({ type: 'err', text: check.error });
          return;
        }
        if (!supabase) {
          setPasswordStatus({
            type: 'err',
            text: 'Supabase belum aktif untuk mengubah kata sandi.',
          });
          return;
        }
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) {
          setPasswordStatus({ type: 'err', text: error.message });
          return;
        }
        setNewPassword('');
        setConfirmPassword('');
      }

      setPasswordStatus({
        type: 'ok',
        text: 'Profil admin & pengaturan keamanan berhasil diperbarui.',
      });
      showToast('Keamanan akun admin diperbarui.');
    } catch (err) {
      setPasswordStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui akun admin.',
      });
    } finally {
      setUpdatingSecurity(false);
    }
  };

  const handleAddAdminAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminManageStatus(null);
    const trimmed = newAdminEmail.trim().toLowerCase();
    if (!trimmed) {
      setAdminManageStatus({
        type: 'err',
        text: 'Masukkan email akun yang ingin dijadikan admin.',
      });
      return;
    }
    setAdminManageBusy(true);
    try {
      const added = await addAdminByEmailOwnerRpc(trimmed);
      setAdminAccounts((prev) => {
        const filtered = prev.filter((item) => item.id !== added.id);
        return [...filtered, added].sort((a, b) => Number(b.isOwner) - Number(a.isOwner));
      });
      setNewAdminEmail('');
      setAdminManageStatus({
        type: 'ok',
        text: `${added.email} berhasil ditambahkan sebagai Admin.`,
      });
      showToast(`${added.email} kini menjadi Admin.`);
    } catch (err) {
      setAdminManageStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menambahkan admin.',
      });
    } finally {
      setAdminManageBusy(false);
    }
  };

  const handleRemoveAdminAccount = async (target: AdminAccountRecord) => {
    setAdminManageStatus(null);
    setAdminManageBusy(true);
    try {
      await removeAdminOwnerRpc(target.id);
      setAdminAccounts((prev) => prev.filter((item) => item.id !== target.id));
      setConfirmRemoveId(null);
      setAdminManageStatus({
        type: 'ok',
        text: `Akses admin untuk ${target.email} telah dicabut.`,
      });
      showToast(`Akses admin ${target.email} dicabut.`);
    } catch (err) {
      setAdminManageStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mencabut akses admin.',
      });
    } finally {
      setAdminManageBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <form
        onSubmit={handleUpdateAdminSecurity}
        className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-5"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-border-subtle/60">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-on-surface" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-on-surface">
              Profil Admin &amp; Keamanan Akun
            </h2>
          </div>
          <span className="px-3 py-1 rounded-full bg-primary text-volt-accent font-mono text-[10px] font-bold uppercase inline-flex items-center gap-1.5">
            {isOwner && <Crown className="w-3 h-3" aria-hidden="true" />}
            {isOwner ? 'Role: OWNER (SUPER ADMIN)' : 'Role: ADMIN'}
          </span>
        </div>

        {passwordStatus && (
          <div
            role={passwordStatus.type === 'err' ? 'alert' : 'status'}
            className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              passwordStatus.type === 'ok'
                ? 'bg-emerald-primary/10 text-emerald-primary border border-emerald-primary/25'
                : 'bg-crimson-danger/10 text-crimson-danger border border-crimson-danger/25'
            }`}
          >
            {passwordStatus.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{passwordStatus.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Nama Admin
            </span>
            <input
              type="text"
              autoComplete="name"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Email Admin (Read-Only)
            </span>
            <input
              type="email"
              readOnly
              value={user?.email || profile?.email || ''}
              className="w-full h-10 px-3 rounded-xl bg-surface-container border border-border-subtle text-sm text-text-muted"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Kata Sandi Baru (Opsional)
            </span>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Konfirmasi Kata Sandi Baru
            </span>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi kata sandi baru"
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>
        </div>

        <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface-variant flex flex-col gap-1.5">
          <span className="font-display font-bold text-on-surface">
            Kontrol Akses Peran (RBAC)
          </span>
          <span>
            - Owner (Super Admin): Kontrol penuh termasuk menambah atau mencabut hak akses akun Admin.
          </span>
          <span>
            - Admin: Akses penuh ke `/admin/*`, verifikasi pembayaran, ubah status order, CRUD produk, promo, &amp; konfigurasi toko.
          </span>
          <span>
            - Customer: Terbatas pada storefront, keranjang, checkout, alamat pengiriman, dan riwayat pesanan pribadi (dilindungi `AdminRoute` &amp; Supabase RLS).
          </span>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={updatingSecurity}
            className="h-11 px-5 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container disabled:opacity-60"
          >
            {updatingSecurity ? 'Memperbarui...' : 'Simpan Profil & Keamanan'}
          </button>
        </div>
      </form>

      {/* Owner-Only Admin Account Management */}
      <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border-subtle/60">
          <div className="flex items-center gap-2.5">
            <Crown className="w-4 h-4 text-on-surface" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-on-surface">
                Manajemen Akun Admin
              </h2>
              <p className="text-xs text-on-surface-variant">
                Kelola daftar pengguna yang memiliki hak akses dashboard admin.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-surface-container font-mono text-[10px] font-bold uppercase text-text-muted">
            Khusus Owner
          </span>
        </div>

        {!isOwner ? (
          <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface-variant flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-on-surface shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Hanya akun <strong>Owner (Super Admin)</strong> yang dapat menambahkan atau mencabut akses akun Admin.
            </span>
          </div>
        ) : (
          <>
            {adminManageStatus && (
              <div
                role={adminManageStatus.type === 'err' ? 'alert' : 'status'}
                className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  adminManageStatus.type === 'ok'
                    ? 'bg-emerald-primary/10 text-emerald-primary border border-emerald-primary/25'
                    : 'bg-crimson-danger/10 text-crimson-danger border border-crimson-danger/25'
                }`}
              >
                {adminManageStatus.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{adminManageStatus.text}</span>
              </div>
            )}

            <form
              onSubmit={handleAddAdminAccount}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="email"
                aria-label="Email akun terdaftar untuk dijadikan Admin"
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                disabled={adminManageBusy}
                placeholder="Masukkan email akun terdaftar (misal: staf@email.com)"
                className="flex-1 h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm focus-visible:outline-2 focus-visible:outline-primary"
              />
              <button
                type="submit"
                disabled={adminManageBusy}
                className="h-11 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container disabled:opacity-60 inline-flex items-center justify-center gap-2 shrink-0"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                {adminManageBusy ? 'Memproses...' : 'Tambah Admin'}
              </button>
            </form>
            <p className="text-[11px] text-text-muted -mt-2">
              Catatan: Pengguna harus sudah mendaftar/login minimal satu kali di OerbanStore sebelum dipromosikan menjadi Admin.
            </p>

            <div className="flex flex-col gap-2.5">
              {loadingAdmins ? (
                <div className="py-6 text-center text-xs text-text-muted">
                  Memuat daftar admin...
                </div>
              ) : adminAccounts.length === 0 ? (
                <div className="py-6 text-center text-xs text-text-muted bg-surface-container-low rounded-xl border border-border-subtle">
                  Belum ada data admin ditemukan. Pastikan migrasi SQL Owner sudah dijalankan.
                </div>
              ) : (
                adminAccounts.map((acc) => {
                  const isSelf = acc.id === user?.id;
                  const isConfirming = confirmRemoveId === acc.id;
                  return (
                    <div
                      key={acc.id}
                      className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          aria-hidden="true"
                          className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center font-display text-xs font-bold text-on-surface uppercase shrink-0"
                        >
                          {(acc.customerName || acc.email).slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-bold text-on-surface truncate">
                              {acc.customerName || acc.email}
                            </span>
                            {acc.isOwner ? (
                              <span className="px-2 py-0.5 rounded-full bg-primary text-volt-accent font-mono text-[10px] font-bold uppercase inline-flex items-center gap-1">
                                <Crown className="w-2.5 h-2.5" aria-hidden="true" />
                                Owner
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface font-mono text-[10px] font-bold uppercase">
                                Admin
                              </span>
                            )}
                            {isSelf && (
                              <span className="font-mono text-[10px] text-text-muted">
                                (Akun Anda)
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-on-surface-variant block truncate">
                            {acc.email}
                          </span>
                        </div>
                      </div>

                      {!acc.isOwner && !isSelf && (
                        <div className="flex items-center gap-2">
                          {isConfirming ? (
                            <>
                              <button
                                type="button"
                                disabled={adminManageBusy}
                                onClick={() => handleRemoveAdminAccount(acc)}
                                className="h-8 px-3 rounded-lg bg-crimson-danger text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                              >
                                Ya, Cabut
                              </button>
                              <button
                                type="button"
                                disabled={adminManageBusy}
                                onClick={() => setConfirmRemoveId(null)}
                                className="h-8 px-3 rounded-lg border border-border-strong text-xs font-semibold text-on-surface hover:bg-surface-container"
                              >
                                Batal
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={adminManageBusy}
                              onClick={() => setConfirmRemoveId(acc.id)}
                              aria-label={`Hapus akses admin ${acc.email}`}
                              className="h-8 px-3 rounded-lg border border-crimson-danger/30 text-crimson-danger text-xs font-semibold hover:bg-crimson-danger/10 inline-flex items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Hapus Admin
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
