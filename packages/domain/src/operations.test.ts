import { describe, expect, it } from 'vitest';
import {
  canManageInventory,
  canSetCustomerCreditLimit,
  parseProductCsvPreview,
  resolveProductBaseQuantity,
} from './operations';

describe('operations domain helpers', () => {
  it('converts compatible units and explicit conversions, and blocks unit mismatches', () => {
    const sugar = { baseUnit: 'kg' as const, unitConversions: [] };
    expect(resolveProductBaseQuantity(sugar, 500, 'g')).toBe(0.5);

    const biscuit = {
      baseUnit: 'pcs' as const,
      unitConversions: [{ fromUnit: 'box' as const, toBaseMultiplier: 12 }],
    };
    expect(resolveProductBaseQuantity(biscuit, 2, 'box')).toBe(24);

    expect(() => resolveProductBaseQuantity(sugar, 1, 'l')).toThrow(/Unit mismatch/);
  });

  it('parses product CSV preview and flags invalid rows and duplicate barcodes', () => {
    const csv = [
      'name,category,baseUnit,purchaseCostInr,sellingPriceInr,stockQty,reorderPoint,barcode,aliases',
      'Indrayani Rice,grains_pulses,kg,58,68,25,5,890123,तांदूळ|chawal',
      'Bad Item,other,quintal,-10,20,1,0,890123,',
      'Dup Barcode,other,pcs,10,12,5,1,890123,',
    ].join('\n');

    const rows = parseProductCsvPreview(csv);
    expect(rows).toHaveLength(3);
    expect(rows[0]?.valid).toBe(true);
    expect(rows[0]?.data?.purchaseCostMinor).toBe(5800);
    expect(rows[1]?.valid).toBe(false);
    expect(rows[2]?.valid).toBe(false);
  });

  it('enforces role boundaries for inventory and customer credit limits', () => {
    expect(canManageInventory('inventory_staff')).toBe(true);
    expect(canManageInventory('cashier')).toBe(false);
    expect(canSetCustomerCreditLimit('manager')).toBe(true);
    expect(canSetCustomerCreditLimit('cashier')).toBe(false);
  });
});
