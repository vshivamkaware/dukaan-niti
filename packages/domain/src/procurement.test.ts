import { describe, expect, it } from 'vitest';
import { buildNegotiationDraft, evaluateMarginGuardLine } from './procurement';

describe('Margin Guard deterministic math', () => {
  it('flags cost_rise (>2%) and low_margin (<5%) using integer paise and comparable units', () => {
    const res = evaluateMarginGuardLine({
      product: {
        baseUnit: 'kg',
        unitConversions: [],
        purchaseCostMinor: 5800,
        sellingPriceMinor: 6800,
        taxRateBps: 0,
      },
      extractedQuantity: 10,
      extractedUnit: 'kg',
      extractedUnitCostMinor: 6600, // +13.79% cost rise, gross margin (6800-6600)/6800 = 2.94% (<5%)
    });

    expect(res.comparable).toBe(true);
    expect(res.newCostPerBaseUnitMinor).toBe(6600);
    expect(res.costChangeBps).toBe(1379);
    expect(res.grossMarginBps).toBe(294);
    expect(res.alerts).toContain('cost_rise');
    expect(res.alerts).toContain('low_margin');
  });

  it('blocks price comparison when unit or pack size is incompatible', () => {
    const unitMismatch = evaluateMarginGuardLine({
      product: {
        baseUnit: 'kg',
        unitConversions: [],
        purchaseCostMinor: 5800,
        sellingPriceMinor: 6800,
        taxRateBps: 0,
      },
      extractedQuantity: 5,
      extractedUnit: 'pack',
      extractedUnitCostMinor: 6000,
    });
    expect(unitMismatch.comparable).toBe(false);
    expect(unitMismatch.alerts).toContain('unit_mismatch');

    const packMismatch = evaluateMarginGuardLine({
      product: {
        baseUnit: 'pcs',
        unitConversions: [],
        purchaseCostMinor: 1000,
        sellingPriceMinor: 1200,
        taxRateBps: 0,
      },
      extractedQuantity: 1,
      extractedUnit: 'pcs',
      extractedUnitCostMinor: 11000,
      extractedPackMultiplier: 10,
    });
    expect(packMismatch.comparable).toBe(false);
    expect(packMismatch.alerts).toContain('unit_mismatch');
  });

  it('generates localized negotiation draft without auto-sending', () => {
    const draft = buildNegotiationDraft({
      supplierName: 'Pune Agro Distributors',
      flaggedItems: [{ name: 'Rice', previousCostMinor: 5800, newCostMinor: 6600 }],
      language: 'mr',
    });
    expect(draft).toContain('₹58');
    expect(draft).toContain('₹66');
  });
});
