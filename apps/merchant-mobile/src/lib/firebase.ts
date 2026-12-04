import { Platform } from 'react-native';
import { createMerchantApiClient, getFirebaseClient } from '@dukaan-niti/api-client';

export function getMobileFirebase() {
  const defaultEmulatorHost = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
  const services = getFirebaseClient({
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
    useEmulator: process.env.EXPO_PUBLIC_FIREBASE_USE_EMULATOR !== 'false',
    emulatorHost: process.env.EXPO_PUBLIC_EMULATOR_HOST || defaultEmulatorHost,
  });

  return {
    ...services,
    api: createMerchantApiClient(services.functions),
  };
}
