'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  formatUserFriendlyError,
  signOutClient,
  subscribeAuthState,
  type BusinessContextPayload,
} from '@dukaan-niti/api-client';
import type {
  Business,
  BusinessMember,
  BusinessNotification,
  Sale,
  SupportedLanguage,
} from '@dukaan-niti/domain';
import type { User } from 'firebase/auth';
import {
  isSandboxModeActive,
  resetDemoSandboxApiClient,
  setSandboxModeActive,
} from '../lib/demoSandbox';
import { getWebFirebase, getWebFirebaseSafe } from '../lib/firebase';

interface MerchantSessionContextValue {
  firebaseUser: User | null;
  sandboxMode: boolean;
  authReady: boolean;
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  context: BusinessContextPayload | null;
  activeBusinessId: string | undefined;
  activeBusiness: Business | null;
  activeMembership: BusinessMember | null;
  recentSales: Sale[];
  notifications: BusinessNotification[];
  unreadCount: number;
  loadingContext: boolean;
  error: string | null;
  clearError: () => void;
  addingShop: boolean;
  setAddingShop: (v: boolean) => void;
  loadContext: (preferredBusinessId?: string) => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  enterSandboxDemo: () => Promise<void>;
  exitSandboxDemo: () => void;
  signOut: () => Promise<void>;
}

const MerchantSessionContext = createContext<MerchantSessionContextValue | null>(null);

const LANG_STORAGE_KEY = 'dukaan_niti_lang';

export function MerchantProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 20_000,
            retry: 1,
          },
        },
      }),
  );

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [sandboxMode, setSandboxMode] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [language, setLanguageState] = useState<SupportedLanguage>('en');
  const [context, setContext] = useState<BusinessContextPayload | null>(null);
  const [activeBusinessId, setActiveBusinessId] = useState<string | undefined>(undefined);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [notifications, setNotifications] = useState<BusinessNotification[]>([]);
  const [loadingContext, setLoadingContext] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingShop, setAddingShop] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
        if (saved === 'mr' || saved === 'hi' || saved === 'hinglish' || saved === 'en') {
          setLanguageState(saved);
        }
      } catch {
        // Ignore storage failures in private browsing.
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage failures.
    }
  }, []);

  const loadContext = useCallback(
    async (preferredBusinessId?: string) => {
      setLoadingContext(true);
      setError(null);
      try {
        const { api } = getWebFirebase();
        const targetBizId = preferredBusinessId ?? activeBusinessId;
        const payload = await api.getBusinessContext(
          targetBizId ? { businessId: targetBizId } : {},
        );
        setContext(payload);
        if (payload.activeBusiness?.id) {
          setActiveBusinessId(payload.activeBusiness.id);
          const [sales, notifs] = await Promise.all([
            api.listSales({ businessId: payload.activeBusiness.id, limit: 8 }),
            api.listBusinessNotifications({
              businessId: payload.activeBusiness.id,
              limit: 20,
            }),
          ]);
          setRecentSales(sales);
          setNotifications(notifs);
        } else {
          setRecentSales([]);
          setNotifications([]);
        }
      } catch (err) {
        const msg = formatUserFriendlyError(err);
        const raw = err instanceof Error ? err.message.toLowerCase() : '';
        if (
          raw.includes('unauthenticated') ||
          raw.includes('invalid_refresh_token') ||
          raw.includes('auth/user-token-expired') ||
          msg.toLowerCase().includes('sign in again')
        ) {
          const { auth } = getWebFirebase();
          await signOutClient(auth).catch(() => undefined);
          setFirebaseUser(null);
          setContext(null);
          setActiveBusinessId(undefined);
          setError(null);
        } else {
          setError(msg);
        }
      } finally {
        setLoadingContext(false);
      }
    },
    [activeBusinessId],
  );

  const loadContextRef = useRef(loadContext);
  useEffect(() => {
    loadContextRef.current = loadContext;
  }, [loadContext]);

  useEffect(() => {
    const hasDemoParam =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('demo') === '1';
    if (isSandboxModeActive() || hasDemoParam) {
      setSandboxModeActive(true);
      queueMicrotask(() => {
        setSandboxMode(true);
        setAuthReady(true);
        void loadContextRef.current();
      });
      return;
    }

    const firebase = getWebFirebaseSafe();
    if (!firebase) {
      queueMicrotask(() => {
        setAuthReady(true);
      });
      return;
    }

    return subscribeAuthState(firebase.auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        void loadContextRef.current();
      } else {
        setContext(null);
        setActiveBusinessId(undefined);
        setRecentSales([]);
        setNotifications([]);
        setError(null);
      }
    });
  }, []);

  const enterSandboxDemo = useCallback(async () => {
    setSandboxModeActive(true);
    setSandboxMode(true);
    setAuthReady(true);
    await loadContextRef.current();
  }, []);

  const exitSandboxDemo = useCallback(() => {
    setSandboxModeActive(false);
    resetDemoSandboxApiClient();
    setSandboxMode(false);
    setContext(null);
    setActiveBusinessId(undefined);
    setRecentSales([]);
    setNotifications([]);
    setError(null);
  }, []);

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      const bizId = context?.activeBusiness?.id;
      if (!bizId) return;
      try {
        const { api } = getWebFirebase();
        await api.markNotificationRead({ businessId: bizId, notificationId });
        setNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
        );
      } catch {
        // Non-blocking UI feedback
      }
    },
    [context?.activeBusiness?.id],
  );

  const signOut = useCallback(async () => {
    if (sandboxMode) {
      exitSandboxDemo();
      return;
    }
    const firebase = getWebFirebaseSafe();
    if (firebase) {
      await signOutClient(firebase.auth);
    }
  }, [exitSandboxDemo, sandboxMode]);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const value = useMemo<MerchantSessionContextValue>(
    () => ({
      firebaseUser,
      sandboxMode,
      authReady,
      language,
      setLanguage,
      context,
      activeBusinessId,
      activeBusiness: context?.activeBusiness ?? null,
      activeMembership: context?.activeMembership ?? null,
      recentSales,
      notifications,
      unreadCount,
      loadingContext,
      error,
      clearError: () => setError(null),
      addingShop,
      setAddingShop,
      loadContext,
      markNotificationRead,
      enterSandboxDemo,
      exitSandboxDemo,
      signOut,
    }),
    [
      firebaseUser,
      sandboxMode,
      authReady,
      language,
      setLanguage,
      context,
      activeBusinessId,
      recentSales,
      notifications,
      unreadCount,
      loadingContext,
      error,
      addingShop,
      loadContext,
      markNotificationRead,
      enterSandboxDemo,
      exitSandboxDemo,
      signOut,
    ],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <MerchantSessionContext.Provider value={value}>{children}</MerchantSessionContext.Provider>
    </QueryClientProvider>
  );
}

export function useMerchantSession() {
  const ctx = useContext(MerchantSessionContext);
  if (!ctx) {
    throw new Error('useMerchantSession must be used inside MerchantProviders');
  }
  return ctx;
}
