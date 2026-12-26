import { ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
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

function translateAuthError(message: string): string {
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
  const activeUserIdRef = useRef<string | null>(null);

  const loadProfileWithRetry = useCallback(async (u: User | null): Promise<UserProfile | null> => {
    if (!u) {
      setProfile(null);
      return null;
    }
    let prof = await fetchUserProfile(u.id);
    if (!prof) {
      await new Promise((r) => window.setTimeout(r, 350));
      prof = await fetchUserProfile(u.id);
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

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const sessionUser = data.session?.user ?? null;
      activeUserIdRef.current = sessionUser?.id ?? null;
      setUser(sessionUser);
      await loadProfileWithRetry(sessionUser);
      if (active) setLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!active || event === 'INITIAL_SESSION') return;
      const sessionUser = session?.user ?? null;
      if (sessionUser) {
        const isSameSession =
          event === 'TOKEN_REFRESHED' || activeUserIdRef.current === sessionUser.id;
        activeUserIdRef.current = sessionUser.id;
        setUser(sessionUser);
        if (!isSameSession) {
          setLoading(true);
          await loadProfileWithRetry(sessionUser);
          if (active) setLoading(false);
        } else if (event === 'USER_UPDATED') {
          await loadProfileWithRetry(sessionUser);
        }
      } else {
        activeUserIdRef.current = null;
        setUser(null);
        setProfile(null);
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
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
    if (data.user) {
      setLoading(true);
      setUser(data.user);
      const loaded = await loadProfileWithRetry(data.user);
      setLoading(false);
      return loaded;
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
    if (data.session?.user) {
      setLoading(true);
      setUser(data.session.user);
      await loadProfileWithRetry(data.session.user);
      setLoading(false);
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
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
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
