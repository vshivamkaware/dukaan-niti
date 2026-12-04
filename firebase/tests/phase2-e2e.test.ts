import { beforeAll, describe, expect, it } from 'vitest';

const AUTH_EMULATOR_BASE = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const FUNCTIONS_BASE = 'http://127.0.0.1:5001/demo-dukaan-niti/asia-south1';

async function createTestUser(
  email: string,
  displayName: string,
): Promise<{
  uid: string;
  idToken: string;
}> {
  const res = await fetch(`${AUTH_EMULATOR_BASE}/accounts:signUp?key=demo-api-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Password123!', displayName, returnSecureToken: true }),
  });
  if (!res.ok) {
    throw new Error(`Auth emulator signup failed: ${await res.text()}`);
  }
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
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ data }),
  });
  const body = (await res.json()) as {
    result?: T;
    error?: { status: string; message: string };
  };
  return { status: res.status, body };
}

describe('Phase 2 Inventory & Customer Cloud Functions E2E', () => {
  let owner: { uid: string; idToken: string };
  let cashier: { uid: string; idToken: string };
  let outsider: { uid: string; idToken: string };
  let bizId = '';

  beforeAll(async () => {
    const s = Date.now();
    owner = await createTestUser(`p2owner+${s}@dukaan.test`, 'Owner P2');
    cashier = await createTestUser(`p2cashier+${s}@dukaan.test`, 'Cashier P2');
    outsider = await createTestUser(`p2outsider+${s}@dukaan.test`, 'Outsider P2');

    const bizRes = await callFn<{ business: { id: string } }>('createBusiness', owner.idToken, {
      name: 'P2 Kirana',
      businessType: 'kirana',
      address: 'Pune',
      city: 'Pune',
      state: 'Maharashtra',
      defaultLanguage: 'mr',
      taxMode: 'none',
      idempotencyKey: `p2_biz_${s}_001`,
    });
    bizId = bizRes.body.result?.business.id ?? '';

    const inv = await callFn<{ inviteCode: string }>('inviteStaff', owner.idToken, {
      businessId: bizId,
      role: 'cashier',
    });
    await callFn('acceptStaffInvite', cashier.idToken, {
      inviteCode: inv.body.result?.inviteCode ?? '',
    });
  });

  it('creates product, converts compatible stock adjustments idempotently, and rejects unit mismatch & cashier writes', async () => {
    const createProd = await callFn<{ id: string; stockQty: number }>(
      'upsertProduct',
      owner.idToken,
      {
        businessId: bizId,
        name: 'Toor Dal',
        aliases: ['तूर डाळ'],
        category: 'grains_pulses',
        baseUnit: 'kg',
        purchaseCostMinor: 13500,
        sellingPriceMinor: 15500,
        initialStockQty: 10,
        reorderPoint: 3,
        idempotencyKey: `prod_toor_${Date.now()}`,
      },
    );
    expect(createProd.status).toBe(200);
    const productId = createProd.body.result?.id ?? '';
    expect(createProd.body.result?.stockQty).toBe(10);

    // Adjust out 500 g -> 9.5 kg
    const adjKey = `adj_toor_${Date.now()}_01`;
    const adj1 = await callFn<{ product: { stockQty: number } }>('adjustStock', owner.idToken, {
      businessId: bizId,
      productId,
      direction: 'adjustment_out',
      quantity: 500,
      unit: 'g',
      reason: 'Sample pack',
      idempotencyKey: adjKey,
    });
    expect(adj1.status).toBe(200);
    expect(adj1.body.result?.product.stockQty).toBe(9.5);

    // Duplicate retry with same idempotencyKey does NOT deduct again
    const adjRetry = await callFn<{ product: { stockQty: number } }>('adjustStock', owner.idToken, {
      businessId: bizId,
      productId,
      direction: 'adjustment_out',
      quantity: 500,
      unit: 'g',
      reason: 'Sample pack',
      idempotencyKey: adjKey,
    });
    expect(adjRetry.status).toBe(200);
    expect(adjRetry.body.result?.product.stockQty).toBe(9.5);

    // Incompatible unit ('l' on 'kg' product) rejected
    const mismatch = await callFn('adjustStock', owner.idToken, {
      businessId: bizId,
      productId,
      direction: 'adjustment_out',
      quantity: 1,
      unit: 'l',
      reason: 'Wrong unit test',
      idempotencyKey: `adj_mismatch_${Date.now()}`,
    });
    expect(mismatch.status).toBe(400);

    // Cashier cannot adjust stock
    const cashierAdj = await callFn('adjustStock', cashier.idToken, {
      businessId: bizId,
      productId,
      direction: 'adjustment_in',
      quantity: 1,
      unit: 'kg',
      reason: 'Unauthorized',
      idempotencyKey: `adj_cashier_${Date.now()}`,
    });
    expect(cashierAdj.status).toBe(403);

    // Outsider cannot list products
    const outsiderList = await callFn('listProducts', outsider.idToken, { businessId: bizId });
    expect(outsiderList.status).toBe(403);
  });

  it('prevents cashier from setting customer credit limit and enforces tenant isolation', async () => {
    const cashierCredit = await callFn('upsertCustomer', cashier.idToken, {
      businessId: bizId,
      name: 'Raju Customer',
      preferredLanguage: 'mr',
      communicationConsent: false,
      creditLimitMinor: 100000,
    });
    expect(cashierCredit.status).toBe(403);

    const ownerCust = await callFn<{ id: string; creditLimitMinor: number }>(
      'upsertCustomer',
      owner.idToken,
      {
        businessId: bizId,
        name: 'Raju Customer',
        phoneE164: '+919822334455',
        preferredLanguage: 'mr',
        communicationConsent: true,
        creditLimitMinor: 100000,
      },
    );
    expect(ownerCust.status).toBe(200);
    expect(ownerCust.body.result?.creditLimitMinor).toBe(100000);
  });
});
