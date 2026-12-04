import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const AUTH_EMULATOR_BASE = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const FUNCTIONS_BASE = 'http://127.0.0.1:5001/demo-dukaan-niti/asia-south1';

async function createTestUser(
  email: string,
  displayName: string,
): Promise<{ uid: string; idToken: string }> {
  const res = await fetch(`${AUTH_EMULATOR_BASE}/accounts:signUp?key=demo-api-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Password123!', displayName, returnSecureToken: true }),
  });
  const data = (await res.json()) as { localId: string; idToken: string };
  return { uid: data.localId, idToken: data.idToken };
}

async function callFn<T>(
  name: string,
  idToken: string,
  data: Record<string, unknown>,
): Promise<{ status: number; body: { result?: T; error?: { status: string; message: string } } }> {
  const res = await fetch(`${FUNCTIONS_BASE}/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ data }),
  });
  const body = (await res.json()) as {
    result?: T;
    error?: { status: string; message: string };
  };
  return { status: res.status, body };
}

describe('Phase 8 Notifications, Platform Admin Console & Quota Hardening E2E', () => {
  let merchant: { uid: string; idToken: string };
  let supportAgent: { uid: string; idToken: string };
  let platformOwner: { uid: string; idToken: string };
  let bizId = '';
  let testEnv: Awaited<ReturnType<typeof initializeTestEnvironment>>;

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({ projectId: 'demo-dukaan-niti' });
    const s = Date.now();
    merchant = await createTestUser(`p8merch+${s}@dukaan.test`, 'Merchant P8');
    supportAgent = await createTestUser(`p8support+${s}@dukaan.test`, 'Support P8');
    platformOwner = await createTestUser(`p8powner+${s}@dukaan.test`, 'Platform Owner');

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, `platformRoles/${supportAgent.uid}`), {
        uid: supportAgent.uid,
        role: 'support_agent',
        status: 'active',
        updatedAt: new Date().toISOString(),
      });
      await setDoc(doc(db, `platformRoles/${platformOwner.uid}`), {
        uid: platformOwner.uid,
        role: 'platform_owner',
        status: 'active',
        updatedAt: new Date().toISOString(),
      });
    });

    const biz = await callFn<{ business: { id: string } }>('createBusiness', merchant.idToken, {
      name: 'P8 Pilot Kirana',
      businessType: 'kirana',
      address: 'Kothrud, Pune',
      city: 'Pune',
      state: 'Maharashtra',
      defaultLanguage: 'mr',
      taxMode: 'none',
      idempotencyKey: `p8_biz_${s}_001`,
    });
    bizId = biz.body.result?.business.id ?? '';

    await callFn('upsertProduct', merchant.idToken, {
      businessId: bizId,
      name: 'Sugar',
      category: 'grains_pulses',
      baseUnit: 'kg',
      purchaseCostMinor: 3800,
      sellingPriceMinor: 4400,
      taxRateBps: 0,
      initialStockQty: 2,
      reorderPoint: 10,
      idempotencyKey: `p8_prod_${s}_001`,
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it('enforces platform-admin RBAC, updates tenant AI quota, triggers Copilot quota exhaustion, and serves notifications', async () => {
    // 1. Regular merchant blocked from platform admin endpoints
    const merchAdmin = await callFn('adminListTenants', merchant.idToken, { limit: 10 });
    expect(merchAdmin.status).toBe(403);

    // 2. Support agent can list tenants but is blocked (403) from modifying quotas/suspending
    const supList = await callFn<Array<{ id: string }>>('adminListTenants', supportAgent.idToken, {
      limit: 20,
    });
    expect(supList.status).toBe(200);
    expect(supList.body.result?.some((t) => t.id === bizId)).toBe(true);

    const supMutate = await callFn('adminUpdateTenantConfig', supportAgent.idToken, {
      businessId: bizId,
      dailyAiQuota: 5,
      reason: 'Unauthorized support attempt',
    });
    expect(supMutate.status).toBe(403);

    // 3. Platform owner lowers dailyAiQuota to 1 -> 1st Copilot query passes, 2nd returns resource-exhausted (429)
    const ownerUpdate = await callFn<{ dailyAiQuota: number }>(
      'adminUpdateTenantConfig',
      platformOwner.idToken,
      {
        businessId: bizId,
        dailyAiQuota: 1,
        reason: 'Pilot throttle verification',
      },
    );
    expect(ownerUpdate.status).toBe(200);
    expect(ownerUpdate.body.result?.dailyAiQuota).toBe(1);

    const cop1 = await callFn('proposeOrAnswerCopilot', merchant.idToken, {
      businessId: bizId,
      utterance: 'Today sales summary',
      language: 'en',
      mode: 'text',
    });
    expect(cop1.status).toBe(200);

    const cop2 = await callFn('proposeOrAnswerCopilot', merchant.idToken, {
      businessId: bizId,
      utterance: 'Today sales summary',
      language: 'en',
      mode: 'text',
    });
    expect(cop2.status).toBe(429);
    expect(cop2.body.error?.status).toBe('RESOURCE_EXHAUSTED');

    // 4. Push token registration + dynamic low-stock notification alert query
    const tok = await callFn<{ platform: string }>('registerPushToken', merchant.idToken, {
      platform: 'android',
      token: 'fcm_emulator_device_token_123456',
    });
    expect(tok.status).toBe(200);
    expect(tok.body.result?.platform).toBe('android');

    const notifs = await callFn<Array<{ type: string; title: string }>>(
      'listBusinessNotifications',
      merchant.idToken,
      { businessId: bizId, limit: 10 },
    );
    expect(notifs.status).toBe(200);
    expect(notifs.body.result?.some((n) => n.type === 'low_stock')).toBe(true);
  });
});
