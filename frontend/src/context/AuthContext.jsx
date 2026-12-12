import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthTokenGetter } from '../lib/api';
import { isSupabaseFrontendConfigured, supabase } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authProvider, setAuthProvider] = useState(
    isSupabaseFrontendConfigured ? 'supabase' : 'local_sqlite'
  );

  const loadProfile = useCallback(async () => {
    try {
      const res = await apiRequest('/auth/me');
      setUser(res.user);
      return res.user;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    setAuthTokenGetter(async () => {
      if (isSupabaseFrontendConfigured && supabase) {
        const { data } = await supabase.auth.getSession();
        return data?.session?.access_token || null;
      }
      return localStorage.getItem('saferoute_token');
    });

    let unsub = null;

    async function init() {
      try {
        const cfg = await apiRequest('/auth/config').catch(() => null);
        if (cfg?.authProvider) setAuthProvider(cfg.authProvider);

        if (isSupabaseFrontendConfigured && supabase) {
          const { data } = await supabase.auth.getSession();
          if (data?.session) {
            await loadProfile();
          }
          const { data: sub } = supabase.auth.onAuthStateChange(async (_event, session) => {
            if (session) await loadProfile();
            else setUser(null);
          });
          unsub = () => sub.subscription.unsubscribe();
        } else {
          const token = localStorage.getItem('saferoute_token');
          if (token) {
            await loadProfile();
          }
        }
      } finally {
        setLoading(false);
      }
    }

    init();
    return () => {
      if (unsub) unsub();
    };
  }, [loadProfile]);

  async function register({ full_name, email, password, phone_number }) {
    if (isSupabaseFrontendConfigured && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name, phone_number } },
      });
      if (error) throw error;
      if (data.session) await loadProfile();
      return data;
    }
    const res = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ full_name, email, password, phone_number }),
    });
    localStorage.setItem('saferoute_token', res.token);
    setUser(res.user);
    return res;
  }

  async function login({ email, password }) {
    if (isSupabaseFrontendConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await loadProfile();
      return data;
    }
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem('saferoute_token', res.token);
    setUser(res.user);
    return res;
  }

  async function logout() {
    if (isSupabaseFrontendConfigured && supabase) {
      await supabase.auth.signOut();
    }
    localStorage.removeItem('saferoute_token');
    setUser(null);
  }

  async function resetPassword({ email, new_password }) {
    if (isSupabaseFrontendConfigured && supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      return { message: 'Password reset email sent. Check your inbox.' };
    }
    return apiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, new_password }),
    });
  }

  async function updateProfile(updates) {
    const res = await apiRequest('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    setUser(res.user);
    return res.user;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authProvider,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin' || user?.role === 'moderator',
        register,
        login,
        logout,
        resetPassword,
        updateProfile,
        refreshProfile: loadProfile,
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
