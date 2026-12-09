import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest } from '../lib/api';
import type { AdminSetupStatus, AuthUser } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAdmin: boolean;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  authModalOpen: boolean;
  authIntentMessage: string | null;
  adminStatus: AdminSetupStatus;
  openAuthModal: (message?: string) => void;
  closeAuthModal: () => void;
  loginWithCredentials: (name: string, password: string) => Promise<AuthUser | null>;
  registerWithCredentials: (name: string, password: string) => Promise<AuthUser | null>;
  claimAdminAccount: (name: string, password: string) => Promise<AuthUser | null>;
  refreshAdminStatus: () => Promise<void>;
  logOut: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authIntentMessage, setAuthIntentMessage] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminSetupStatus>({
    adminClaimed: false,
    envPasscodeActive: false,
  });

  const refreshAdminStatus = useCallback(async () => {
    try {
      const status = await apiRequest<AdminSetupStatus>('/api/auth/admin/status');
      setAdminStatus(status);
    } catch {
      // Keep default status if server check fails
    }
  }, []);

  useEffect(() => {
    refreshAdminStatus().finally(() => setAuthReady(true));
  }, [refreshAdminStatus]);

  const openAuthModal = useCallback((message?: string) => {
    setAuthError(null);
    setAuthIntentMessage(message || null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthIntentMessage(null);
    setAuthError(null);
  }, []);

  const loginWithCredentials = useCallback(
    async (name: string, password: string): Promise<AuthUser | null> => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const res = await apiRequest<{ token: string; user: AuthUser }>(
          '/api/auth/login',
          {
            method: 'POST',
            body: { name, password },
          },
        );
        setToken(res.token);
        setUser(res.user);
        setAuthModalOpen(false);
        setAuthIntentMessage(null);
        return res.user;
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to log in.');
        return null;
      } finally {
        setAuthLoading(false);
      }
    },
    [],
  );

  const registerWithCredentials = useCallback(
    async (name: string, password: string): Promise<AuthUser | null> => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const res = await apiRequest<{ token: string; user: AuthUser }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: { name, password },
          },
        );
        setToken(res.token);
        setUser(res.user);
        setAuthModalOpen(false);
        setAuthIntentMessage(null);
        return res.user;
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to create account.');
        return null;
      } finally {
        setAuthLoading(false);
      }
    },
    [],
  );

  const claimAdminAccount = useCallback(
    async (name: string, password: string): Promise<AuthUser | null> => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const res = await apiRequest<{ token: string; user: AuthUser }>(
          '/api/auth/admin/claim',
          {
            method: 'POST',
            body: { name, password },
          },
        );
        setToken(res.token);
        setUser(res.user);
        setAuthModalOpen(false);
        setAuthIntentMessage(null);
        await refreshAdminStatus();
        return res.user;
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to claim administrator account.',
        );
        return null;
      } finally {
        setAuthLoading(false);
      }
    },
    [refreshAdminStatus],
  );

  const logOut = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      if (token) {
        await apiRequest('/api/auth/logout', { method: 'POST', token }).catch(() => {});
      }
    } finally {
      setToken(null);
      setUser(null);
      setAuthLoading(false);
    }
  }, [token]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAdmin: user?.role === 'admin',
        authReady,
        authLoading,
        authError,
        authModalOpen,
        authIntentMessage,
        adminStatus,
        openAuthModal,
        closeAuthModal,
        loginWithCredentials,
        registerWithCredentials,
        claimAdminAccount,
        refreshAdminStatus,
        logOut,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
