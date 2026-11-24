import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as fbSignOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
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

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (fbUser) {
          const idToken = await fbUser.getIdToken();
          setApiAuthToken(idToken);
          await refreshUser();
        } else {
          setApiAuthToken(null);
          setUser(null);
        }
      } catch (err) {
        console.error('Auth state sync error:', err);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [refreshUser]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      setApiAuthToken(idToken);
      await refreshUser();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Sign-in was cancelled or failed.';
      setAuthError(message);
    }
  }, [refreshUser]);

  const signOut = useCallback(async () => {
    setAuthError(null);
    if (getTelegramWebApp()) {
      setUser(null);
      return;
    }
    await fbSignOut(auth);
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
