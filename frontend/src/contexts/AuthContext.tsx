import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithCustomToken,
  signInWithPopup,
  signOut as fbSignOut,
} from 'firebase/auth';
import type { PlatformConfig, UserProfile, UserSettings } from '@tradebook/shared';
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import { apiRequest } from '@/lib/api';

interface AuthContextValue {
  user: UserProfile | null;
  settings: UserSettings | null;
  platformConfig: PlatformConfig | null;
  currentBalance: number;
  unreadNotifications: number;
  loading: boolean;
  firebaseReady: boolean;
  login: (phone: string, password: string, rememberMe: boolean) => Promise<void>;
  signup: (params: {
    displayName: string;
    phone: string;
    email?: string;
    password: string;
    rememberMe: boolean;
  }) => Promise<void>;
  loginWithGoogle: (rememberMe: boolean) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  refreshPlatformConfig: () => Promise<void>;
  refreshBalance: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig | null>(null);
  const [currentBalance, setCurrentBalance] = useState<number>(0);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshPlatformConfig = useCallback(async () => {
    try {
      const cfg = await apiRequest<PlatformConfig>('/api/platform/status', { skipAuth: true });
      setPlatformConfig(cfg);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    void refreshPlatformConfig();
  }, [refreshPlatformConfig]);

  const refreshProfile = useCallback(async () => {
    const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
    setUser(res.user);
  }, []);

  const refreshSettings = useCallback(async () => {
    const res = await apiRequest<{ settings: UserSettings }>('/api/settings');
    setSettings(res.settings);
  }, []);

  const refreshBalance = useCallback(async () => {
    try {
      const res = await apiRequest<{ currentAccountBalance: number }>('/api/analytics/dashboard');
      setCurrentBalance(res.currentAccountBalance ?? 0);
    } catch {
      // ignore transient error
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{ unreadCount: number }>('/api/notifications');
      setUnreadNotifications(res.unreadCount ?? 0);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!auth || !isFirebaseConfigured) {
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setSettings(null);
        setCurrentBalance(0);
        setUnreadNotifications(0);
        setLoading(false);
        return;
      }

      try {
        const me = await apiRequest<{ user: UserProfile }>('/api/auth/me');
        setUser(me.user);
        if (me.user.role === 'owner') {
          await refreshNotifications();
        } else {
          await Promise.all([
            refreshSettings(),
            refreshBalance(),
            refreshNotifications(),
          ]);
        }
      } catch (err) {
        console.warn('Session sync failed:', err);
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, [refreshBalance, refreshNotifications, refreshProfile, refreshSettings]);

  const login = async (phone: string, password: string, rememberMe: boolean) => {
    if (!auth) {
      throw new Error('Firebase Web SDK is not configured. Check frontend/.env.');
    }

    const res = await apiRequest<{ customToken: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ phone, password, rememberMe }),
    });

    await setPersistence(
      auth,
      rememberMe ? browserLocalPersistence : browserSessionPersistence,
    );
    await signInWithCustomToken(auth, res.customToken);
    setUser(res.user);
    await Promise.all([refreshSettings(), refreshBalance(), refreshNotifications()]);
  };

  const signup = async (params: {
    displayName: string;
    phone: string;
    email?: string;
    password: string;
    rememberMe: boolean;
  }) => {
    if (!auth) {
      throw new Error('Firebase Web SDK is not configured. Check frontend/.env.');
    }

    const res = await apiRequest<{ customToken: string; user: UserProfile }>('/api/auth/signup', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({
        displayName: params.displayName,
        phone: params.phone,
        email: params.email || '',
        password: params.password,
        rememberMe: params.rememberMe,
      }),
    });

    await setPersistence(
      auth,
      params.rememberMe ? browserLocalPersistence : browserSessionPersistence,
    );
    await signInWithCustomToken(auth, res.customToken);
    setUser(res.user);
    await Promise.all([refreshSettings(), refreshBalance(), refreshNotifications()]);
  };

  const loginWithGoogle = async (rememberMe: boolean) => {
    if (!auth) {
      throw new Error('Firebase Web SDK is not configured. Check frontend/.env.');
    }

    await setPersistence(
      auth,
      rememberMe ? browserLocalPersistence : browserSessionPersistence,
    );
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    const idToken = await cred.user.getIdToken();

    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/google', {
        method: 'POST',
        skipAuth: true,
        headers: { Authorization: `Bearer ${idToken}` },
      });
      // Force refresh ID token so newly assigned custom claim (role: 'admin') is present immediately
      await cred.user.getIdToken(true);
      setUser(res.user);
      await Promise.all([refreshSettings(), refreshBalance(), refreshNotifications()]);
    } catch (err) {
      await fbSignOut(auth);
      throw err;
    }
  };

  const logout = async () => {
    try {
      if (auth?.currentUser) {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // Proceed with local sign-out even if server revoke call fails
    }
    if (auth) {
      await fbSignOut(auth);
    }
    setUser(null);
    setSettings(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        platformConfig,
        currentBalance,
        unreadNotifications,
        loading,
        firebaseReady: isFirebaseConfigured,
        login,
        signup,
        loginWithGoogle,
        logout,
        refreshProfile,
        refreshSettings,
        refreshPlatformConfig,
        refreshBalance,
        refreshNotifications,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
