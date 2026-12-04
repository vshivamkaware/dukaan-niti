export const SUPPORTED_LANGUAGES = ['mr', 'hi', 'hinglish', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const PLATFORM_ROLES = ['platform_owner', 'platform_admin', 'support_agent'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const BUSINESS_ROLES = [
  'business_owner',
  'business_admin',
  'manager',
  'cashier',
  'inventory_staff',
] as const;
export type BusinessRole = (typeof BUSINESS_ROLES)[number];

export const ALL_ROLES = [...PLATFORM_ROLES, ...BUSINESS_ROLES] as const;
export type UserRole = (typeof ALL_ROLES)[number];

export const CURRENCY_CODE = 'INR' as const;
export type CurrencyCode = typeof CURRENCY_CODE;

/**
 * Integer paise (1 INR = 100 paise). Never store floating-point rupees in ledger or product records.
 */
export type Paise = number;

export function assertSafePaise(value: number, label = 'amountMinor'): Paise {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer in paise; received ${String(value)}`);
  }
  return value;
}

export function rupeesToPaise(rupees: number): Paise {
  if (!Number.isFinite(rupees)) {
    throw new RangeError(`rupees must be finite; received ${String(rupees)}`);
  }
  const paise = Math.round((rupees + Number.EPSILON) * 100);
  return assertSafePaise(paise, 'rupeesToPaise');
}

export function addPaise(a: Paise, b: Paise): Paise {
  return assertSafePaise(assertSafePaise(a, 'a') + assertSafePaise(b, 'b'), 'sum');
}

export function subtractPaise(a: Paise, b: Paise): Paise {
  return assertSafePaise(assertSafePaise(a, 'a') - assertSafePaise(b, 'b'), 'difference');
}

export function formatInr(amountMinor: Paise): string {
  const safe = assertSafePaise(amountMinor, 'amountMinor');
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const wholeRupees = Math.floor(abs / 100);
  const paise = abs % 100;
  const formattedWhole = wholeRupees.toLocaleString('en-IN');
  return paise === 0
    ? `${sign}₹${formattedWhole}`
    : `${sign}₹${formattedWhole}.${String(paise).padStart(2, '0')}`;
}

export const UNIT_CODES = ['kg', 'g', 'l', 'ml', 'pcs', 'pack', 'box', 'dozen'] as const;
export type UnitCode = (typeof UNIT_CODES)[number];

export interface QuantityWithUnit {
  value: number;
  unit: UnitCode;
}

const UNIT_DIMENSION: Record<UnitCode, 'mass' | 'volume' | 'count_pcs' | 'pack' | 'box'> = {
  kg: 'mass',
  g: 'mass',
  l: 'volume',
  ml: 'volume',
  pcs: 'count_pcs',
  dozen: 'count_pcs',
  pack: 'pack',
  box: 'box',
};

const TO_CANONICAL_FACTOR: Record<UnitCode, number> = {
  g: 1,
  kg: 1000,
  ml: 1,
  l: 1000,
  pcs: 1,
  dozen: 12,
  pack: 1,
  box: 1,
};

export function areUnitsComparable(a: UnitCode, b: UnitCode): boolean {
  return UNIT_DIMENSION[a] === UNIT_DIMENSION[b];
}

export function convertComparableQuantity(qty: QuantityWithUnit, targetUnit: UnitCode): number {
  if (!Number.isFinite(qty.value) || qty.value < 0) {
    throw new RangeError(`Quantity must be finite and non-negative; received ${String(qty.value)}`);
  }
  if (!areUnitsComparable(qty.unit, targetUnit)) {
    throw new Error(`Incompatible units: cannot compare or convert ${qty.unit} to ${targetUnit}`);
  }
  if (qty.unit === targetUnit) {
    return qty.value;
  }
  const canonical = qty.value * TO_CANONICAL_FACTOR[qty.unit];
  return Number((canonical / TO_CANONICAL_FACTOR[targetUnit]).toFixed(6));
}

export * from './identity.js';
export * from './operations.js';
export * from './pos.js';
export * from './procurement.js';
export * from './copilot.js';
export * from './finance.js';
export * from './marketing.js';
export * from './platform.js';
