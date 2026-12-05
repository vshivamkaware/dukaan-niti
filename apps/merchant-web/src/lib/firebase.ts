import {
  createMedusaApiClient,
  createMerchantApiClient,
  getFirebaseClient,
} from '@dukaan-niti/api-client';
import { getDemoSandboxApiClient, isSandboxModeActive } from './demoSandbox';

function shouldUseEmulator(): boolean {
  if (process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === 'false') {
    return false;
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
    if (!isLocal) return false;
  }
  return process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR === 'true' || !process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
}

export function getWebFirebase() {
  if (isSandboxModeActive()) {
    return {
      app: null as never,
      auth: null as never,
      db: null as never,
      functions: null as never,
      api: getDemoSandboxApiClient(),
    };
  }

  const services = getFirebaseClient({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    useEmulator: shouldUseEmulator(),
    emulatorHost: process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_HOST,
  });

  return {
    ...services,
    api: createMerchantApiClient(services.functions),
  };
}

export function getWebFirebaseSafe(): ReturnType<typeof getWebFirebase> | null {
  try {
    return getWebFirebase();
  } catch {
    return null;
  }
}

export function getWebMedusaClient() {
  const baseUrl =
    process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL?.trim() || 'http://127.0.0.1:9000';
  return createMedusaApiClient({
    baseUrl,
    getToken: async () => {
      try {
        const { auth } = getWebFirebase();
        return auth.currentUser ? await auth.currentUser.getIdToken() : null;
      } catch {
        return null;
      }
    },
  });
}
