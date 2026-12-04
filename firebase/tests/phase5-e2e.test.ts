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

describe('Phase 5 AI Copilot & Voice-to-Ledger E2E', () => {
  let owner: { uid: string; idToken: string };
  let cashier: { uid: string; idToken: string };
  let bizId = '';
  let riceId = '';
  let customerId = '';

  beforeAll(async () => {
    const s = Date.now();
    owner = await createTestUser(`p5owner+${s}@dukaan.test`, 'Owner P5');
    cashier = await createTestUser(`p5cashier+${s}@dukaan.test`, 'Cashier P5');

    const bizRes = await callFn<{ business: { id: string } }>('createBusiness', owner.idToken, {
      name: 'P5 Kirana',
      businessType: 'kirana',
      address: 'Pune',
      city: 'Pune',
      state: 'Maharashtra',
      defaultLanguage: 'mr',
      taxMode: 'none',
      idempotencyKey: `p5_biz_${s}_001`,
    });
    bizId = bizRes.body.result?.business.id ?? '';

    const invRes = await callFn<{ inviteCode: string }>('inviteStaff', owner.idToken, {
      businessId: bizId,
      role: 'cashier',
      expiresInHours: 24,
    });
    await callFn('acceptStaffInvite', cashier.idToken, {
      businessId: bizId,
      inviteCode: invRes.body.result?.inviteCode,
    });

    const prod = await callFn<{ id: string }>('upsertProduct', owner.idToken, {
      businessId: bizId,
      name: 'Indrayani Rice',
      aliases: ['तांदूळ', 'चावल', 'rice'],
      category: 'grains_pulses',
      baseUnit: 'kg',
      purchaseCostMinor: 6000,
      sellingPriceMinor: 8000,
      taxRateBps: 0,
      initialStockQty: 50,
      reorderPoint: 10,
      idempotencyKey: `p5_prod_${s}_001`,
    });
    riceId = prod.body.result?.id ?? '';

    const cust = await callFn<{ id: string }>('upsertCustomer', owner.idToken, {
      businessId: bizId,
      name: 'Ramesh Patil',
      phoneE164: '+919822001199',
      creditLimitMinor: 500000,
    });
    customerId = cust.body.result?.id ?? '';
  });

  it('proposes Marathi udhar draft without mutating stock/ledger, rejects tampered/wrong-user confirm, and confirms idempotently', async () => {
    // 1. Propose Marathi voice-transcript udhar
    const prop = await callFn<{
      action: { id: string; status: string; payloadHash: string } | null;
      conversation: { messages: Array<{ intent?: string }> };
    }>('proposeOrAnswerCopilot', owner.idToken, {
      businessId: bizId,
      utterance: 'रमेश पाटील ला 3 किलो तांदूळ उधार द्या',
      language: 'mr',
      mode: 'voice_transcript',
    });

    expect(prop.status).toBe(200);
    const action = prop.body.result?.action;
    expect(action).not.toBeNull();
    expect(action?.status).toBe('pending_confirmation');

    // Verify stock and balance are UNCHANGED prior to confirmation
    const prodBefore = await callFn<{ items: Array<{ id: string; stockQty: number }> }>(
      'listProducts',
      owner.idToken,
      { businessId: bizId, limit: 10 },
    );
    expect(prodBefore.body.result?.items.find((p) => p.id === riceId)?.stockQty).toBe(50);

    // 2. Wrong user (cashier) cannot confirm owner's draft
    const wrongUser = await callFn('confirmCopilotAction', cashier.idToken, {
      businessId: bizId,
      actionId: action!.id,
      expectedPayloadHash: action!.payloadHash,
      idempotencyKey: 'wrong_user_attempt_001',
    });
    expect(wrongUser.status).toBe(403);

    // 3. Tampered payloadHash is rejected
    const tampered = await callFn('confirmCopilotAction', owner.idToken, {
      businessId: bizId,
      actionId: action!.id,
      expectedPayloadHash: 'f'.repeat(64),
      idempotencyKey: 'tamper_attempt_001',
    });
    expect(tampered.status).toBe(400);
    expect(tampered.body.error?.status).toBe('FAILED_PRECONDITION');

    // 4. Valid confirm posts sale & reduces stock
    const confirmed1 = await callFn<{ status: string; executedRefId?: string }>(
      'confirmCopilotAction',
      owner.idToken,
      {
        businessId: bizId,
        actionId: action!.id,
        expectedPayloadHash: action!.payloadHash,
        idempotencyKey: 'confirm_udhar_0001',
      },
    );
    expect(confirmed1.status).toBe(200);
    expect(confirmed1.body.result?.status).toBe('confirmed');

    // 5. Duplicate retry with identical idempotencyKey returns cleanly without double deduction
    const confirmed2 = await callFn<{ status: string; executedRefId?: string }>(
      'confirmCopilotAction',
      owner.idToken,
      {
        businessId: bizId,
        actionId: action!.id,
        expectedPayloadHash: action!.payloadHash,
        idempotencyKey: 'confirm_udhar_0001',
      },
    );
    expect(confirmed2.status).toBe(200);
    expect(confirmed2.body.result?.executedRefId).toBe(confirmed1.body.result?.executedRefId);

    const prodAfter = await callFn<{ items: Array<{ id: string; stockQty: number }> }>(
      'listProducts',
      owner.idToken,
      { businessId: bizId, limit: 10 },
    );
    expect(prodAfter.body.result?.items.find((p) => p.id === riceId)?.stockQty).toBe(47);

    // 6. Read-only query grounds balance from Firestore (3 * ₹80 = ₹240 = 24000 paise)
    const queryRes = await callFn<{
      action: unknown;
      readOnlyData?: { totalPendingMinor: number };
    }>('proposeOrAnswerCopilot', owner.idToken, {
      businessId: bizId,
      utterance: 'Ramesh ka kitna baki hai',
      language: 'hinglish',
      mode: 'text',
    });
    expect(queryRes.status).toBe(200);
    expect(queryRes.body.result?.action).toBeNull();
    expect(queryRes.body.result?.readOnlyData?.totalPendingMinor).toBe(24000);

    // 7. Cancelled payment draft makes zero ledger mutation
    const payProp = await callFn<{ action: { id: string } | null }>(
      'proposeOrAnswerCopilot',
      owner.idToken,
      {
        businessId: bizId,
        utterance: 'Ramesh paid ₹100 UPI',
        language: 'en',
        mode: 'text',
      },
    );
    expect(payProp.body.result?.action).not.toBeNull();
    const cancelRes = await callFn<{ status: string }>('cancelCopilotAction', owner.idToken, {
      businessId: bizId,
      actionId: payProp.body.result!.action!.id,
    });
    expect(cancelRes.body.result?.status).toBe('cancelled');

    const custAfter = await callFn<Array<{ id: string; balanceProjectionMinor: number }>>(
      'listCustomers',
      owner.idToken,
      { businessId: bizId, limit: 10 },
    );
    expect(custAfter.body.result?.find((c) => c.id === customerId)?.balanceProjectionMinor).toBe(
      24000,
    );
  });
});
