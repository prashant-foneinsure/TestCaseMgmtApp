import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { changePasswordApi, getMeApi, loginApi } from '../api/auth';
import { getStoredToken, registerAuthHandlers, setStoredToken } from '../api/client';
import type { ChangePasswordRequest, LoginRequest, UserSummaryDto } from '../types/api';

interface AuthContextValue {
  user: UserSummaryDto | null;
  token: string | null;
  isInitializing: boolean;
  isAuthenticated: boolean;
  mustChangePassword: boolean;
  login: (request: LoginRequest) => Promise<void>;
  changePassword: (request: ChangePasswordRequest) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<UserSummaryDto | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(() => Boolean(getStoredToken()));

  const logout = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    navigate('/login', { replace: true });
  }, [navigate]);

  useEffect(() => {
    return registerAuthHandlers({
      onUnauthorized: () => {
        setStoredToken(null);
        setToken(null);
        setUser(null);
        navigate('/login', { replace: true });
      },
      onPasswordChangeRequired: () => {
        setUser((prev) => (prev ? { ...prev, mustChangePassword: true } : prev));
      },
    });
  }, [navigate]);

  useEffect(() => {
    const existingToken = getStoredToken();
    if (!existingToken) {
      setIsInitializing(false);
      return;
    }

    let cancelled = false;
    getMeApi()
      .then((me) => {
        if (!cancelled) {
          setUser(me);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStoredToken(null);
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsInitializing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (request: LoginRequest) => {
    const auth = await loginApi(request);
    setStoredToken(auth.token);
    setToken(auth.token);
    setUser(auth.user);
  }, []);

  const changePassword = useCallback(async (request: ChangePasswordRequest) => {
    const auth = await changePasswordApi(request);
    setStoredToken(auth.token);
    setToken(auth.token);
    setUser(auth.user);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isInitializing,
      isAuthenticated: Boolean(token && user),
      mustChangePassword: Boolean(user?.mustChangePassword),
      login,
      changePassword,
      logout,
    }),
    [user, token, isInitializing, login, changePassword, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
