import { describe, expect, it } from 'vitest';
import {
  AdjustStockInputSchema,
  UpsertCustomerInputSchema,
  UpsertProductInputSchema,
} from './operations';

describe('operations validation schemas', () => {
  it('validates product creation in integer paise with explicit base unit', () => {
    const product = UpsertProductInputSchema.parse({
      businessId: 'biz_demo_1',
      name: 'Indrayani Rice',
      aliases: ['इंद्रायणी तांदूळ', 'chawal'],
      category: 'grains_pulses',
      baseUnit: 'kg',
      purchaseCostMinor: 5800,
      sellingPriceMinor: 6800,
      initialStockQty: 25,
      reorderPoint: 5,
    });
    expect(product.purchaseCostMinor).toBe(5800);
    expect(() =>
      UpsertProductInputSchema.parse({
        businessId: 'biz_demo_1',
        name: 'Rice',
        baseUnit: 'kg',
        purchaseCostMinor: 58.5,
        sellingPriceMinor: 6800,
      }),
    ).toThrow();
  });

  it('requires positive quantity, reason, and idempotencyKey for stock adjustments', () => {
    expect(() =>
      AdjustStockInputSchema.parse({
        businessId: 'biz_demo_1',
        productId: 'prod_1',
        direction: 'adjustment_out',
        quantity: 0,
        unit: 'kg',
        reason: 'Spoilage',
        idempotencyKey: 'adj_20261205_001',
      }),
    ).toThrow();
  });

  it('validates customer consent and credit limit in integer paise', () => {
    const customer = UpsertCustomerInputSchema.parse({
      businessId: 'biz_demo_1',
      name: 'Prakash Deshmukh',
      phoneE164: '+919811122233',
      preferredLanguage: 'mr',
      communicationConsent: true,
      creditLimitMinor: 500000,
    });
    expect(customer.creditLimitMinor).toBe(500000);
  });
});
