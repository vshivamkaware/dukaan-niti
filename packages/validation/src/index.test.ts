import { describe, expect, it } from 'vitest';
import {
  IdempotencyKeySchema,
  LanguageSchema,
  NonNegativePaiseSchema,
  PhoneE164Schema,
  QuantityWithUnitSchema,
} from './index';

describe('validation primitives', () => {
  it('accepts valid INR paise and rejects floats or negatives', () => {
    expect(NonNegativePaiseSchema.parse(0)).toBe(0);
    expect(NonNegativePaiseSchema.parse(12500)).toBe(12500);
    expect(() => NonNegativePaiseSchema.parse(12.5)).toThrow();
    expect(() => NonNegativePaiseSchema.parse(-1)).toThrow();
  });

  it('validates explicit quantity + unit', () => {
    expect(QuantityWithUnitSchema.parse({ value: 2.5, unit: 'kg' })).toEqual({
      value: 2.5,
      unit: 'kg',
    });
    expect(() => QuantityWithUnitSchema.parse({ value: 0, unit: 'kg' })).toThrow();
    expect(() => QuantityWithUnitSchema.parse({ value: 1, unit: 'quintal' })).toThrow();
  });

  it('validates supported languages, E.164 phone numbers, and idempotency keys', () => {
    expect(LanguageSchema.parse('mr')).toBe('mr');
    expect(LanguageSchema.parse('hinglish')).toBe('hinglish');
    expect(() => LanguageSchema.parse('fr')).toThrow();

    expect(PhoneE164Schema.parse('+919876543210')).toBe('+919876543210');
    expect(() => PhoneE164Schema.parse('9876543210')).toThrow();

    expect(IdempotencyKeySchema.parse('sale_20261205_abc12345')).toBe('sale_20261205_abc12345');
    expect(() => IdempotencyKeySchema.parse('short')).toThrow();
  });
});
