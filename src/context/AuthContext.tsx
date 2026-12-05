import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { authApi, setMemoryAccessToken } from '../services/api';
import type { InfrastructureInfo, User } from '../types';

interface AuthContextValue {
  user: User | null;
  infrastructure: InfrastructureInfo | null;
  loading: boolean;
  explicitlySignedOut: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    includeStarterFiles?: boolean;
  }) => Promise<void>;
  startDemo: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [infrastructure, setInfrastructure] = useState<InfrastructureInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [explicitlySignedOut, setExplicitlySignedOut] = useState(false);
  const bootstrappedRef = useRef(false);

  const refreshProfile = useCallback(async () => {
    const data = await authApi.getProfile();
    setUser(data.user);
    setInfrastructure(data.infrastructure);
  }, []);

  useEffect(() => {
    if (bootstrappedRef.current) return;
    bootstrappedRef.current = true;

    const pathname = window.location.pathname;
    const isAuthOrPublicRoute =
      pathname.startsWith('/login') ||
      pathname.startsWith('/register') ||
      pathname.startsWith('/s/');

    (async () => {
      try {
        const data = await authApi.getProfile();
        setUser(data.user);
        setInfrastructure(data.infrastructure);
      } catch {
        setMemoryAccessToken(null);
        if (!isAuthOrPublicRoute) {
          // Initialize an isolated personal demo sandbox session for first-time preview entry
          try {
            const demo = await authApi.startDemo();
            setUser(demo.user);
            const prof = await authApi.getProfile();
            setInfrastructure(prof.infrastructure);
          } catch {
            setUser(null);
          }
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await authApi.login({ email, password });
    setExplicitlySignedOut(false);
    setUser(result.user);
    try {
      const prof = await authApi.getProfile();
      setInfrastructure(prof.infrastructure);
    } catch {
      // non-fatal
    }
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      includeStarterFiles?: boolean;
    }) => {
      const result = await authApi.register(payload);
      setExplicitlySignedOut(false);
      setUser(result.user);
      try {
        const prof = await authApi.getProfile();
        setInfrastructure(prof.infrastructure);
      } catch {
        // non-fatal
      }
    },
    []
  );

  const startDemo = useCallback(async () => {
    const result = await authApi.startDemo();
    setExplicitlySignedOut(false);
    setUser(result.user);
    try {
      const prof = await authApi.getProfile();
      setInfrastructure(prof.infrastructure);
    } catch {
      // non-fatal
    }
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setExplicitlySignedOut(true);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        infrastructure,
        loading,
        explicitlySignedOut,
        login,
        register,
        startDemo,
        logout,
        refreshProfile,
        setUser,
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
