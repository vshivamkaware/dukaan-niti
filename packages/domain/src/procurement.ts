import {
  assertSafePaise,
  formatInr,
  type CurrencyCode,
  type Paise,
  type SupportedLanguage,
  type UnitCode,
} from './index.js';
import { resolveProductBaseQuantity, type Product } from './operations.js';

export interface Supplier {
  id: string;
  businessId: string;
  name: string;
  normalizedName: string;
  phoneE164?: string;
  gstin?: string;
  address?: string;
  payableMinor: Paise;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface MarginAlertThresholds {
  maxCostIncreaseBps: number; // default 200 (2.00%)
  minGrossMarginBps: number; // default 500 (5.00%)
}

export const DEFAULT_MARGIN_THRESHOLDS: MarginAlertThresholds = {
  maxCostIncreaseBps: 200,
  minGrossMarginBps: 500,
};

export interface MarginEvaluationResult {
  comparable: boolean;
  incomparableReason?: string;
  previousCostMinor?: Paise;
  newCostPerBaseUnitMinor?: Paise;
  costChangeBps?: number;
  sellingPriceMinor?: Paise;
  grossProfitPerUnitMinor?: Paise;
  grossMarginBps?: number;
  alerts: Array<'cost_rise' | 'low_margin' | 'unit_mismatch' | 'tax_basis_mismatch'>;
}

export interface ExtractedBillLineDraft {
  rawItemName: string;
  matchedProductId?: string;
  quantity: number;
  unit: UnitCode;
  packMultiplier?: number;
  taxIncluded?: boolean;
  unitCostMinor: Paise;
  lineTotalMinor: Paise;
  confidence: number;
  uncertainFields: string[];
}

export interface ExtractedBillResult {
  supplierName: string;
  billNumber?: string;
  billDateIso?: string;
  overallConfidence: number;
  uncertain: boolean;
  uncertaintyReasons: string[];
  items: ExtractedBillLineDraft[];
  subtotalMinor: Paise;
  taxMinor: Paise;
  grandTotalMinor: Paise;
}

export interface SupplierBillLineItem extends ExtractedBillLineDraft {
  marginEvaluation?: MarginEvaluationResult;
}

export interface SupplierBill {
  id: string;
  businessId: string;
  supplierId?: string;
  supplierName: string;
  billNumber?: string;
  billDateIso?: string;
  sourceImagePath?: string;
  extractionStatus: 'extracted' | 'uncertain' | 'manual';
  overallConfidence: number;
  uncertaintyReasons: string[];
  duplicateOfBillId?: string;
  items: SupplierBillLineItem[];
  subtotalMinor: Paise;
  taxMinor: Paise;
  grandTotalMinor: Paise;
  paidMinor: Paise;
  currency: CurrencyCode;
  reviewStatus: 'pending_review' | 'confirmed' | 'rejected';
  confirmedBy?: string;
  confirmedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export function evaluateMarginGuardLine(input: {
  product?: Pick<
    Product,
    'baseUnit' | 'unitConversions' | 'purchaseCostMinor' | 'sellingPriceMinor' | 'taxRateBps'
  >;
  extractedQuantity: number;
  extractedUnit: UnitCode;
  extractedUnitCostMinor: Paise;
  extractedPackMultiplier?: number;
  extractedTaxIncluded?: boolean;
  thresholds?: MarginAlertThresholds;
}): MarginEvaluationResult {
  const thresholds = input.thresholds ?? DEFAULT_MARGIN_THRESHOLDS;
  if (!input.product) {
    return {
      comparable: false,
      incomparableReason: 'No matched product in catalogue',
      alerts: [],
    };
  }

  if (input.extractedPackMultiplier && input.extractedPackMultiplier !== 1) {
    return {
      comparable: false,
      incomparableReason: `Pack size mismatch (${input.extractedPackMultiplier}x); verify pack conversion`,
      alerts: ['unit_mismatch'],
    };
  }

  if (input.extractedTaxIncluded === false && input.product.taxRateBps > 0) {
    return {
      comparable: false,
      incomparableReason: 'Tax basis mismatch (bill excludes GST while product rate has GST)',
      alerts: ['tax_basis_mismatch'],
    };
  }

  let baseQtyForOneUnit: number;
  try {
    baseQtyForOneUnit = resolveProductBaseQuantity(input.product, 1, input.extractedUnit);
  } catch (err) {
    return {
      comparable: false,
      incomparableReason: err instanceof Error ? err.message : 'Incompatible unit',
      alerts: ['unit_mismatch'],
    };
  }

  const prevCost = assertSafePaise(input.product.purchaseCostMinor, 'purchaseCostMinor');
  const sellPrice = assertSafePaise(input.product.sellingPriceMinor, 'sellingPriceMinor');
  const unitCost = assertSafePaise(input.extractedUnitCostMinor, 'extractedUnitCostMinor');

  const newCostPerBaseUnitMinor = assertSafePaise(
    Math.round(unitCost / baseQtyForOneUnit),
    'newCostPerBaseUnitMinor',
  );

  const costChangeBps =
    prevCost > 0 ? Math.round(((newCostPerBaseUnitMinor - prevCost) / prevCost) * 10_000) : 0;

  const grossProfitPerUnitMinor = assertSafePaise(
    sellPrice - newCostPerBaseUnitMinor,
    'grossProfitPerUnitMinor',
  );
  const grossMarginBps =
    sellPrice > 0 ? Math.round((grossProfitPerUnitMinor / sellPrice) * 10_000) : 0;

  const alerts: MarginEvaluationResult['alerts'] = [];
  if (prevCost > 0 && costChangeBps > thresholds.maxCostIncreaseBps) {
    alerts.push('cost_rise');
  }
  if (grossMarginBps < thresholds.minGrossMarginBps) {
    alerts.push('low_margin');
  }

  return {
    comparable: true,
    previousCostMinor: prevCost,
    newCostPerBaseUnitMinor,
    costChangeBps,
    sellingPriceMinor: sellPrice,
    grossProfitPerUnitMinor,
    grossMarginBps,
    alerts,
  };
}

export function buildNegotiationDraft(input: {
  supplierName: string;
  flaggedItems: Array<{
    name: string;
    previousCostMinor: Paise;
    newCostMinor: Paise;
  }>;
  language: SupportedLanguage;
}): string {
  const details = input.flaggedItems
    .map((i) => `${i.name}: ${formatInr(i.previousCostMinor)} -> ${formatInr(i.newCostMinor)}`)
    .join('; ');

  switch (input.language) {
    case 'mr':
      return `नमस्कार ${input.supplierName}, आमच्या मागील बिलाच्या तुलनेत या वस्तूंचे दर वाढले आहेत (${details}). कृपया सुधारित दर तपासून कळवावे ही विनंती.`;
    case 'hi':
      return `नमस्ते ${input.supplierName}, पिछले बिल की तुलना में इन वस्तुओं के दाम बढ़ गए हैं (${details})। कृपया बेहतर रेट देने का कष्ट करें।`;
    case 'hinglish':
      return `Namaste ${input.supplierName}, pichhle bill ke comparison mein in items ka rate badha hai (${details}). Please best wholesale rate confirm karein.`;
    default:
      return `Hello ${input.supplierName}, we noticed a purchase rate increase compared to our previous bill (${details}). Please review and share your best wholesale rate.`;
  }
}
