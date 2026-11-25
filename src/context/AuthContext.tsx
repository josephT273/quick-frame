import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authClient } from '../lib/neon-auth.ts';
import { apiFetch, setApiAuthToken } from '../lib/api.ts';
import { getTelegramWebApp, initTelegramWebApp } from '../lib/telegram/webapp.ts';
import type { AuthUser } from '../shared/types.ts';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isTelegramMiniApp: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  authError: string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [isTelegramMiniApp, setIsTelegramMiniApp] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: AuthUser | null }>('/api/auth/me');
      setUser(res.user);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const tg = initTelegramWebApp();
    if (tg) {
      setIsTelegramMiniApp(true);
      apiFetch<{ user: AuthUser }>('/api/auth/telegram', {
        method: 'POST',
        body: JSON.stringify({ initData: tg.initData }),
      })
        .then((res) => {
          setUser(res.user);
          setLoading(false);
        })
        .catch((err) => {
          setAuthError(err instanceof Error ? err.message : 'Telegram authentication failed.');
          setLoading(false);
        });
      return;
    }

    if (!authClient) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        let headerJwt: string | null = null;
        const { data: sessionData } = await authClient.getSession({
          fetchOptions: {
            onSuccess: (ctx) => {
              headerJwt = ctx.response.headers.get('set-auth-jwt');
            },
          },
        });
        if (cancelled) return;

        if (sessionData?.user) {
          const sessionToken = sessionData.session?.token ?? null;
          const jwt =
            headerJwt ||
            (sessionToken && sessionToken.split('.').length === 3 ? sessionToken : null);
          setApiAuthToken(jwt);
          await refreshUser();
        } else {
          setApiAuthToken(null);
          setUser(null);
        }
      } catch (err) {
        console.error('Auth state sync error:', err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshUser]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    if (!authClient) {
      setAuthError('Neon Auth is not configured (missing VITE_NEON_AUTH_URL).');
      return;
    }
    try {
      const { error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: window.location.href,
      });
      if (error) {
        setAuthError(error.message || 'Sign-in failed.');
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Sign-in was cancelled or failed.';
      setAuthError(message);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    if (getTelegramWebApp()) {
      setUser(null);
      return;
    }
    if (authClient) {
      await authClient.signOut();
    }
    setApiAuthToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isTelegramMiniApp,
        signInWithGoogle,
        signOut,
        refreshUser,
        authError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
