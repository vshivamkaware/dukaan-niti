import { describe, expect, it } from 'vitest';
import { buildFinancialReportCsv, computeFinancialReportSummary, type Expense } from './finance.js';
import type { Product } from './operations.js';
import type { LedgerEvent, Sale } from './pos.js';

describe('financial report summary & CSV formula neutralization', () => {
  it('separates accrual gross/operating profit from cash flow in/out deterministically', () => {
    const sales: Sale[] = [
      {
        id: 's1',
        businessId: 'b1',
        receiptNumber: 'R-1',
        items: [],
        subtotalMinor: 100000,
        discountMinor: 0,
        taxMinor: 0,
        grandTotalMinor: 100000,
        paidMinor: 40000,
        creditMinor: 60000,
        estimatedCogsMinor: 75000,
        estimatedGrossProfitMinor: 25000,
        tenders: [],
        currency: 'INR',
        status: 'posted',
        idempotencyKey: 'k1',
        createdBy: 'u1',
        createdAt: '2026-12-05T10:00:00.000Z',
      },
    ];
    const expenses: Expense[] = [
      {
        id: 'e1',
        businessId: 'b1',
        category: 'electricity',
        description: '=HYPERLINK("http://evil","MSEB Bill")',
        amountMinor: 10000,
        method: 'upi',
        currency: 'INR',
        incurredAt: '2026-12-05T09:00:00.000Z',
        status: 'active',
        idempotencyKey: 'ek1',
        createdBy: 'u1',
        createdAt: '2026-12-05T09:00:00.000Z',
      },
    ];
    const ledgerEvents: LedgerEvent[] = [
      {
        id: 'l1',
        businessId: 'b1',
        customerId: 'c1',
        customerName: 'Ramesh',
        eventType: 'payment_credit',
        sourceType: 'payment',
        sourceId: 'l1',
        amountMinor: 20000,
        currency: 'INR',
        direction: 'credit',
        occurredAt: '2026-12-05T11:00:00.000Z',
        recordedAt: '2026-12-05T11:00:00.000Z',
        createdBy: 'u1',
        idempotencyKey: 'lk1',
      },
    ];
    const products: Product[] = [
      {
        id: 'p1',
        businessId: 'b1',
        name: 'Rice',
        normalizedName: 'rice',
        aliases: [],
        category: 'grains_pulses',
        baseUnit: 'kg',
        unitConversions: [],
        purchaseCostMinor: 6000,
        sellingPriceMinor: 8000,
        taxRateBps: 0,
        stockQty: 10,
        reorderPoint: 2,
        trackExpiry: false,
        status: 'active',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];

    const summary = computeFinancialReportSummary({
      startDateIso: '2026-12-01',
      endDateIso: '2026-12-31',
      sales,
      expenses,
      ledgerEvents,
      supplierPayments: [],
      products,
    });

    expect(summary.grossSalesMinor).toBe(100000);
    expect(summary.estimatedGrossProfitMinor).toBe(25000);
    expect(summary.estimatedOperatingProfitMinor).toBe(15000);
    expect(summary.cashFlowInMinor).toBe(60000);
    expect(summary.cashFlowOutMinor).toBe(10000);
    expect(summary.netCashFlowMinor).toBe(50000);
    expect(summary.inventoryValuationCostMinor).toBe(60000);

    const csv = buildFinancialReportCsv(summary, expenses);
    expect(csv).toContain("'=HYPERLINK");
  });
});
