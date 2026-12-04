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

describe('Phase 3 POS, Khata Ledger, Reversals & Concurrency E2E', () => {
  let owner: { uid: string; idToken: string };
  let cashier: { uid: string; idToken: string };
  let bizId = '';
  let prodId = '';
  let custId = '';

  beforeAll(async () => {
    const s = Date.now();
    owner = await createTestUser(`p3owner+${s}@dukaan.test`, 'Owner P3');
    cashier = await createTestUser(`p3cashier+${s}@dukaan.test`, 'Cashier P3');

    const bizRes = await callFn<{ business: { id: string } }>('createBusiness', owner.idToken, {
      name: 'P3 Kirana',
      businessType: 'kirana',
      address: 'Pune',
      city: 'Pune',
      state: 'Maharashtra',
      defaultLanguage: 'mr',
      taxMode: 'none',
      idempotencyKey: `p3_biz_${s}_001`,
    });
    bizId = bizRes.body.result?.business.id ?? '';

    const inv = await callFn<{ inviteCode: string }>('inviteStaff', owner.idToken, {
      businessId: bizId,
      role: 'cashier',
    });
    await callFn('acceptStaffInvite', cashier.idToken, {
      inviteCode: inv.body.result?.inviteCode ?? '',
    });

    const prod = await callFn<{ id: string }>('upsertProduct', owner.idToken, {
      businessId: bizId,
      name: 'Basmati Rice',
      aliases: [],
      category: 'grains_pulses',
      baseUnit: 'kg',
      purchaseCostMinor: 9000,
      sellingPriceMinor: 11000,
      taxRateBps: 0,
      initialStockQty: 5,
      reorderPoint: 1,
      idempotencyKey: `p3_prod_${s}_001`,
    });
    prodId = prod.body.result?.id ?? '';

    const cust = await callFn<{ id: string }>('upsertCustomer', owner.idToken, {
      businessId: bizId,
      name: 'Khata Customer',
      phoneE164: '+919822998877',
      preferredLanguage: 'mr',
      communicationConsent: true,
      creditLimitMinor: 50000,
    });
    custId = cust.body.result?.id ?? '';
  });

  it('posts split-tender sale idempotently, rejects client total tampering, settles partial payment, reconciles, and reverses sale', async () => {
    const saleKey = `p3_sale_${Date.now()}_001`;

    // Client attempts to supply mismatched tender total (ignoring server price 2 * 11000 = 22000)
    const tampered = await callFn('createSale', cashier.idToken, {
      businessId: bizId,
      customerId: custId,
      items: [{ productId: prodId, quantity: 2, unit: 'kg' }],
      discountMinor: 0,
      tenders: [{ method: 'cash', amountMinor: 100 }],
      idempotencyKey: `tamper_${Date.now()}_01`,
    });
    expect(tampered.status).toBe(400);

    // Valid split sale: 2 kg = ₹220 (22000 paise) -> ₹100 cash + ₹120 credit
    const posted = await callFn<{
      sale: { id: string; grandTotalMinor: number; creditMinor: number };
    }>('createSale', cashier.idToken, {
      businessId: bizId,
      customerId: custId,
      items: [{ productId: prodId, quantity: 2, unit: 'kg' }],
      discountMinor: 0,
      tenders: [
        { method: 'cash', amountMinor: 10000 },
        { method: 'credit', amountMinor: 12000 },
      ],
      idempotencyKey: saleKey,
    });
    expect(posted.status).toBe(200);
    const saleId = posted.body.result?.sale.id ?? '';
    expect(posted.body.result?.sale.grandTotalMinor).toBe(22000);

    // Duplicate retry posts once
    const retry = await callFn<{ sale: { id: string } }>('createSale', cashier.idToken, {
      businessId: bizId,
      customerId: custId,
      items: [{ productId: prodId, quantity: 2, unit: 'kg' }],
      discountMinor: 0,
      tenders: [
        { method: 'cash', amountMinor: 10000 },
        { method: 'credit', amountMinor: 12000 },
      ],
      idempotencyKey: saleKey,
    });
    expect(retry.status).toBe(200);
    expect(retry.body.result?.sale.id).toBe(saleId);

    // Partial payment ₹50 (5000 paise) leaves ₹70 (7000 paise)
    const payRes = await callFn<{ updatedBalanceMinor: number }>(
      'recordCustomerPayment',
      cashier.idToken,
      {
        businessId: bizId,
        customerId: custId,
        amountMinor: 5000,
        method: 'upi',
        idempotencyKey: `pay_${Date.now()}_001`,
      },
    );
    expect(payRes.status).toBe(200);
    expect(payRes.body.result?.updatedBalanceMinor).toBe(7000);

    // Reconcile customer balance against ledgerEvents
    const rec = await callFn<{
      projectedMinor: number;
      authoritativeMinor: number;
      inSync: boolean;
    }>('reconcileCustomerBalance', owner.idToken, { businessId: bizId, customerId: custId });
    expect(rec.status).toBe(200);
    expect(rec.body.result?.inSync).toBe(true);
    expect(rec.body.result?.authoritativeMinor).toBe(7000);

    // Concurrent sales: remaining stock is 3 kg; two concurrent 2-kg sales -> only one succeeds!
    const [c1, c2] = await Promise.all([
      callFn('createSale', cashier.idToken, {
        businessId: bizId,
        items: [{ productId: prodId, quantity: 2, unit: 'kg' }],
        discountMinor: 0,
        tenders: [{ method: 'cash', amountMinor: 22000 }],
        idempotencyKey: `conc_1_${Date.now()}`,
      }),
      callFn('createSale', cashier.idToken, {
        businessId: bizId,
        items: [{ productId: prodId, quantity: 2, unit: 'kg' }],
        discountMinor: 0,
        tenders: [{ method: 'cash', amountMinor: 22000 }],
        idempotencyKey: `conc_2_${Date.now()}`,
      }),
    ]);
    const statuses = [c1.status, c2.status].sort();
    expect(statuses).toEqual([200, 400]);
    const failed = c1.status === 400 ? c1 : c2;
    expect(failed.body.error?.status).toBe('FAILED_PRECONDITION');

    // Cashier cannot reverse sale (403); Owner reverses the original credit sale
    const cashierRev = await callFn('reverseSale', cashier.idToken, {
      businessId: bizId,
      saleId,
      reason: 'Customer returned',
      idempotencyKey: `rev_cashier_${Date.now()}`,
    });
    expect(cashierRev.status).toBe(403);

    const ownerRev = await callFn<{ status: string }>('reverseSale', owner.idToken, {
      businessId: bizId,
      saleId,
      reason: 'Customer returned unopened bag',
      idempotencyKey: `rev_owner_${Date.now()}`,
    });
    expect(ownerRev.status).toBe(200);
    expect(ownerRev.body.result?.status).toBe('reversed');

    // Ledger events remain balanced & reconciled after reversal
    const recAfter = await callFn<{ authoritativeMinor: number; inSync: boolean }>(
      'reconcileCustomerBalance',
      owner.idToken,
      { businessId: bizId, customerId: custId },
    );
    expect(recAfter.body.result?.inSync).toBe(true);
    expect(recAfter.body.result?.authoritativeMinor).toBe(-5000);
  });
});
