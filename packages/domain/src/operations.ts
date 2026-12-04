import {
  areUnitsComparable,
  convertComparableQuantity,
  type BusinessRole,
  type CurrencyCode,
  type Paise,
  type SupportedLanguage,
  type UnitCode,
} from './index.js';

export const PRODUCT_CATEGORIES = [
  'grains_pulses',
  'dairy_bakery',
  'oils_ghee',
  'spices_masala',
  'beverages_snacks',
  'personal_home_care',
  'medicines',
  'other',
] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export interface UnitConversionRule {
  fromUnit: UnitCode;
  toBaseMultiplier: number;
}

export interface Product {
  id: string;
  businessId: string;
  name: string;
  normalizedName: string;
  aliases: string[];
  sku?: string;
  barcode?: string;
  category: ProductCategory;
  brand?: string;
  variant?: string;
  baseUnit: UnitCode;
  unitConversions: UnitConversionRule[];
  purchaseCostMinor: Paise;
  sellingPriceMinor: Paise;
  taxRateBps: number;
  currency: CurrencyCode;
  stockQty: number;
  reorderPoint: number;
  preferredSupplierId?: string;
  expiryDateIso?: string;
  trackExpiry: boolean;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export const MOVEMENT_TYPES = [
  'opening',
  'purchase',
  'sale',
  'return',
  'adjustment_in',
  'adjustment_out',
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const MOVEMENT_SOURCES = [
  'manual',
  'csv_import',
  'sale',
  'purchase_bill',
  'reversal',
] as const;
export type MovementSource = (typeof MOVEMENT_SOURCES)[number];

export interface InventoryMovement {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  movementType: MovementType;
  quantity: number;
  unit: UnitCode;
  baseUnit: UnitCode;
  baseQuantityDelta: number;
  sourceType: MovementSource;
  sourceId?: string;
  reason?: string;
  occurredAt: string;
  createdBy: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  normalizedName: string;
  phoneE164?: string;
  preferredLanguage: SupportedLanguage;
  communicationConsent: boolean;
  creditLimitMinor: Paise;
  balanceProjectionMinor: Paise;
  notes?: string;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export function normalizeSearchTerm(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function canManageInventory(role: BusinessRole): boolean {
  return (
    role === 'business_owner' ||
    role === 'business_admin' ||
    role === 'manager' ||
    role === 'inventory_staff'
  );
}

export function canSetCustomerCreditLimit(role: BusinessRole): boolean {
  return role === 'business_owner' || role === 'business_admin' || role === 'manager';
}

export function resolveProductBaseQuantity(
  product: Pick<Product, 'baseUnit' | 'unitConversions'>,
  quantity: number,
  unit: UnitCode,
): number {
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new RangeError(`Quantity must be positive; received ${String(quantity)}`);
  }
  if (unit === product.baseUnit) {
    return Number(quantity.toFixed(6));
  }
  if (areUnitsComparable(unit, product.baseUnit)) {
    return convertComparableQuantity({ value: quantity, unit }, product.baseUnit);
  }
  const explicit = product.unitConversions.find((c) => c.fromUnit === unit);
  if (explicit && Number.isFinite(explicit.toBaseMultiplier) && explicit.toBaseMultiplier > 0) {
    return Number((quantity * explicit.toBaseMultiplier).toFixed(6));
  }
  throw new Error(
    `Unit mismatch: ${unit} cannot be converted to product base unit ${product.baseUnit}`,
  );
}

export interface CsvProductPreviewRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  data?: {
    name: string;
    category: ProductCategory;
    baseUnit: UnitCode;
    purchaseCostMinor: Paise;
    sellingPriceMinor: Paise;
    stockQty: number;
    reorderPoint: number;
    barcode?: string;
    aliases: string[];
  };
}

const VALID_UNITS = new Set<string>(['kg', 'g', 'l', 'ml', 'pcs', 'pack', 'box', 'dozen']);
const VALID_CATEGORIES = new Set<string>(PRODUCT_CATEGORIES);

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i] ?? '';
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parses CSV with header:
 * name,category,baseUnit,purchaseCostInr,sellingPriceInr,stockQty,reorderPoint,barcode,aliases
 */
export function parseProductCsvPreview(csvText: string): CsvProductPreviewRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    return [];
  }

  const rows: CsvProductPreviewRow[] = [];
  const seenBarcodes = new Set<string>();

  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i] ?? '');
    const [
      rawName = '',
      rawCat = 'other',
      rawUnit = '',
      rawPurchaseInr = '0',
      rawSellingInr = '0',
      rawStock = '0',
      rawReorder = '0',
      rawBarcode = '',
      rawAliases = '',
    ] = cols;

    const errors: string[] = [];
    if (rawName.length < 2) errors.push('Name must be at least 2 characters');
    const category = (VALID_CATEGORIES.has(rawCat) ? rawCat : 'other') as ProductCategory;
    if (!VALID_UNITS.has(rawUnit)) errors.push(`Unsupported unit "${rawUnit}"`);

    const purchaseInr = Number(rawPurchaseInr);
    const sellingInr = Number(rawSellingInr);
    const stockQty = Number(rawStock);
    const reorderPoint = Number(rawReorder);

    if (!Number.isFinite(purchaseInr) || purchaseInr < 0) errors.push('Invalid purchase cost');
    if (!Number.isFinite(sellingInr) || sellingInr < 0) errors.push('Invalid selling price');
    if (!Number.isFinite(stockQty) || stockQty < 0) errors.push('Invalid stock quantity');
    if (!Number.isFinite(reorderPoint) || reorderPoint < 0) errors.push('Invalid reorder point');

    const barcode = rawBarcode.trim() || undefined;
    if (barcode) {
      if (seenBarcodes.has(barcode)) {
        errors.push(`Duplicate barcode ${barcode} in CSV`);
      }
      seenBarcodes.add(barcode);
    }

    if (errors.length > 0) {
      rows.push({ rowNumber: i + 1, valid: false, errors });
    } else {
      rows.push({
        rowNumber: i + 1,
        valid: true,
        errors: [],
        data: {
          name: rawName,
          category,
          baseUnit: rawUnit as UnitCode,
          purchaseCostMinor: Math.round((purchaseInr + Number.EPSILON) * 100),
          sellingPriceMinor: Math.round((sellingInr + Number.EPSILON) * 100),
          stockQty,
          reorderPoint,
          barcode,
          aliases: rawAliases
            ? rawAliases
                .split('|')
                .map((a) => a.trim())
                .filter(Boolean)
            : [],
        },
      });
    }
  }
  return rows;
}
