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

describe('Phase 6 Suppliers, Expenses & Financial Reports E2E', () => {
  let owner: { uid: string; idToken: string };
  let cashier: { uid: string; idToken: string };
  let bizId = '';
  let prodId = '';
  let supId = '';

  beforeAll(async () => {
    const s = Date.now();
    owner = await createTestUser(`p6owner+${s}@dukaan.test`, 'Owner P6');
    cashier = await createTestUser(`p6cashier+${s}@dukaan.test`, 'Cashier P6');

    const bizRes = await callFn<{ business: { id: string } }>('createBusiness', owner.idToken, {
      name: 'P6 Kirana',
      businessType: 'kirana',
      address: 'Pune',
      city: 'Pune',
      state: 'Maharashtra',
      defaultLanguage: 'en',
      taxMode: 'none',
      idempotencyKey: `p6_biz_${s}_001`,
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

    const prod = await callFn<{ id: string }>('upsertProduct', owner.idToken, {
      businessId: bizId,
      name: 'Toor Dal',
      category: 'grains_pulses',
      baseUnit: 'kg',
      purchaseCostMinor: 11000,
      sellingPriceMinor: 14000,
      taxRateBps: 0,
      initialStockQty: 10,
      reorderPoint: 3,
      idempotencyKey: `p6_prod_${s}_001`,
    });
    prodId = prod.body.result?.id ?? '';

    const sup = await callFn<{ id: string }>('upsertSupplier', owner.idToken, {
      businessId: bizId,
      name: 'Deccan Pulses Depot',
      phoneE164: '+919822334455',
    });
    supId = sup.body.result?.id ?? '';
  });

  it('handles PO lifecycle -> stock & payable, supplier payment blocking overpayment, expenses & voiding, and RBAC-guarded financial reports', async () => {
    const today = new Date().toISOString().slice(0, 10);

    // 1. Create & receive PO (10 kg @ ₹120 = ₹1200 payable = 120000 paise)
    const po = await callFn<{ id: string; status: string; totalMinor: number }>(
      'createPurchaseOrder',
      owner.idToken,
      {
        businessId: bizId,
        supplierId: supId,
        items: [{ productId: prodId, quantity: 10, unit: 'kg', unitCostMinor: 12000 }],
        idempotencyKey: 'p6_po_create_0001',
      },
    );
    expect(po.status).toBe(200);
    expect(po.body.result?.totalMinor).toBe(120000);

    const recv = await callFn<{ status: string }>('updatePurchaseOrderStatus', owner.idToken, {
      businessId: bizId,
      purchaseOrderId: po.body.result!.id,
      nextStatus: 'received',
      idempotencyKey: 'p6_po_recv_0001',
    });
    expect(recv.status).toBe(200);
    expect(recv.body.result?.status).toBe('received');

    // Receiving a received PO again is a safe no-op (stock stays 20 kg)
    const recvAgain = await callFn<{ status: string }>('updatePurchaseOrderStatus', owner.idToken, {
      businessId: bizId,
      purchaseOrderId: po.body.result!.id,
      nextStatus: 'received',
      idempotencyKey: 'p6_po_recv_0002',
    });
    expect(recvAgain.status).toBe(200);

    // 2. Overpayment above payableMinor is blocked; exact partial payment succeeds
    const overPay = await callFn('recordSupplierPayment', owner.idToken, {
      businessId: bizId,
      supplierId: supId,
      amountMinor: 150000,
      method: 'upi',
      idempotencyKey: 'p6_suppay_over_0001',
    });
    expect(overPay.status).toBe(400);
    expect(overPay.body.error?.status).toBe('FAILED_PRECONDITION');

    const supPay = await callFn<{ updatedPayableMinor: number }>(
      'recordSupplierPayment',
      owner.idToken,
      {
        businessId: bizId,
        supplierId: supId,
        amountMinor: 50000,
        method: 'upi',
        idempotencyKey: 'p6_suppay_ok_0001',
      },
    );
    expect(supPay.status).toBe(200);
    expect(supPay.body.result?.updatedPayableMinor).toBe(70000);

    // 3. Post a cash sale (5 kg @ ₹140 = ₹700 revenue, COGS 5 * ₹120 = ₹600 -> ₹100 gross profit)
    const saleRes = await callFn('createSale', owner.idToken, {
      businessId: bizId,
      items: [{ productId: prodId, quantity: 5, unit: 'kg' }],
      discountMinor: 0,
      tenders: [{ method: 'cash', amountMinor: 70000 }],
      idempotencyKey: 'p6_sale_0001',
    });
    expect(saleRes.status).toBe(200);

    // 4. Create active expense (₹40) + voided expense (₹200)
    await callFn('createExpense', owner.idToken, {
      businessId: bizId,
      category: 'packaging',
      description: 'Paper bags',
      amountMinor: 4000,
      method: 'cash',
      incurredAt: today,
      idempotencyKey: 'p6_exp_active_0001',
    });
    const toVoid = await callFn<{ id: string }>('createExpense', owner.idToken, {
      businessId: bizId,
      category: 'other',
      description: 'Duplicate entry',
      amountMinor: 20000,
      method: 'cash',
      incurredAt: today,
      idempotencyKey: 'p6_exp_void_0001',
    });
    await callFn('voidExpense', owner.idToken, {
      businessId: bizId,
      expenseId: toVoid.body.result!.id,
      reason: 'Entered twice by mistake',
    });

    // 5. Cashier cannot access full financial report (403); Owner gets exact P&L & Cash Flow
    const cashierReport = await callFn('getFinancialReport', cashier.idToken, {
      businessId: bizId,
      startDateIso: today,
      endDateIso: today,
    });
    expect(cashierReport.status).toBe(403);

    const ownerReport = await callFn<{
      summary: {
        grossSalesMinor: number;
        estimatedGrossProfitMinor: number;
        totalExpensesMinor: number;
        estimatedOperatingProfitMinor: number;
        netCashFlowMinor: number;
      };
      csvContent: string;
    }>('getFinancialReport', owner.idToken, {
      businessId: bizId,
      startDateIso: today,
      endDateIso: today,
    });
    expect(ownerReport.status).toBe(200);
    expect(ownerReport.body.result?.summary.grossSalesMinor).toBe(70000);
    expect(ownerReport.body.result?.summary.estimatedGrossProfitMinor).toBe(10000);
    expect(ownerReport.body.result?.summary.totalExpensesMinor).toBe(4000);
    expect(ownerReport.body.result?.summary.estimatedOperatingProfitMinor).toBe(6000);
    // Cash in 70000 - (expenses 4000 + supplier payment 50000) = 16000
    expect(ownerReport.body.result?.summary.netCashFlowMinor).toBe(16000);
    expect(ownerReport.body.result?.csvContent).toContain('Estimated Operating Profit');
  });
});
