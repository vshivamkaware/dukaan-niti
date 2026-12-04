import {
  createMedusaApiClient,
  createMerchantApiClient,
  getFirebaseClient,
} from '@dukaan-niti/api-client';

export function getWebFirebase() {
  const services = getFirebaseClient({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    useEmulator: process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR !== 'false',
    emulatorHost: process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_HOST,
  });

  return {
    ...services,
    api: createMerchantApiClient(services.functions),
  };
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
