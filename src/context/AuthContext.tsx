import React, { createContext, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import {
  checkPreviewAdminStatus,
  claimFirstAdmin,
  fetchSupabaseProfile,
  loginUser,
  logoutUser,
  registerUser,
  type RegisterResult,
} from '../services/api';
import type { UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  adminClaimed: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<RegisterResult>;
  claimAdmin: (payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshAdminStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [adminClaimed, setAdminClaimed] = useState<boolean>(true);

  const refreshAdminStatus = async () => {
    try {
      const status = await checkPreviewAdminStatus();
      setAdminClaimed(status.adminClaimed);
    } catch {
      setAdminClaimed(true);
    }
  };

  useEffect(() => {
    let active = true;

    async function init() {
      if (isSupabaseConfigured && supabase) {
        try {
          const { data } = await supabase.auth.getSession();
          if (data.session?.user && active) {
            const profile = await fetchSupabaseProfile(
              data.session.user.id,
              data.session.user.email || '',
              data.session.user.user_metadata?.full_name || 'Pelanggan',
              data.session.user.user_metadata?.phone || ''
            );
            if (active) {
              setUser(profile);
              setToken(data.session.access_token);
            }
          }
        } catch {
          // Session not ready
        } finally {
          if (active) setIsLoading(false);
        }
      } else {
        await refreshAdminStatus();
        if (active) setIsLoading(false);
      }
    }

    init();

    let subscription: { unsubscribe: () => void } | null = null;
    if (isSupabaseConfigured && supabase) {
      const { data } = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (!active) return;
        if (session?.user) {
          try {
            const profile = await fetchSupabaseProfile(
              session.user.id,
              session.user.email || '',
              session.user.user_metadata?.full_name || 'Pelanggan',
              session.user.user_metadata?.phone || ''
            );
            if (active) {
              setUser(profile);
              setToken(session.access_token);
            }
          } catch {
            if (active) {
              setUser(null);
              setToken(null);
            }
          }
        } else {
          setUser(null);
          setToken(null);
        }
      });
      subscription = data.subscription;
    }

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string) => {
    const res = await loginUser({ email, password });
    setUser(res.user);
    setToken(res.token);
    return res.user;
  };

  const register = async (payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
  }) => {
    const res = await registerUser(payload);
    if (res.user) {
      setUser(res.user);
      setToken(res.token);
    }
    return res;
  };

  const claimAdmin = async (payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
  }) => {
    const res = await claimFirstAdmin(payload);
    setUser(res.user);
    setToken(res.token);
    setAdminClaimed(true);
    return res.user;
  };

  const logout = async () => {
    await logoutUser();
    setUser(null);
    setToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        adminClaimed,
        login,
        register,
        claimAdmin,
        logout,
        refreshAdminStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
