import { ReactNode, createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { fetchUserProfile } from '../services/supabaseApi';
import { UserProfile } from '../types';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<UserProfile | null>;
  signUp: (email: string, password: string, customerName: string) => Promise<{ needsConfirmation: boolean }>;
  signInWithGoogle: (fromPath?: string) => Promise<void>;
  sendPasswordResetEmail: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export const OAUTH_FROM_STORAGE_KEY = 'oerbanstore_oauth_from_v1';

export function resolveSiteOrigin(): string {
  const isLocal =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const configuredSiteUrl = (import.meta.env.VITE_SITE_URL as string | undefined)
    ?.trim()
    .replace(/\/+$/, '');
  return isLocal || !configuredSiteUrl ? window.location.origin : configuredSiteUrl;
}

export function resolveOAuthRedirectUrl(): string {
  return `${resolveSiteOrigin()}/login`;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function translateAuthError(message?: string | null): string {
  if (!message) return 'Terjadi kesalahan autentikasi.';
  const lower = message.toLowerCase();
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return 'Provider Google belum diaktifkan di Supabase Dashboard (Authentication -> Providers -> Google).';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Email atau password salah.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email belum dikonfirmasi. Cek kotak masuk email Anda.';
  }
  if (lower.includes('user already registered')) {
    return 'Email sudah terdaftar. Silakan masuk.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password minimal 6 karakter.';
  }
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);

  const loadProfileWithRetry = useCallback(async (u: User | null): Promise<UserProfile | null> => {
    if (!u?.id) {
      setProfile(null);
      return null;
    }
    let prof: UserProfile | null = null;
    try {
      prof = await fetchUserProfile(u.id);
      if (!prof) {
        await new Promise((r) => window.setTimeout(r, 350));
        prof = await fetchUserProfile(u.id);
      }
    } catch {
      prof = null;
    }
    const resolved: UserProfile = prof || {
      id: u.id,
      email: u.email || '',
      role: 'customer',
    };
    setProfile(resolved);
    return resolved;
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadProfileWithRetry(user);
  }, [loadProfileWithRetry, user]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    supabase.auth
      .getSession()
      .then(async (res) => {
        if (!active) return;
        const sessionUser = res?.data?.session?.user ?? null;
        setUser(sessionUser);
        await loadProfileWithRetry(sessionUser);
        if (active) setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setProfile(null);
        setLoading(false);
      });

    const authListener = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!active || event === 'INITIAL_SESSION') return;
      const sessionUser = session?.user ?? null;
      try {
        if (sessionUser) {
          setLoading(true);
          setUser(sessionUser);
          await loadProfileWithRetry(sessionUser);
        } else {
          setUser(null);
          setProfile(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      authListener?.data?.subscription?.unsubscribe();
    };
  }, [loadProfileWithRetry]);

  const signIn = async (email: string, password: string): Promise<UserProfile | null> => {
    if (!supabase) {
      throw new Error('Konfigurasi Supabase tidak ditemukan di .env.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
    if (data?.user) {
      setLoading(true);
      try {
        setUser(data.user);
        return await loadProfileWithRetry(data.user);
      } finally {
        setLoading(false);
      }
    }
    return null;
  };

  const signUp = async (email: string, password: string, customerName: string) => {
    if (!supabase) {
      throw new Error('Konfigurasi Supabase tidak ditemukan di .env.');
    }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          customer_name: customerName.trim(),
        },
      },
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
    if (data?.session?.user) {
      setLoading(true);
      try {
        setUser(data.session.user);
        await loadProfileWithRetry(data.session.user);
      } finally {
        setLoading(false);
      }
      return { needsConfirmation: false };
    }
    return { needsConfirmation: true };
  };

  const signInWithGoogle = async (fromPath?: string) => {
    if (!supabase) {
      throw new Error('Konfigurasi Supabase tidak ditemukan di .env.');
    }
    try {
      if (fromPath) {
        window.sessionStorage.setItem(OAUTH_FROM_STORAGE_KEY, fromPath);
      } else {
        window.sessionStorage.removeItem(OAUTH_FROM_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: resolveOAuthRedirectUrl(),
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
  };

  const sendPasswordResetEmail = async (email: string) => {
    if (!supabase) {
      throw new Error('Konfigurasi Supabase tidak ditemukan di .env.');
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${resolveSiteOrigin()}/reset-password`,
    });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
  };

  const updatePassword = async (newPassword: string) => {
    if (!supabase) {
      throw new Error('Konfigurasi Supabase tidak ditemukan di .env.');
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      throw new Error(translateAuthError(error.message));
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    try {
      await supabase.auth.signOut();
    } finally {
      setUser(null);
      setProfile(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        isAdmin: profile?.role === 'admin' || Boolean(profile?.isOwner),
        isOwner: Boolean(profile?.isOwner),
        isConfigured: isSupabaseConfigured,
        signIn,
        signUp,
        signInWithGoogle,
        sendPasswordResetEmail,
        updatePassword,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
