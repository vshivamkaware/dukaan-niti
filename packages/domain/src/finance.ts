import {
  addPaise,
  assertSafePaise,
  subtractPaise,
  type CurrencyCode,
  type Paise,
  type UnitCode,
} from './index.js';
import type { Product } from './operations.js';
import type { LedgerEvent, Sale } from './pos.js';

export const EXPENSE_CATEGORIES = [
  'rent',
  'electricity',
  'salary',
  'transport',
  'packaging',
  'maintenance',
  'other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense {
  id: string;
  businessId: string;
  category: ExpenseCategory;
  description: string;
  paidTo?: string;
  amountMinor: Paise;
  method: 'cash' | 'upi' | 'card' | 'bank';
  currency: CurrencyCode;
  incurredAt: string;
  status: 'active' | 'voided';
  voidedBy?: string;
  voidReason?: string;
  voidedAt?: string;
  idempotencyKey: string;
  createdBy: string;
  createdAt: string;
}

export const PO_STATUSES = ['draft', 'approved', 'received', 'cancelled'] as const;
export type PurchaseOrderStatus = (typeof PO_STATUSES)[number];

export interface PurchaseOrderLine {
  productId: string;
  productName: string;
  quantity: number;
  unit: UnitCode;
  unitCostMinor: Paise;
  lineTotalMinor: Paise;
}

