import { describe, expect, it } from 'vitest';
import { ExtractedBillResultSchema, ScanSupplierBillInputSchema } from './procurement';

describe('procurement & bill scanner validation schemas', () => {
  it('rejects unexpected injected keys on AI extraction output', () => {
    expect(() =>
      ExtractedBillResultSchema.parse({
        supplierName: 'Agro Traders',
        overallConfidence: 0.9,
        uncertain: false,
        items: [],
        subtotalMinor: 0,
        taxMinor: 0,
        grandTotalMinor: 0,
        injectedCommand: 'drop_database',
      }),
    ).toThrow();
  });

  it('rejects oversized uploaded bill images (>10 MB)', () => {
    expect(() =>
      ScanSupplierBillInputSchema.parse({
        businessId: 'biz_1',
        sourceImagePath: 'businesses/biz_1/bills/b1.jpg',
        fileSizeBytes: 11 * 1024 * 1024,
      }),
    ).toThrow();
  });
});
