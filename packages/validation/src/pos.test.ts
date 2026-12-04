import { describe, expect, it } from 'vitest';
import {
  CreateSaleInputSchema,
  RecordCustomerPaymentInputSchema,
  ReverseSaleInputSchema,
} from './pos';

describe('POS & Khata validation schemas', () => {
  it('validates sale payload without trusting client total fields', () => {
    const parsed = CreateSaleInputSchema.parse({
      businessId: 'biz_1',
      customerId: 'cust_1',
      items: [{ productId: 'prod_1', quantity: 2, unit: 'kg' }],
      discountMinor: 500,
      tenders: [{ method: 'credit', amountMinor: 13100 }],
      idempotencyKey: 'sale_20261205_001',
    });
    expect(parsed.items).toHaveLength(1);
  });

  it('rejects credit as payment settlement method', () => {
    expect(() =>
      RecordCustomerPaymentInputSchema.parse({
        businessId: 'biz_1',
        customerId: 'cust_1',
        amountMinor: 5000,
        method: 'credit',
        idempotencyKey: 'pay_20261205_001',
      }),
    ).toThrow();
  });

  it('requires explicit reason for sale reversal', () => {
    expect(() =>
      ReverseSaleInputSchema.parse({
        businessId: 'biz_1',
        saleId: 'sale_1',
        reason: 'no',
        idempotencyKey: 'rev_20261205_001',
      }),
    ).toThrow();
  });
});
