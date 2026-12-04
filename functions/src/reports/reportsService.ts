import type { Firestore } from 'firebase-admin/firestore';
import {
  buildFinancialReportCsv,
  computeFinancialReportSummary,
  type BusinessRole,
  type Expense,
  type FinancialReportSummary,
  type LedgerEvent,
  type Product,
  type Sale,
  type SupplierPayment,
} from '@dukaan-niti/domain';
import { GetFinancialReportInputSchema } from '@dukaan-niti/validation';
import { requireBusinessMember, type AuthActor } from '../lib/auth.js';
import { DomainHttpError } from '../lib/errors.js';

const REPORT_ROLES: readonly BusinessRole[] = ['business_owner', 'business_admin', 'manager'];

export async function getFinancialReport(
  db: Firestore,
  actor: AuthActor,
  rawInput: unknown,
): Promise<{
  summary: FinancialReportSummary;
  csvContent: string;
  expenses: Expense[];
}> {
  const parsed = GetFinancialReportInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainHttpError('invalid-argument', parsed.error.message);
  }
  const input = parsed.data;
  const member = await requireBusinessMember(db, input.businessId, actor.uid);
  if (!REPORT_ROLES.includes(member.role)) {
    throw new DomainHttpError(
      'permission-denied',
      'Only owners, admins, or managers can view full financial reports',
    );
  }

  const [salesSnap, expensesSnap, ledgerSnap, supPaySnap, prodSnap] = await Promise.all([
    db.collection(`businesses/${input.businessId}/sales`).limit(500).get(),
    db.collection(`businesses/${input.businessId}/expenses`).limit(500).get(),
    db.collection(`businesses/${input.businessId}/ledgerEvents`).limit(500).get(),
    db.collection(`businesses/${input.businessId}/supplierPayments`).limit(500).get(),
    db
      .collection(`businesses/${input.businessId}/products`)
      .where('status', '==', 'active')
      .limit(500)
      .get(),
  ]);

  const sales = salesSnap.docs.map((d) => d.data() as Sale);
  const expenses = expensesSnap.docs.map((d) => d.data() as Expense);
  const ledgerEvents = ledgerSnap.docs.map((d) => d.data() as LedgerEvent);
  const supplierPayments = supPaySnap.docs.map((d) => d.data() as SupplierPayment);
  const products = prodSnap.docs.map((d) => d.data() as Product);

  const summary = computeFinancialReportSummary({
    startDateIso: input.startDateIso,
    endDateIso: input.endDateIso,
    sales,
    expenses,
    ledgerEvents,
    supplierPayments,
    products,
  });

  const csvContent = buildFinancialReportCsv(summary, expenses);
  return {
    summary,
    csvContent,
    expenses: expenses.sort((a, b) => b.incurredAt.localeCompare(a.incurredAt)).slice(0, 100),
  };
}
