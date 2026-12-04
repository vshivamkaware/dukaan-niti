import {
  assertSafePaise,
  formatInr,
  type BusinessRole,
  type CurrencyCode,
  type Paise,
  type SupportedLanguage,
  type UnitCode,
} from './index.js';

export const PAYMENT_METHODS = ['cash', 'upi', 'card', 'credit'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface SaleLineItem {
  productId: string;
  productName: string;
  quantity: number;
  unit: UnitCode;
  baseUnit: UnitCode;
  baseQuantity: number;
  unitPriceMinor: Paise;
  purchaseCostMinor: Paise;
  taxRateBps: number;
  lineSubtotalMinor: Paise;
  lineTaxMinor: Paise;
  lineTotalMinor: Paise;
}

export interface SaleTender {
  method: PaymentMethod;
  amountMinor: Paise;
}

export interface Sale {
  id: string;
  businessId: string;
  receiptNumber: string;
  customerId?: string;
  customerName?: string;
  items: SaleLineItem[];
  subtotalMinor: Paise;
  discountMinor: Paise;
  taxMinor: Paise;
  grandTotalMinor: Paise;
  paidMinor: Paise;
  creditMinor: Paise;
  estimatedCogsMinor: Paise;
  estimatedGrossProfitMinor: Paise;
  tenders: SaleTender[];
  currency: CurrencyCode;
  status: 'posted' | 'reversed';
  reversedBy?: string;
  reversalReason?: string;
  reversedAt?: string;
  idempotencyKey: string;
  createdBy: string;
  createdAt: string;
}

export const LEDGER_EVENT_TYPES = [
  'sale_debit',
  'payment_credit',
  'sale_reversal_credit',
  'payment_reversal_debit',
] as const;
export type LedgerEventType = (typeof LEDGER_EVENT_TYPES)[number];

export interface LedgerEvent {
  id: string;
  businessId: string;
  customerId: string;
  customerName: string;
  eventType: LedgerEventType;
  sourceType: 'sale' | 'payment' | 'reversal';
  sourceId: string;
  amountMinor: Paise;
  currency: CurrencyCode;
  direction: 'debit' | 'credit';
  occurredAt: string;
  recordedAt: string;
  createdBy: string;
  idempotencyKey: string;
  reversalOfEventId?: string;
  reason?: string;
}

export interface Invoice {
  id: string;
  businessId: string;
  saleId: string;
  receiptNumber: string;
  issuedAt: string;
  customerId?: string;
  customerName?: string;
  grandTotalMinor: Paise;
  paidMinor: Paise;
  creditMinor: Paise;
  currency: CurrencyCode;
  status: 'issued' | 'reversed';
}

export interface OfflineSaleDraft {
  draftId: string;
  businessId: string;
  idempotencyKey: string;
  customerId?: string;
  customerName?: string;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    unit: UnitCode;
    displayPriceMinor: Paise;
  }>;
  discountMinor: Paise;
  tenders: SaleTender[];
  createdAt: string;
  syncStatus: 'unsynced' | 'syncing' | 'failed';
  lastError?: string;
}

export function canReverseSale(role: BusinessRole): boolean {
  return role === 'business_owner' || role === 'business_admin' || role === 'manager';
}

export function computeSaleLineAmounts(input: {
  baseQuantity: number;
  unitPriceMinor: Paise;
  purchaseCostMinor: Paise;
  taxRateBps: number;
}): {
  lineSubtotalMinor: Paise;
  lineTaxMinor: Paise;
  lineTotalMinor: Paise;
  lineCogsMinor: Paise;
} {
  const unitPrice = assertSafePaise(input.unitPriceMinor, 'unitPriceMinor');
  const purchaseCost = assertSafePaise(input.purchaseCostMinor, 'purchaseCostMinor');
  const lineSubtotalMinor = assertSafePaise(
    Math.round(input.baseQuantity * unitPrice),
    'lineSubtotalMinor',
  );
  const lineTaxMinor = assertSafePaise(
    Math.round((lineSubtotalMinor * input.taxRateBps) / 10_000),
    'lineTaxMinor',
  );
  const lineTotalMinor = assertSafePaise(lineSubtotalMinor + lineTaxMinor, 'lineTotalMinor');
  const lineCogsMinor = assertSafePaise(
    Math.round(input.baseQuantity * purchaseCost),
    'lineCogsMinor',
  );
  return { lineSubtotalMinor, lineTaxMinor, lineTotalMinor, lineCogsMinor };
}

