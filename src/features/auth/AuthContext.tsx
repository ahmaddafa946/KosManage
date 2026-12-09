import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Profile, UserRole } from '@/types/database';
import { resolveRole } from '@/lib/roles';

export interface SignUpParams {
  fullName: string;
  email: string;
  password: string;
  accountType?: UserRole;
}

export interface SignUpResult {
  requiresEmailVerification: boolean;
}

interface AuthState {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: UserRole;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<UserRole>;
  signInWithGoogle: () => Promise<void>;
  signUp: (params: SignUpParams) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadProfile(uid: string | undefined): Promise<Profile | null> {
    if (!uid) {
      setProfile(null);
      return null;
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    const loaded = (data as Profile | null) ?? null;
    setProfile(loaded);
    return loaded;
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      void loadProfile(data.session?.user?.id).finally(() => setLoading(false));
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (!s?.user) {
        setProfile(null);
        setLoading(false);
      } else {
        setLoading(true);
        void loadProfile(s.user.id).finally(() => setLoading(false));
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function refreshProfile() {
    const uid = user?.id;
    if (!uid) {
      setProfile(null);
      return;
    }
    const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (error) throw error;
    setProfile((data as Profile | null) ?? null);
  }

  async function finishTenantRegistration(signedUser: User): Promise<Profile | null> {
    if (signedUser.user_metadata?.account_type !== 'tenant') {
      return loadProfile(signedUser.id);
    }

    const { error } = await supabase.functions.invoke('tenant-account-claim', { body: {} });
    if (error) {
      await supabase.auth.signOut();
      setSession(null);
      setUser(null);
      setProfile(null);
      throw new Error(
        'Akun penghuni belum dapat dihubungkan. Pastikan pemilik kos sudah mencatat email ini pada data penghuni aktif dan verifikasi email telah selesai.',
      );
    }

    const loaded = await loadProfile(signedUser.id);
    if (loaded?.role !== 'tenant') {
      await supabase.auth.signOut();
      setSession(null);
      setUser(null);
      setProfile(null);
      throw new Error('Akun penghuni belum berhasil diaktifkan. Hubungi pemilik kos.');
    }
    return loaded;
  }

  async function signIn(email: string, password: string): Promise<UserRole> {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const signedUser = data.user ?? data.session?.user ?? null;
    setSession(data.session);
    setUser(signedUser);
    const loaded = signedUser
      ? await finishTenantRegistration(signedUser)
      : await loadProfile(undefined);
    return resolveRole(loaded);
  }

  async function signInWithGoogle(): Promise<void> {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        // The returned URL must be included in Supabase Auth's redirect allow list.
        redirectTo: window.location.origin,
      },
    });
    if (error) throw error;
  }

  async function signUp({
    fullName,
    email,
    password,
    accountType = 'owner',
  }: SignUpParams): Promise<SignUpResult> {
    // SECURITY: The client never submits a role value. The database trigger
    // maps only the restrictive account_type intent to owner/tenant; tenant
    // access remains unavailable until the verified email is linked server-side.
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          account_type: accountType,
        },
      },
    });
    if (error) throw error;

    // Supabase obfuscated duplicate email indicator when email confirmation is enabled
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('Email sudah terdaftar.');
    }

    if (data.session) {
      const signedUser = data.user ?? data.session.user ?? null;
      setSession(data.session);
      setUser(signedUser);
      if (signedUser) {
        await finishTenantRegistration(signedUser);
      } else {
        await loadProfile(undefined);
      }
      return { requiresEmailVerification: false };
    }

    return { requiresEmailVerification: true };
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setSession(null);
    setUser(null);
    setProfile(null);
  }

  const role = resolveRole(profile);
  return (
    <AuthContext.Provider value={{ user, session, profile, role, loading, signIn, signInWithGoogle, signUp, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider.');
  return ctx;
}
