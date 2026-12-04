import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { formatUserFriendlyError, type BusinessContextPayload } from '@dukaan-niti/api-client';
import type { SupportedLanguage } from '@dukaan-niti/domain';
import { getMobileFirebase } from '../lib/firebase';
import { registerMobilePushToken } from '../lib/notifications';
import { loadSavedLanguage, saveLanguagePreference } from '../lib/offlineStorage';

interface MerchantSessionValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  authUser: User | null;
  authReady: boolean;
  context: BusinessContextPayload | null;
  loadingContext: boolean;
  error: string | null;
  showOnboarding: boolean;
  setShowOnboarding: (show: boolean) => void;
  refreshContext: (businessId?: string) => Promise<void>;
  signOutUser: () => Promise<void>;
}

const MerchantSessionContext = createContext<MerchantSessionValue | null>(null);

export function MerchantSessionProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>('en');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [context, setContext] = useState<BusinessContextPayload | null>(null);
  const [loadingContext, setLoadingContext] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    void loadSavedLanguage().then((saved) => {
      if (saved) setLanguageState(saved);
    });
  }, []);

  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setLanguageState(lang);
    void saveLanguagePreference(lang);
  }, []);

  const refreshContext = useCallback(async (businessId?: string) => {
    setLoadingContext(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      const data = await api.getBusinessContext(businessId ? { businessId } : {});
      setContext(data);
      if (data.activeBusiness?.defaultLanguage) {
        setLanguageState(data.activeBusiness.defaultLanguage);
      } else if (data.userProfile?.preferredLanguage) {
        setLanguageState(data.userProfile.preferredLanguage);
      }
      if (data.activeBusiness?.id) {
        void registerMobilePushToken();
      }
      setShowOnboarding(!data.activeBusiness);
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setLoadingContext(false);
    }
  }, []);

  useEffect(() => {
    const { auth } = getMobileFirebase();
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        void refreshContext();
      } else {
        setContext(null);
        setShowOnboarding(false);
      }
    });
    return () => unsubscribe();
  }, [refreshContext]);

  const signOutUser = useCallback(async () => {
    const { auth } = getMobileFirebase();
    await signOut(auth);
  }, []);

  return (
    <MerchantSessionContext.Provider
      value={{
        language,
        setLanguage,
        authUser,
        authReady,
        context,
        loadingContext,
        error,
        showOnboarding,
        setShowOnboarding,
        refreshContext,
        signOutUser,
      }}
    >
      {children}
    </MerchantSessionContext.Provider>
  );
}

export function useMerchantSession(): MerchantSessionValue {
  const value = useContext(MerchantSessionContext);
  if (!value) {
    throw new Error('useMerchantSession must be used inside MerchantSessionProvider');
  }
  return value;
}
