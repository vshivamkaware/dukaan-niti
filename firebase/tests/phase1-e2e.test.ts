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
  idToken: string | null,
  data: Record<string, unknown>,
): Promise<{ status: number; body: { result?: T; error?: { status: string; message: string } } }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  const res = await fetch(`${FUNCTIONS_BASE}/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ data }),
  });
  const body = (await res.json()) as {
    result?: T;
    error?: { status: string; message: string };
  };
  return { status: res.status, body };
}

describe('Phase 1 Cloud Functions end-to-end against Firebase Emulators', () => {
  let ownerA: { uid: string; idToken: string };
  let staffA: { uid: string; idToken: string };
  let ownerB: { uid: string; idToken: string };

  beforeAll(async () => {
    const suffix = Date.now();
    ownerA = await createTestUser(`ownera+${suffix}@dukaan.test`, 'Ramesh Kulkarni');
    staffA = await createTestUser(`staffa+${suffix}@dukaan.test`, 'Suresh Patil');
    ownerB = await createTestUser(`ownerb+${suffix}@dukaan.test`, 'Mahesh Joshi');
  });

  it('rejects unauthenticated callable invocations', async () => {
    const res = await callFn('createBusiness', null, {
      name: 'Unauth Shop',
      businessType: 'kirana',
      address: 'Pune',
      city: 'Pune',
      state: 'Maharashtra',
      defaultLanguage: 'mr',
      idempotencyKey: 'unauth_attempt_0001',
    });
    expect(res.status).toBe(401);
  });

  it('creates business idempotently, invites/accepts staff with server role, enforces RBAC and tenant isolation', async () => {
    const idemKey = `create_biz_${Date.now()}_001`;
    const first = await callFn<{ business: { id: string; name: string; isDemo: boolean } }>(
      'createBusiness',
      ownerA.idToken,
      {
        name: 'Kulkarni Kirana Store',
        businessType: 'kirana',
        address: 'Shop 7, Kothrud Stand',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411038',
        defaultLanguage: 'mr',
        taxMode: 'none',
        idempotencyKey: idemKey,
      },
    );
    expect(first.status).toBe(200);
    const bizAId = first.body.result?.business.id ?? '';
    expect(bizAId.length).toBeGreaterThan(0);
    expect(first.body.result?.business.isDemo).toBe(false);

    // Retry with same idempotencyKey returns same business ID without duplicating
    const retry = await callFn<{ business: { id: string } }>('createBusiness', ownerA.idToken, {
      name: 'Kulkarni Kirana Store',
      businessType: 'kirana',
      address: 'Shop 7, Kothrud Stand',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411038',
      defaultLanguage: 'mr',
      taxMode: 'none',
      idempotencyKey: idemKey,
    });
    expect(retry.status).toBe(200);
    expect(retry.body.result?.business.id).toBe(bizAId);

    // Owner A invites staffA as cashier
    const inviteRes = await callFn<{ inviteCode: string; role: string }>(
      'inviteStaff',
      ownerA.idToken,
      {
        businessId: bizAId,
        role: 'cashier',
      },
    );
    expect(inviteRes.status).toBe(200);
    const inviteCode = inviteRes.body.result?.inviteCode ?? '';
    expect(inviteCode.length).toBe(8);

    // Staff A accepts invite and gets server-stored cashier role
    const acceptRes = await callFn<{ businessId: string; membership: { role: string } }>(
      'acceptStaffInvite',
      staffA.idToken,
      { inviteCode },
    );
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.result?.businessId).toBe(bizAId);
    expect(acceptRes.body.result?.membership.role).toBe('cashier');

    // Cashier cannot update shop profile or invite staff
    const cashierEdit = await callFn('updateShopProfile', staffA.idToken, {
      businessId: bizAId,
      name: 'Hijacked Name',
      businessType: 'kirana',
      address: 'Shop 7, Kothrud Stand',
      city: 'Pune',
      state: 'Maharashtra',
      defaultLanguage: 'mr',
      taxMode: 'none',
    });
    expect(cashierEdit.status).toBe(403);

    const cashierInvite = await callFn('inviteStaff', staffA.idToken, {
      businessId: bizAId,
      role: 'manager',
    });
    expect(cashierInvite.status).toBe(403);

    // Owner B cannot access Business A context
    const crossTenant = await callFn('getBusinessContext', ownerB.idToken, {
      businessId: bizAId,
    });
    expect(crossTenant.status).toBe(403);

    // Owner B can bootstrap a clearly labelled demo tenant
    const demoRes = await callFn<{ business: { isDemo: boolean; demoLabel?: string } }>(
      'bootstrapDemoBusiness',
      ownerB.idToken,
      {
        preferredLanguage: 'mr',
        idempotencyKey: `demo_biz_${Date.now()}_001`,
      },
    );
    expect(demoRes.status).toBe(200);
    expect(demoRes.body.result?.business.isDemo).toBe(true);
    expect(demoRes.body.result?.business.demoLabel).toContain('DEMO');
  });
});
