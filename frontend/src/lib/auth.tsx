import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthMeResponse, SetupStatus } from '@kitvault/shared';
import { api, ApiError, setCsrfToken } from './api';
import { clearMediaCache } from './pwa-cache';

interface AuthContextValue {
  me: AuthMeResponse | null;
  setupStatus: SetupStatus | null;
  loading: boolean;
  error: string | null;
  setSession: (me: AuthMeResponse) => void;
  logout: () => Promise<void>;
  retry: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [me, setMe] = useState<AuthMeResponse | null>(null);
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const setSession = useCallback((session: AuthMeResponse) => {
    setCsrfToken(session.csrfToken);
    setMe(session);
    setSetupStatus({ setupComplete: true, requiresSetupToken: false, version: session.version });
    setError(null);
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const status = await api<SetupStatus>('/setup/status');
      setSetupStatus(status);
      setError(null);
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Server non raggiungibile');
    }
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const session = await api<AuthMeResponse>('/auth/me');
      setSession(session);
    } catch (authError) {
      if (authError instanceof ApiError && authError.status === 401) {
        setMe(null);
        setCsrfToken(null);
        await clearMediaCache();
        await loadStatus();
      } else {
        setError(authError instanceof Error ? authError.message : 'Server non raggiungibile');
      }
    } finally {
      setLoading(false);
    }
  }, [loadStatus, setSession]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap, nonce]);

  useEffect(() => {
    const handler = () => {
      void clearMediaCache();
      setMe((current) => {
        if (current) {
          setCsrfToken(null);
          queryClient.clear();
          void loadStatus();
        }
        return null;
      });
    };
    window.addEventListener('kitvault:unauthorized', handler);
    return () => window.removeEventListener('kitvault:unauthorized', handler);
  }, [loadStatus, queryClient]);

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // la sessione locale viene comunque rimossa
    }
    await clearMediaCache();
    setCsrfToken(null);
    setMe(null);
    queryClient.clear();
    await loadStatus();
  }, [loadStatus, queryClient]);

  const retry = useCallback(() => {
    setError(null);
    setNonce((value) => value + 1);
  }, []);

  const value = useMemo(
    () => ({ me, setupStatus, loading, error, setSession, logout, retry }),
    [me, setupStatus, loading, error, setSession, logout, retry],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve essere usato dentro AuthProvider');
  return ctx;
}
