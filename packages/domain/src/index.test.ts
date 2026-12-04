import { describe, expect, it } from 'vitest';
import {
  addPaise,
  areUnitsComparable,
  assertSafePaise,
  convertComparableQuantity,
  formatInr,
  rupeesToPaise,
  subtractPaise,
} from './index';

describe('domain money helpers', () => {
  it('converts rupees to exact integer paise', () => {
    expect(rupeesToPaise(19.99)).toBe(1999);
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
  });

  it('rejects non-integer paise', () => {
    expect(() => assertSafePaise(12.5)).toThrow(RangeError);
    expect(() => assertSafePaise(Number.NaN)).toThrow(RangeError);
  });

  it('adds, subtracts, and formats INR in Indian grouping', () => {
    expect(addPaise(15050, 4950)).toBe(20000);
    expect(subtractPaise(10000, 12550)).toBe(-2550);
    expect(formatInr(12500000)).toBe('₹1,25,000');
    expect(formatInr(19950)).toBe('₹199.50');
    expect(formatInr(-2505)).toBe('-₹25.05');
  });
});

describe('domain unit helpers', () => {
  it('converts comparable mass, volume, and count units', () => {
    expect(areUnitsComparable('kg', 'g')).toBe(true);
    expect(convertComparableQuantity({ value: 2.5, unit: 'kg' }, 'g')).toBe(2500);
    expect(convertComparableQuantity({ value: 500, unit: 'ml' }, 'l')).toBe(0.5);
    expect(convertComparableQuantity({ value: 2, unit: 'dozen' }, 'pcs')).toBe(24);
  });

  it('blocks non-comparable pack/mass/volume conversions', () => {
    expect(areUnitsComparable('pack', 'kg')).toBe(false);
    expect(areUnitsComparable('pack', 'pcs')).toBe(false);
    expect(() => convertComparableQuantity({ value: 1, unit: 'pack' }, 'pcs')).toThrow(
      /Incompatible units/,
    );
  });
});