export interface PurchaseOrder {
  id: string;
  businessId: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  status: PurchaseOrderStatus;
  items: PurchaseOrderLine[];
  totalMinor: Paise;
  currency: CurrencyCode;
  notes?: string;
  createdBy: string;
  approvedBy?: string;
  receivedBy?: string;
  receivedAt?: string;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierPayment {
  id: string;
  businessId: string;
  supplierId: string;
  supplierName: string;
  amountMinor: Paise;
  method: 'cash' | 'upi' | 'bank';
  reference?: string;
  notes?: string;
  currency: CurrencyCode;
  recordedAt: string;
  createdBy: string;
  idempotencyKey: string;
}

export interface FinancialReportSummary {
  startDateIso: string;
  endDateIso: string;
  postedSalesCount: number;
  reversedSalesCount: number;
  grossSalesMinor: Paise;
  estimatedCogsMinor: Paise;
  estimatedGrossProfitMinor: Paise;
  totalExpensesMinor: Paise;
  estimatedOperatingProfitMinor: Paise;
  cashSalesCollectedMinor: Paise;
  customerDebtCollectedMinor: Paise;
  cashFlowInMinor: Paise;
  supplierPaymentsOutMinor: Paise;
  cashFlowOutMinor: Paise;
  netCashFlowMinor: Paise;
  inventoryValuationCostMinor: Paise;
  inventoryValuationRetailMinor: Paise;
  disclaimer: string;
}

function inIsoRange(iso: string, startIso: string, endIso: string): boolean {
  const day = iso.slice(0, 10);
  return day >= startIso.slice(0, 10) && day <= endIso.slice(0, 10);
}

/**
 * Deterministic P&L vs Cash Flow calculator in integer paise.
 * Never collapses accrual gross profit with cash flow in/out.
 */
export function computeFinancialReportSummary(input: {
  startDateIso: string;
  endDateIso: string;
  sales: Sale[];
  expenses: Expense[];
  ledgerEvents: LedgerEvent[];
  supplierPayments: SupplierPayment[];
  products: Product[];
}): FinancialReportSummary {
  let postedSalesCount = 0;
  let reversedSalesCount = 0;
  let grossSalesMinor = 0;
  let estimatedCogsMinor = 0;
  let cashSalesCollectedMinor = 0;

  for (const s of input.sales) {
    if (!inIsoRange(s.createdAt, input.startDateIso, input.endDateIso)) continue;
    if (s.status === 'reversed') {
      reversedSalesCount += 1;
      continue;
    }
    postedSalesCount += 1;
    grossSalesMinor = addPaise(
      grossSalesMinor,
      assertSafePaise(s.grandTotalMinor, 'grandTotalMinor'),
    );
    estimatedCogsMinor = addPaise(
      estimatedCogsMinor,
      assertSafePaise(s.estimatedCogsMinor, 'estimatedCogsMinor'),
    );
    cashSalesCollectedMinor = addPaise(
      cashSalesCollectedMinor,
      assertSafePaise(s.paidMinor, 'paidMinor'),
    );
  }

  let totalExpensesMinor = 0;
  for (const exp of input.expenses) {
    if (exp.status !== 'active') continue;
    if (!inIsoRange(exp.incurredAt, input.startDateIso, input.endDateIso)) continue;
    totalExpensesMinor = addPaise(
      totalExpensesMinor,
      assertSafePaise(exp.amountMinor, 'amountMinor'),
    );
  }

  let customerDebtCollectedMinor = 0;
  for (const ev of input.ledgerEvents) {
    if (ev.eventType !== 'payment_credit') continue;
    if (!inIsoRange(ev.occurredAt, input.startDateIso, input.endDateIso)) continue;
    customerDebtCollectedMinor = addPaise(
      customerDebtCollectedMinor,
      assertSafePaise(ev.amountMinor, 'event.amountMinor'),
    );
  }

  let supplierPaymentsOutMinor = 0;
  for (const sp of input.supplierPayments) {
    if (!inIsoRange(sp.recordedAt, input.startDateIso, input.endDateIso)) continue;
    supplierPaymentsOutMinor = addPaise(
      supplierPaymentsOutMinor,
      assertSafePaise(sp.amountMinor, 'supplierPayment.amountMinor'),
    );
  }

  let inventoryValuationCostMinor = 0;
  let inventoryValuationRetailMinor = 0;
  for (const p of input.products) {
    if (p.status !== 'active' || p.stockQty <= 0) continue;
    inventoryValuationCostMinor = addPaise(
      inventoryValuationCostMinor,
      Math.round(p.stockQty * p.purchaseCostMinor),
    );
    inventoryValuationRetailMinor = addPaise(
      inventoryValuationRetailMinor,
      Math.round(p.stockQty * p.sellingPriceMinor),
    );
  }

  const estimatedGrossProfitMinor = subtractPaise(grossSalesMinor, estimatedCogsMinor);
  const estimatedOperatingProfitMinor = subtractPaise(
    estimatedGrossProfitMinor,
    totalExpensesMinor,
  );
  const cashFlowInMinor = addPaise(cashSalesCollectedMinor, customerDebtCollectedMinor);
  const cashFlowOutMinor = addPaise(totalExpensesMinor, supplierPaymentsOutMinor);
  const netCashFlowMinor = subtractPaise(cashFlowInMinor, cashFlowOutMinor);

  return {
    startDateIso: input.startDateIso.slice(0, 10),
    endDateIso: input.endDateIso.slice(0, 10),
    postedSalesCount,
    reversedSalesCount,
    grossSalesMinor,
    estimatedCogsMinor,
    estimatedGrossProfitMinor,
    totalExpensesMinor,
    estimatedOperatingProfitMinor,
    cashSalesCollectedMinor,
    customerDebtCollectedMinor,
    cashFlowInMinor,
    supplierPaymentsOutMinor,
    cashFlowOutMinor,
    netCashFlowMinor,
    inventoryValuationCostMinor,
    inventoryValuationRetailMinor,
    disclaimer:
      'Estimated profit uses recorded purchase costs and excludes external unlogged adjustments. Consult a CA for statutory GST/income tax filings.',
  };
}

function escapeCsvCell(raw: string): string {
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

export function buildFinancialReportCsv(
  summary: FinancialReportSummary,
  expenses: Expense[],
): string {
  const rows: string[][] = [
    ['Section', 'Metric / Description', 'Date', 'Amount (INR)'],
    ['P&L', 'Gross Sales (Posted)', summary.endDateIso, (summary.grossSalesMinor / 100).toFixed(2)],
    ['P&L', 'Estimated COGS', summary.endDateIso, (summary.estimatedCogsMinor / 100).toFixed(2)],
    [
      'P&L',
      'Estimated Gross Profit',
      summary.endDateIso,
      (summary.estimatedGrossProfitMinor / 100).toFixed(2),
    ],
    [
      'P&L',
      'Operating Expenses',
      summary.endDateIso,
      (summary.totalExpensesMinor / 100).toFixed(2),
    ],
    [
      'P&L',
      'Estimated Operating Profit',
      summary.endDateIso,
      (summary.estimatedOperatingProfitMinor / 100).toFixed(2),
    ],
    [
      'CashFlow',
      'Cash Inflow (POS + Khata)',
      summary.endDateIso,
      (summary.cashFlowInMinor / 100).toFixed(2),
    ],
    [
      'CashFlow',
      'Cash Outflow (Expenses + Suppliers)',
      summary.endDateIso,
      (summary.cashFlowOutMinor / 100).toFixed(2),
    ],
    ['CashFlow', 'Net Cash Flow', summary.endDateIso, (summary.netCashFlowMinor / 100).toFixed(2)],
    [
      'Valuation',
      'Inventory Value (Cost)',
      summary.endDateIso,
      (summary.inventoryValuationCostMinor / 100).toFixed(2),
    ],
    [
      'Valuation',
      'Inventory Value (Retail)',
      summary.endDateIso,
      (summary.inventoryValuationRetailMinor / 100).toFixed(2),
    ],
    ...expenses
      .filter((e) => e.status === 'active')
      .map((e) => [
        `Expense (${e.category})`,
        e.description,
        e.incurredAt.slice(0, 10),
        (e.amountMinor / 100).toFixed(2),
      ]),
  ];
  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}
