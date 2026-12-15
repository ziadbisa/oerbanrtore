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
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<UserProfile | null>;
  signUp: (email: string, password: string, customerName: string) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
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
      setUser(sessionUser);
      await loadProfileWithRetry(sessionUser);
      if (active) setLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!active) return;
      const sessionUser = session?.user ?? null;
      if (sessionUser) {
        setLoading(true);
        setUser(sessionUser);
        await loadProfileWithRetry(sessionUser);
      } else {
        setUser(null);
        setProfile(null);
      }
      if (active) setLoading(false);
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
      setUser(data.session.user);
      await loadProfileWithRetry(data.session.user);
      return { needsConfirmation: false };
    }
    return { needsConfirmation: true };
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
        isAdmin: profile?.role === 'admin',
        isConfigured: isSupabaseConfigured,
        signIn,
        signUp,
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
