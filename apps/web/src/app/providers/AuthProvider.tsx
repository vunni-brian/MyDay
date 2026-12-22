import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/services/supabase';
import type { Profile, UserSettings } from '@/types';
import { clearQueue } from '@/lib/offline';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  settings: UserSettings | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const ensureUserRecords = useCallback(async (user: User) => {
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (!existingProfile) {
      // Prefer the name from sign-up data / Google profile metadata over
      // deriving one from the email address.
      const metaName = (user.user_metadata?.full_name ?? user.user_metadata?.name) as string | undefined;
      const emailName = user.email?.split('@')[0] ?? 'Friend';
      const baseName = metaName?.trim()
        ? metaName.trim()
        : emailName.charAt(0).toUpperCase() + emailName.slice(1);
      await supabase
        .from('profiles')
        .insert({ id: user.id, full_name: baseName });
    }

    const { data: existingSettings } = await supabase
      .from('user_settings')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (!existingSettings) {
      await supabase.from('user_settings').insert({ id: user.id });
    }

    const [{ data: p }, { data: s }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('user_settings').select('*').eq('id', user.id).maybeSingle(),
    ]);
    setProfile(p ?? null);
    setSettings(s ?? null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session?.user) {
        (async () => {
          await ensureUserRecords(data.session!.user);
          setLoading(false);
        })();
      } else {
        setLoading(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession?.user) {
        (async () => {
          await ensureUserRecords(newSession.user);
          setLoading(false);
        })();
      } else {
        setProfile(null);
        setSettings(null);
        setLoading(false);
      }
    });

    return () => sub.subscription.unsubscribe();
  }, [ensureUserRecords]);

  const refreshProfile = useCallback(async () => {
    if (!session?.user) return;
    const [{ data: p }, { data: s }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle(),
      supabase.from('user_settings').select('*').eq('id', session.user.id).maybeSingle(),
    ]);
    setProfile(p ?? null);
    setSettings(s ?? null);
  }, [session]);

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      if (!session?.user) return;
      await supabase.from('profiles').update(patch).eq('id', session.user.id);
      await refreshProfile();
    },
    [session, refreshProfile]
  );

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      if (!session?.user) return;
      await supabase.from('user_settings').update(patch).eq('id', session.user.id);
      await refreshProfile();
    },
    [session, refreshProfile]
  );

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } finally {
      clearQueue();
    }
  }, []);

  const signOutEverywhere = useCallback(async () => {
    try {
      await supabase.auth.signOut({ scope: 'global' });
    } finally {
      clearQueue();
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        settings,
        loading,
        refreshProfile,
        updateProfile,
        updateSettings,
        signOut,
        signOutEverywhere,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