export function computeSaleFinancials(
  lines: Array<{
    lineSubtotalMinor: Paise;
    lineTaxMinor: Paise;
    lineCogsMinor: Paise;
  }>,
  discountMinor: Paise,
  tenders: SaleTender[],
): {
  subtotalMinor: Paise;
  discountMinor: Paise;
  taxMinor: Paise;
  grandTotalMinor: Paise;
  paidMinor: Paise;
  creditMinor: Paise;
  estimatedCogsMinor: Paise;
  estimatedGrossProfitMinor: Paise;
} {
  if (lines.length === 0) {
    throw new Error('Sale must contain at least one item');
  }
  const safeDiscount = assertSafePaise(discountMinor, 'discountMinor');
  if (safeDiscount < 0) {
    throw new RangeError('Discount cannot be negative');
  }

  let subtotalMinor = 0;
  let taxMinor = 0;
  let estimatedCogsMinor = 0;
  for (const line of lines) {
    subtotalMinor += assertSafePaise(line.lineSubtotalMinor, 'lineSubtotalMinor');
    taxMinor += assertSafePaise(line.lineTaxMinor, 'lineTaxMinor');
    estimatedCogsMinor += assertSafePaise(line.lineCogsMinor, 'lineCogsMinor');
  }

  if (safeDiscount > subtotalMinor) {
    throw new RangeError('Discount cannot exceed subtotal');
  }

  const grandTotalMinor = assertSafePaise(
    subtotalMinor - safeDiscount + taxMinor,
    'grandTotalMinor',
  );

  let tenderTotal = 0;
  let paidMinor = 0;
  let creditMinor = 0;
  for (const tender of tenders) {
    const amt = assertSafePaise(tender.amountMinor, 'tender.amountMinor');
    if (amt < 0) {
      throw new RangeError('Tender amount cannot be negative');
    }
    tenderTotal += amt;
    if (tender.method === 'credit') {
      creditMinor += amt;
    } else {
      paidMinor += amt;
    }
  }

  if (tenderTotal !== grandTotalMinor) {
    throw new Error(
      `Tender sum (${tenderTotal} paise) must equal grand total (${grandTotalMinor} paise)`,
    );
  }

  const netRevenueExTax = subtotalMinor - safeDiscount;
  const estimatedGrossProfitMinor = assertSafePaise(
    netRevenueExTax - estimatedCogsMinor,
    'estimatedGrossProfitMinor',
  );

  return {
    subtotalMinor,
    discountMinor: safeDiscount,
    taxMinor,
    grandTotalMinor,
    paidMinor,
    creditMinor,
    estimatedCogsMinor,
    estimatedGrossProfitMinor,
  };
}

export function computeCustomerBalanceFromEvents(
  events: Array<Pick<LedgerEvent, 'direction' | 'amountMinor'>>,
): Paise {
  let balance = 0;
  for (const ev of events) {
    const amt = assertSafePaise(ev.amountMinor, 'amountMinor');
    balance += ev.direction === 'debit' ? amt : -amt;
  }
  return assertSafePaise(balance, 'balance');
}

export function buildPaymentReminderDraft(input: {
  shopName: string;
  customerName: string;
  balanceMinor: Paise;
  language: SupportedLanguage;
}): string {
  const formatted = formatInr(input.balanceMinor);
  switch (input.language) {
    case 'mr':
      return `नमस्कार ${input.customerName}, ${input.shopName} कडून आठवण: तुमची ${formatted} उधारी बाकी आहे. सोयीप्रमाणे पेमेंट करावे ही विनंती. धन्यवाद!`;
    case 'hi':
      return `नमस्ते ${input.customerName}, ${input.shopName} की ओर से विनम्र सूचना: आपका ${formatted} बकाया है। कृपया सुविधा अनुसार भुगतान करें। धन्यवाद!`;
    case 'hinglish':
      return `Namaste ${input.customerName}, ${input.shopName} se reminder: aapka ${formatted} udhar balance pending hai. Please apni suvidha se payment kar dein. Dhanyavaad!`;
    default:
      return `Hello ${input.customerName}, gentle reminder from ${input.shopName}: your outstanding khata balance is ${formatted}. Thank you!`;
  }
}
