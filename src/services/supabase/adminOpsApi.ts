import { supabase } from '../../lib/supabase';
import type { AdminAccountRecord, PromoCodeRecord } from '../../types';

export async function fetchPromoCodesAdmin(): Promise<PromoCodeRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('promo_codes')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return data.map((row) => ({
    code: row.code,
    discountPercent: row.discount_percent,
    minSubtotal: row.min_subtotal,
    isActive: row.is_active,
  }));
}

export async function upsertPromoCodeAdmin(promo: PromoCodeRecord): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.from('promo_codes').upsert(
    {
      code: promo.code.trim().toUpperCase(),
      discount_percent: promo.discountPercent,
      min_subtotal: promo.minSubtotal,
      is_active: promo.isActive,
    },
    { onConflict: 'code' }
  );
  if (error) throw error;
}

export async function deletePromoCodeAdmin(code: string): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.from('promo_codes').delete().eq('code', code);
  if (error) throw error;
}

export async function fetchStoreSettingsDb(): Promise<Record<string, unknown> | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('store_settings')
    .select('settings')
    .eq('id', 'default')
    .maybeSingle();

  if (error || !data) return null;
  return (data.settings as Record<string, unknown>) || null;
}

export async function saveStoreSettingsDb(settings: unknown): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('store_settings').upsert({
    id: 'default',
    settings,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    const lower = (error.message || '').toLowerCase();
    const isMissingTable =
      error.code === '42P01' ||
      lower.includes('does not exist') ||
      lower.includes('could not find the table');
    if (!isMissingTable) {
      throw new Error(error.message);
    }
  }
}

function formatOwnerRpcError(message: string | undefined, fallback: string): string {
  const msg = message || fallback;
  const lower = msg.toLowerCase();
  if (lower.includes('schema cache') || lower.includes('could not find the function')) {
    return 'Migrasi Owner belum dijalankan di Supabase. Jalankan supabase/migrations/010_owner_super_admin.sql di Supabase SQL Editor lalu refresh.';
  }
  return msg;
}

export async function fetchAdminAccountsOwnerRpc(): Promise<AdminAccountRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('owner_list_admin_accounts');
  if (error) {
    throw new Error(formatOwnerRpcError(error.message, 'Gagal memuat daftar admin.'));
  }
  return Array.isArray(data) ? (data as AdminAccountRecord[]) : [];
}

export async function addAdminByEmailOwnerRpc(email: string): Promise<AdminAccountRecord> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { data, error } = await supabase.rpc('owner_add_admin_by_email', {
    p_email: email.trim(),
  });
  if (error) {
    throw new Error(formatOwnerRpcError(error.message, 'Gagal menambahkan akun admin.'));
  }
  return data as AdminAccountRecord;
}

export interface AppErrorLogEntry {
  id: string;
  source: string;
  level: string;
  message: string;
  route: string | null;
  createdAt: string;
}

export async function fetchRecentErrorLogsAdmin(limit = 5): Promise<AppErrorLogEntry[]> {
  if (!supabase) return [];
  const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('app_error_logs')
    .select('id, source, level, message, route, created_at')
    .gte('created_at', sinceIso)
    .order('created_at', { ascending: false })
    .limit(Math.max(1, Math.min(20, limit)));

  if (error || !Array.isArray(data)) return [];
  return data.map((row) => ({
    id: String(row.id),
    source: String(row.source || 'frontend'),
    level: String(row.level || 'error'),
    message: String(row.message || ''),
    route: row.route ? String(row.route) : null,
    createdAt: row.created_at
      ? new Date(String(row.created_at)).toLocaleString('id-ID', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '',
  }));
}

export async function removeAdminOwnerRpc(userId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.rpc('owner_remove_admin', {
    p_user_id: userId,
  });
  if (error) {
    throw new Error(formatOwnerRpcError(error.message, 'Gagal menghapus akses admin.'));
  }
}
