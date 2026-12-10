import React, { useCallback, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { authService } from '@/services/authService';
import type { Profile, UserSettings } from '@/types/database';
import { useAppStore } from '@/stores/appStore';
import { AuthContext } from '@/features/auth/useAuth';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(configured);

  const setPreferredAccent = useAppStore((s) => s.setPreferredAccent);
  const setSpeechRate = useAppStore((s) => s.setSpeechRate);
  const setTheme = useAppStore((s) => s.setTheme);

  const loadProfile = useCallback(
    async (userId: string) => {
      try {
        const res = await authService.fetchProfileAndSettings(userId);
        setProfile(res.profile);
        setSettings(res.settings);
        if (res.settings) {
          setPreferredAccent(res.settings.preferred_accent);
          setSpeechRate(Number(res.settings.tts_speed ?? 1.0));
          setTheme(res.settings.theme);
        }
      } catch {
        // Keep session active even if profile fetch encounters transient network issue
      }
    },
    [setPreferredAccent, setSpeechRate, setTheme],
  );

  const refreshProfile = useCallback(async () => {
    if (user) {
      await loadProfile(user.id);
    }
  }, [loadProfile, user]);

  useEffect(() => {
    if (!configured) {
      return;
    }

    const supabase = getSupabaseClient();
    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user?.id) {
        await loadProfile(data.session.user.id);
      }
      if (active) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user?.id) {
        void loadProfile(nextSession.user.id);
      } else {
        setProfile(null);
        setSettings(null);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [configured, loadProfile]);

  const signOut = useCallback(async () => {
    await authService.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
    setSettings(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        settings,
        loading,
        isConfigured: configured,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
