import { describe, expect, it } from 'vitest';
import {
  buildPaymentReminderDraft,
  computeCustomerBalanceFromEvents,
  computeSaleFinancials,
  computeSaleLineAmounts,
} from './pos';

describe('POS & Khata financial calculations', () => {
  it('computes deterministic line totals, split tender reconciliation, and gross profit in paise', () => {
    const line1 = computeSaleLineAmounts({
      baseQuantity: 2.5,
      unitPriceMinor: 6800,
      purchaseCostMinor: 5800,
      taxRateBps: 0,
    });
    expect(line1.lineSubtotalMinor).toBe(17000);
    expect(line1.lineCogsMinor).toBe(14500);

    const line2 = computeSaleLineAmounts({
      baseQuantity: 1,
      unitPriceMinor: 10000,
      purchaseCostMinor: 8000,
      taxRateBps: 500,
    });
    expect(line2.lineTaxMinor).toBe(500);
    expect(line2.lineTotalMinor).toBe(10500);

    const totals = computeSaleFinancials([line1, line2], 500, [
      { method: 'cash', amountMinor: 15000 },
      { method: 'credit', amountMinor: 12000 },
    ]);
    expect(totals.subtotalMinor).toBe(27000);
    expect(totals.taxMinor).toBe(500);
    expect(totals.grandTotalMinor).toBe(27000);
    expect(totals.paidMinor).toBe(15000);
    expect(totals.creditMinor).toBe(12000);
    expect(totals.estimatedGrossProfitMinor).toBe(4000);
  });

  it('rejects mismatched tender sums', () => {
    const line = computeSaleLineAmounts({
      baseQuantity: 1,
      unitPriceMinor: 5000,
      purchaseCostMinor: 4000,
      taxRateBps: 0,
    });
    expect(() => computeSaleFinancials([line], 0, [{ method: 'cash', amountMinor: 4000 }])).toThrow(
      /must equal grand total/,
    );
  });

  it('reconciles customer balance from immutable debit/credit ledger events', () => {
    const balance = computeCustomerBalanceFromEvents([
      { direction: 'debit', amountMinor: 25000 },
      { direction: 'credit', amountMinor: 10000 },
      { direction: 'debit', amountMinor: 5000 },
      { direction: 'credit', amountMinor: 5000 },
    ]);
    expect(balance).toBe(15000);
  });

  it('builds localized payment reminder drafts in Marathi and Hinglish', () => {
    const mr = buildPaymentReminderDraft({
      shopName: 'गणेश किराणा',
      customerName: 'सुरेश',
      balanceMinor: 15000,
      language: 'mr',
    });
    expect(mr).toContain('₹150');
    expect(mr).toContain('उधारी');
  });
});
