import { getApps, initializeApp } from 'firebase-admin/app';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';

if (getApps().length === 0) {
  initializeApp();
}

setGlobalOptions({
  region: 'asia-south1',
  maxInstances: 10,
});

export interface HealthPayload {
  status: 'ok';
  service: 'dukaan-niti-functions';
  emulator: boolean;
  timestampIso: string;
}

export function buildHealthPayload(now: Date = new Date()): HealthPayload {
  return {
    status: 'ok',
    service: 'dukaan-niti-functions',
    emulator: process.env.FUNCTIONS_EMULATOR === 'true',
    timestampIso: now.toISOString(),
  };
}

export const healthCheck = onRequest({ cors: false }, (_req, res) => {
  res.status(200).json(buildHealthPayload());
});
