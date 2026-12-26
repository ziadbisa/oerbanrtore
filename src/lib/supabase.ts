import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.supabase_project_url ||
  import.meta.env.VITE_SUPABASE_URL ||
  '';

const supabasePublishableKey =
  import.meta.env.supabase_publishable_key ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export async function getSupabaseAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const res = await supabase.auth.getSession();
    return res?.data?.session?.access_token ?? null;
  } catch {
    return null;
  }
}
