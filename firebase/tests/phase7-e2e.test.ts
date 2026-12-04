import { beforeAll, describe, expect, it } from 'vitest';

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

describe('Phase 7 Marketing Studio E2E', () => {
  let owner: { uid: string; idToken: string };
  let cashier: { uid: string; idToken: string };
  let bizId = '';
  let optedInCustId = '';

  beforeAll(async () => {
    const s = Date.now();
    owner = await createTestUser(`p7owner+${s}@dukaan.test`, 'Owner P7');
    cashier = await createTestUser(`p7cashier+${s}@dukaan.test`, 'Cashier P7');

    const bizRes = await callFn<{ business: { id: string } }>('createBusiness', owner.idToken, {
      name: 'P7 Kirana',
      businessType: 'kirana',
      address: 'Pune',
      city: 'Pune',
      state: 'Maharashtra',
      defaultLanguage: 'mr',
      taxMode: 'none',
      idempotencyKey: `p7_biz_${s}_001`,
    });
    bizId = bizRes.body.result?.business.id ?? '';

    const inv = await callFn<{ inviteCode: string }>('inviteStaff', owner.idToken, {
      businessId: bizId,
      role: 'cashier',
      expiresInHours: 24,
    });
    await callFn('acceptStaffInvite', cashier.idToken, {
      businessId: bizId,
      inviteCode: inv.body.result?.inviteCode,
    });

    const c1 = await callFn<{ id: string }>('upsertCustomer', owner.idToken, {
      businessId: bizId,
      name: 'Sunita Joshi',
      phoneE164: '+919811223344',
      communicationConsent: true,
      creditLimitMinor: 100000,
    });
    optedInCustId = c1.body.result?.id ?? '';

    await callFn('upsertCustomer', owner.idToken, {
      businessId: bizId,
      name: 'OptOut Customer',
      phoneE164: '+919811223399',
      communicationConsent: false,
      creditLimitMinor: 100000,
    });
  });

  it('filters out opted-out customers, blocks cashier access, and enforces frequency-cap cooldown', async () => {
    // 1. Cashier denied (403)
    const denied = await callFn('createCampaignDraft', cashier.idToken, {
      businessId: bizId,
      title: 'Unauthorized',
      goal: 'festival_offer',
      language: 'mr',
      offerHeadline: 'Sale',
      cooldownHours: 48,
      idempotencyKey: 'p7_cashier_blocked_01',
    });
    expect(denied.status).toBe(403);

    // 2. Owner creates Marathi campaign draft -> only opted-in customer included
    const draft1 = await callFn<{
      id: string;
      status: string;
      eligibleCount: number;
      skippedNoConsentCount: number;
      recipients: Array<{ customerId: string; whatsappUrl?: string }>;
    }>('createCampaignDraft', owner.idToken, {
      businessId: bizId,
      title: 'Gudi Padwa Special',
      goal: 'festival_offer',
      language: 'mr',
      offerHeadline: 'ताजे साखर आणि तूप ऑफर',
      cooldownHours: 48,
      idempotencyKey: 'p7_cmp_0001_key',
    });
    expect(draft1.status).toBe(200);
    expect(draft1.body.result?.status).toBe('draft');
    expect(draft1.body.result?.eligibleCount).toBe(1);
    expect(draft1.body.result?.skippedNoConsentCount).toBe(1);
    expect(draft1.body.result?.recipients[0]?.customerId).toBe(optedInCustId);
    expect(draft1.body.result?.recipients[0]?.whatsappUrl).toContain('wa.me/919811223344');

    // 3. Mark recipient manually shared -> activates 48h cooldown
    const shared = await callFn('markCampaignRecipientShared', owner.idToken, {
      businessId: bizId,
      campaignId: draft1.body.result!.id,
      customerId: optedInCustId,
    });
    expect(shared.status).toBe(200);

    // 4. Subsequent campaign inside cooldown excludes customer cleanly
    const draft2 = await callFn<{
      eligibleCount: number;
      skippedCooldownCount: number;
    }>('createCampaignDraft', owner.idToken, {
      businessId: bizId,
      title: 'Follow-up Promo',
      goal: 'new_stock',
      language: 'en',
      offerHeadline: 'New Basmati arrived',
      cooldownHours: 48,
      idempotencyKey: 'p7_cmp_0002_key',
    });
    expect(draft2.status).toBe(200);
    expect(draft2.body.result?.eligibleCount).toBe(0);
    expect(draft2.body.result?.skippedCooldownCount).toBe(1);
  });
});
