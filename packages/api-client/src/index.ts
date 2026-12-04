import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
  type FirebaseOptions,
} from 'firebase/app';

export interface FirebaseClientEnv {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  useEmulator: boolean;
}

export interface HealthCheckResponse {
  status: 'ok';
  service: 'dukaan-niti-functions';
  emulator: boolean;
  timestampIso: string;
}

export function resolveFirebaseOptions(env: FirebaseClientEnv): FirebaseOptions {
  const projectId = env.projectId?.trim() || 'demo-dukaan-niti';
  if (env.useEmulator) {
    return {
      apiKey: env.apiKey?.trim() || 'demo-api-key',
      authDomain: env.authDomain?.trim() || `${projectId}.firebaseapp.com`,
      projectId,
      storageBucket: env.storageBucket?.trim() || `${projectId}.firebasestorage.app`,
      messagingSenderId: env.messagingSenderId?.trim() || '000000000000',
      appId: env.appId?.trim() || '1:000000000000:web:demo',
    };
  }

  if (!env.apiKey || !env.projectId || !env.appId) {
    throw new Error(
      'Missing required Firebase client configuration (apiKey, projectId, appId) when emulator mode is disabled.',
    );
  }

  return {
    apiKey: env.apiKey,
    authDomain: env.authDomain,
    projectId: env.projectId,
    storageBucket: env.storageBucket,
    messagingSenderId: env.messagingSenderId,
    appId: env.appId,
  };
}

export function getOrInitFirebaseWebApp(env: FirebaseClientEnv): FirebaseApp {
  if (getApps().length > 0) {
    return getApp();
  }
  return initializeApp(resolveFirebaseOptions(env));
}
