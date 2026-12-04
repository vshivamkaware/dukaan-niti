import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { ref, uploadString } from 'firebase/storage';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'demo-dukaan-niti';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      rules: readFileSync(resolve(__dirname, '../storage.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 9199,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe('Phase 1 tenant isolation and RBAC Firestore/Storage rules', () => {
  it('allows active members to read their own tenant and denies cross-tenant reads', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users/owner_a'), { uid: 'owner_a', displayName: 'Owner A' });
      await setDoc(doc(db, 'businesses/biz_a'), { id: 'biz_a', name: 'Shop A' });
      await setDoc(doc(db, 'businesses/biz_a/members/owner_a'), {
        uid: 'owner_a',
        role: 'business_owner',
        status: 'active',
      });
      await setDoc(doc(db, 'businesses/biz_a/members/cashier_a'), {
        uid: 'cashier_a',
        role: 'cashier',
        status: 'active',
      });
      await setDoc(doc(db, 'businesses/biz_a/dashboardSummary/current'), {
        todaySalesMinor: 50000,
      });
      await setDoc(doc(db, 'businesses/biz_a/staffInvites/inv_1'), {
        inviteCode: 'SECRET12',
        role: 'cashier',
      });
      await setDoc(doc(db, 'businesses/biz_a/auditLogs/aud_1'), {
        action: 'business.created',
      });
      await setDoc(doc(db, 'businesses/biz_b'), { id: 'biz_b', name: 'Shop B' });
      await setDoc(doc(db, 'inviteCodes/SECRET12'), { businessId: 'biz_a' });
    });

    const ownerADb = testEnv.authenticatedContext('owner_a').firestore();
    await assertSucceeds(getDoc(doc(ownerADb, 'users/owner_a')));
    await assertSucceeds(getDoc(doc(ownerADb, 'businesses/biz_a')));
    await assertSucceeds(getDoc(doc(ownerADb, 'businesses/biz_a/staffInvites/inv_1')));
    await assertSucceeds(getDoc(doc(ownerADb, 'businesses/biz_a/auditLogs/aud_1')));

    // Owner A cannot read Business B or inviteCodes index
    await assertFails(getDoc(doc(ownerADb, 'businesses/biz_b')));
    await assertFails(getDoc(doc(ownerADb, 'inviteCodes/SECRET12')));

    // Cashier A can read business & dashboard & own membership, but NOT staffInvites or auditLogs or owner doc
    const cashierADb = testEnv.authenticatedContext('cashier_a').firestore();
    await assertSucceeds(getDoc(doc(cashierADb, 'businesses/biz_a')));
    await assertSucceeds(getDoc(doc(cashierADb, 'businesses/biz_a/dashboardSummary/current')));
    await assertSucceeds(getDoc(doc(cashierADb, 'businesses/biz_a/members/cashier_a')));
    await assertFails(getDoc(doc(cashierADb, 'businesses/biz_a/members/owner_a')));
    await assertFails(getDoc(doc(cashierADb, 'businesses/biz_a/staffInvites/inv_1')));
    await assertFails(getDoc(doc(cashierADb, 'businesses/biz_a/auditLogs/aud_1')));
  });

  it('denies all direct client writes to privileged collections (preventing self-assigned owner/admin)', async () => {
    const attackerDb = testEnv.authenticatedContext('attacker').firestore();
    await assertFails(
      setDoc(doc(attackerDb, 'businesses/biz_x/members/attacker'), {
        uid: 'attacker',
        role: 'business_owner',
        status: 'active',
      }),
    );
    await assertFails(setDoc(doc(attackerDb, 'businesses/biz_x'), { name: 'Hacked' }));
    await assertFails(
      setDoc(doc(attackerDb, 'users/attacker/memberships/biz_x'), {
        role: 'business_owner',
      }),
    );
  });

  it('denies direct client writes to products, inventoryMovements, and customers and blocks cross-tenant reads', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'businesses/biz_a/members/cashier_a'), {
        uid: 'cashier_a',
        role: 'cashier',
        status: 'active',
      });
      await setDoc(doc(db, 'businesses/biz_a/products/prod_1'), { name: 'Rice', stockQty: 10 });
      await setDoc(doc(db, 'businesses/biz_b/products/prod_2'), { name: 'Wheat', stockQty: 20 });
    });

    const cashierADb = testEnv.authenticatedContext('cashier_a').firestore();
    await assertSucceeds(getDoc(doc(cashierADb, 'businesses/biz_a/products/prod_1')));
    await assertFails(getDoc(doc(cashierADb, 'businesses/biz_b/products/prod_2')));
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/products/prod_1'), { name: 'Rice', stockQty: 999 }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/inventoryMovements/mov_1'), { delta: 100 }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/customers/cust_1'), { balanceProjectionMinor: 0 }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/sales/sale_1'), { grandTotalMinor: 1 }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/ledgerEvents/ev_1'), { amountMinor: 1 }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/invoices/inv_1'), { grandTotalMinor: 1 }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/aiConversations/conv_1'), { title: 'Hacked' }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/aiActions/act_1'), { status: 'confirmed' }),
    );
    await assertFails(setDoc(doc(cashierADb, 'businesses/biz_a/aiUsage/2026-12-05'), { count: 0 }));
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/expenses/exp_1'), { amountMinor: 1 }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/purchaseOrders/po_1'), { status: 'received' }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/supplierPayments/sp_1'), { amountMinor: 1 }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/marketingCampaigns/cmp_1'), { status: 'sent' }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'businesses/biz_a/notifications/n_1'), { read: true }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'users/cashier_a/pushTokens/t_1'), { token: 'hacked' }),
    );
    await assertFails(
      setDoc(doc(cashierADb, 'platformRoles/cashier_a'), { role: 'platform_owner' }),
    );
    await assertFails(setDoc(doc(cashierADb, 'platformAuditLogs/log_1'), { action: 'spoof' }));
  });

  it('enforces tenant-scoped Storage bill image upload rules and denies cross-tenant/non-image uploads', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'businesses/biz_a/members/owner_a'), {
        uid: 'owner_a',
        role: 'business_owner',
        status: 'active',
      });
      await setDoc(doc(db, 'businesses/biz_a/members/cashier_a'), {
        uid: 'cashier_a',
        role: 'cashier',
        status: 'active',
      });
    });

    const ownerStorage = testEnv.authenticatedContext('owner_a').storage();
    await assertSucceeds(
      uploadString(ref(ownerStorage, 'businesses/biz_a/bills/bill1.jpg'), 'jpegbytes', 'raw', {
        contentType: 'image/jpeg',
      }),
    );

    // Non-image contentType rejected
    await assertFails(
      uploadString(ref(ownerStorage, 'businesses/biz_a/bills/bad.txt'), 'text', 'raw', {
        contentType: 'text/plain',
      }),
    );

    // Cross-tenant upload rejected
    await assertFails(
      uploadString(ref(ownerStorage, 'businesses/biz_b/bills/bill2.jpg'), 'jpegbytes', 'raw', {
        contentType: 'image/jpeg',
      }),
    );

    // Cashier cannot upload supplier bills
    const cashierStorage = testEnv.authenticatedContext('cashier_a').storage();
    await assertFails(
      uploadString(ref(cashierStorage, 'businesses/biz_a/bills/bill3.jpg'), 'jpegbytes', 'raw', {
        contentType: 'image/jpeg',
      }),
    );
  });
});
