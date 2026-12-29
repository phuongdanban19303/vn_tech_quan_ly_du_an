import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest, getAuthToken, setAuthToken, setOnUnauthorized } from '../api/client';
import { getTelegramInitData, initTelegramWebApp } from '../utils/telegramWebApp';

export interface AppUser {
  id: string;
  fullName: string;
  email?: string;
  username?: string;
  role?: string;
  systemRole?: string;
  telegramUsername?: string;
  telegramChatId?: string;
}

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  isLeader: boolean;
  login: (identifier: string, password: string) => Promise<AppUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  isLeader: false,
  login: async () => {
    throw new Error('AuthProvider missing');
  },
  logout: () => {}
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = () => {
    setAuthToken('');
    setUser(null);
  };

  useEffect(() => {
    setOnUnauthorized(logout);
    return () => setOnUnauthorized(null);
  }, []);

  useEffect(() => {
    let active = true;
    initTelegramWebApp();

    async function bootstrapAuth() {
      try {
        const token = getAuthToken();
        if (token) {
          const me = await apiRequest<AppUser>('/api/auth/me');
          if (active) setUser(me);
          return;
        }
        const initData = getTelegramInitData();
        if (initData) {
          const res = await apiRequest<{ token?: string; accessToken?: string; user: AppUser }>(
            '/api/auth/telegram-webapp',
            {
              method: 'POST',
              body: JSON.stringify({ initData })
            }
          );
          const nextToken = res.token || res.accessToken || '';
          if (nextToken && res.user) {
            setAuthToken(nextToken);
            if (active) setUser(res.user);
          }
        }
      } catch {
        setAuthToken('');
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    bootstrapAuth();
    return () => {
      active = false;
    };
  }, []);

  const login = async (identifier: string, password: string): Promise<AppUser> => {
    const res = await apiRequest<{ token?: string; accessToken?: string; user: AppUser }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ identifier, password })
      }
    );
    const nextToken = res.token || res.accessToken || '';
    setAuthToken(nextToken);
    setUser(res.user);
    return res.user;
  };

  const isLeader = user?.systemRole === 'LEADER' || user?.role === 'LEADER';

  return (
    <AuthContext.Provider value={{ user, loading, isLeader, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
