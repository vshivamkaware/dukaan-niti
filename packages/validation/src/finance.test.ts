import { describe, expect, it } from 'vitest';
import {
  CreateExpenseInputSchema,
  GetFinancialReportInputSchema,
  UpdatePurchaseOrderStatusInputSchema,
} from './finance.js';

describe('finance validation schemas', () => {
  it('validates positive paise expense creation and idempotency key', () => {
    const ok = CreateExpenseInputSchema.parse({
      businessId: 'biz_1',
      category: 'electricity',
      description: 'Shop electricity bill',
      amountMinor: 145000,
      method: 'upi',
      idempotencyKey: 'exp_2026_12_0001',
    });
    expect(ok.amountMinor).toBe(145000);

    expect(() =>
      CreateExpenseInputSchema.parse({
        businessId: 'biz_1',
        category: 'electricity',
        description: 'Zero expense',
        amountMinor: 0,
        method: 'upi',
        idempotencyKey: 'exp_2026_12_0002',
      }),
    ).toThrow();
  });

  it('validates PO transition statuses and report ISO dates', () => {
    const tr = UpdatePurchaseOrderStatusInputSchema.parse({
      businessId: 'biz_1',
      purchaseOrderId: 'po_1',
      nextStatus: 'received',
      idempotencyKey: 'po_recv_000001',
    });
    expect(tr.nextStatus).toBe('received');

    const rep = GetFinancialReportInputSchema.parse({
      businessId: 'biz_1',
      startDateIso: '2026-12-01',
      endDateIso: '2026-12-31',
    });
    expect(rep.startDateIso).toBe('2026-12-01');
  });
});
