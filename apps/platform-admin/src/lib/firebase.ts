import {
  createMedusaApiClient,
  createMerchantApiClient,
  getFirebaseClient,
} from '@dukaan-niti/api-client';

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

export function getAdminFirebase() {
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

export function getAdminFirebaseSafe(): ReturnType<typeof getAdminFirebase> | null {
  try {
    return getAdminFirebase();
  } catch {
    return null;
  }
}

export function getAdminMedusaClient() {
  return createMedusaApiClient({
    baseUrl: process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL?.trim() || 'http://127.0.0.1:9000',
  });
}
