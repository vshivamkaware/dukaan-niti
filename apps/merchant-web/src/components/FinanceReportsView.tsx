'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatUserFriendlyError } from '@dukaan-niti/api-client';
import {
  EXPENSE_CATEGORIES,
  formatInr,
  rupeesToPaise,
  type BusinessMember,
  type Expense,
  type ExpenseCategory,
  type FinancialReportSummary,
  type Product,
  type PurchaseOrder,
  type Supplier,
  type SupportedLanguage,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

export function FinanceReportsView({
  language,
  businessId,
  membership,
  onUpdated,
}: {
  language: SupportedLanguage;
  businessId: string;
  membership: BusinessMember;
  onUpdated: () => Promise<void>;
}) {
  const dict = getDictionary(language);
  const canViewFinance =
    membership.role === 'business_owner' ||
    membership.role === 'business_admin' ||
    membership.role === 'manager';

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;

  const [startDateIso, setStartDateIso] = useState(monthStart);
  const [endDateIso, setEndDateIso] = useState(today);
  const [summary, setSummary] = useState<FinancialReportSummary | null>(null);
  const [csvContent, setCsvContent] = useState('');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);

  // Expense form
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('electricity');
  const [expDesc, setExpDesc] = useState('');
  const [expAmountInr, setExpAmountInr] = useState('');
  const [expMethod, setExpMethod] = useState<'cash' | 'upi' | 'card' | 'bank'>('upi');

  // PO form
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poProductId, setPoProductId] = useState('');
  const [poQty, setPoQty] = useState('10');
  const [poCostInr, setPoCostInr] = useState('60');

  // Supplier payment
  const [paySupplierId, setPaySupplierId] = useState('');
  const [payAmountInr, setPayAmountInr] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi' | 'bank'>('upi');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      const [supList, prodRes, poList] = await Promise.all([
        api.listSuppliers({ businessId, limit: 50 }),
        api.listProducts({ businessId, lowStockOnly: false, limit: 100 }),
        api.listPurchaseOrders({ businessId, limit: 30 }),
      ]);
      setSuppliers(supList);
      setProducts(prodRes.items);
      setPurchaseOrders(poList);
      if (!poSupplierId && supList[0]) setPoSupplierId(supList[0].id);
      if (!paySupplierId && supList[0]) setPaySupplierId(supList[0].id);
      if (!poProductId && prodRes.items[0]) setPoProductId(prodRes.items[0].id);

      if (canViewFinance) {
        const rep = await api.getFinancialReport({ businessId, startDateIso, endDateIso });
        setSummary(rep.summary);
        setCsvContent(rep.csvContent);
        setExpenses(rep.expenses);
      }
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [
    businessId,
    canViewFinance,
    endDateIso,
    paySupplierId,
    poProductId,
    poSupplierId,
    startDateIso,
  ]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) await loadData();
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  async function handleAddExpense() {
    const amountNum = Number(expAmountInr);
    if (!expDesc.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
      setError('Enter valid expense description and amount.');
      return;
    }
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const { api } = getWebFirebase();
      await api.createExpense({
        businessId,
        category: expCategory,
        description: expDesc.trim(),
        amountMinor: rupeesToPaise(amountNum),
        method: expMethod,
        incurredAt: endDateIso,
        idempotencyKey: `web_exp_${Date.now()}`,
      });
      setExpDesc('');
      setExpAmountInr('');
      setFeedback('Expense recorded.');
      await loadData();
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVoidExpense(expenseId: string) {
    setBusy(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      await api.voidExpense({
        businessId,
        expenseId,
        reason: 'Voided from web reports screen',
      });
      setFeedback('Expense voided.');
      await loadData();
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to void expense.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePo() {
    const prod = products.find((p) => p.id === poProductId);
    const qty = Number(poQty);
    const cost = Number(poCostInr);
    if (!poSupplierId || !prod || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(cost)) {
      setError('Select valid supplier, product, quantity, and cost.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      await api.createPurchaseOrder({
        businessId,
        supplierId: poSupplierId,
        items: [
          {
            productId: prod.id,
            quantity: qty,
            unit: prod.baseUnit,
            unitCostMinor: rupeesToPaise(cost),
          },
        ],
        idempotencyKey: `web_po_${Date.now()}`,
      });
      setFeedback('Purchase Order draft created.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create PO.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePoTransition(
    purchaseOrderId: string,
    nextStatus: 'approved' | 'received' | 'cancelled',
  ) {
    setBusy(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      await api.updatePurchaseOrderStatus({
        businessId,
        purchaseOrderId,
        nextStatus,
        idempotencyKey: `web_po_${nextStatus}_${purchaseOrderId}`,
      });
      setFeedback(`Purchase order marked ${nextStatus}.`);
      await loadData();
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update PO.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePaySupplier() {
    const amountNum = Number(payAmountInr);
    if (!paySupplierId || !Number.isFinite(amountNum) || amountNum <= 0) {
      setError('Enter valid supplier and payment amount.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      const res = await api.recordSupplierPayment({
        businessId,
        supplierId: paySupplierId,
        amountMinor: rupeesToPaise(amountNum),
        method: payMethod,
        idempotencyKey: `web_suppay_${Date.now()}`,
      });
      setPayAmountInr('');
      setFeedback(`Supplier paid; remaining payable ${formatInr(res.updatedPayableMinor)}.`);
      await loadData();
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Supplier payment failed.');
    } finally {
      setBusy(false);
    }
  }

  function handleDownloadCsv() {
    if (!csvContent) return;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dukaan-niti-report-${startDateIso}-to-${endDateIso}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <p
          className="rounded-xl p-3 text-sm"
          style={{ backgroundColor: colors.dangerSoft, color: colors.danger }}
        >
          {error}
        </p>
      )}
      {feedback && (
        <p
          className="rounded-xl p-3 text-sm"
          style={{ backgroundColor: colors.successSoft, color: colors.success }}
        >
          {feedback}
        </p>
      )}

      {canViewFinance && (
        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Financial Report & Cash Flow</h2>
              <p className="text-xs" style={{ color: colors.textSecondary }}>
                Accrual Profit (Revenue − COGS − Expenses) shown separately from Cash In/Out.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={startDateIso}
                onChange={(e) => setStartDateIso(e.target.value)}
                className="rounded-lg border px-2 py-1 text-xs"
                style={{ borderColor: colors.border }}
              />
              <span className="text-xs">to</span>
              <input
                type="date"
                value={endDateIso}
                onChange={(e) => setEndDateIso(e.target.value)}
                className="rounded-lg border px-2 py-1 text-xs"
                style={{ borderColor: colors.border }}
              />
              <button
                type="button"
                disabled={!csvContent}
                onClick={handleDownloadCsv}
                className="min-h-10 rounded-xl px-4 text-xs font-semibold"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                Export CSV
              </button>
            </div>
          </div>

          {loading && !summary ? (
            <p className="mt-4 text-sm">{dict.loadingLabel}</p>
          ) : summary ? (
            <>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Gross Sales (Posted)', summary.grossSalesMinor],
                  ['Estimated COGS', summary.estimatedCogsMinor],
                  ['Estimated Gross Profit', summary.estimatedGrossProfitMinor],
                  ['Operating Expenses', summary.totalExpensesMinor],
                  ['Est. Operating Profit', summary.estimatedOperatingProfitMinor],
                  ['Cash Flow In', summary.cashFlowInMinor],
                  ['Net Cash Flow', summary.netCashFlowMinor],
                  ['Stock Value (Cost)', summary.inventoryValuationCostMinor],
                ].map(([label, minor]) => (
                  <div
                    key={String(label)}
                    className="rounded-xl border p-3"
                    style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                  >
                    <p className="text-xs" style={{ color: colors.textSecondary }}>
                      {label}
                    </p>
                    <p className="mt-1 text-lg font-bold">{formatInr(Number(minor))}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs" style={{ color: colors.textSecondary }}>
                {summary.disclaimer}
              </p>
            </>
          ) : null}
        </section>
      )}

      {canViewFinance && (
        <div className="grid gap-6 md:grid-cols-2">
          <section
            className="min-w-0 rounded-2xl border p-5"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <h3 className="text-base font-bold">Record Expense</h3>
            <div className="mt-3 flex min-w-0 flex-col gap-2">
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                className="min-h-10 w-full min-w-0 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())}
                  </option>
                ))}
              </select>
              <input
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="Description (e.g., MSEB Electricity Bill)"
                className="min-h-10 w-full min-w-0 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
              <div className="flex min-w-0 gap-2">
                <input
                  value={expAmountInr}
                  onChange={(e) => setExpAmountInr(e.target.value)}
                  placeholder="Amount (₹)"
                  className="min-h-10 min-w-0 flex-1 rounded-xl border px-3 text-sm"
                  style={{ borderColor: colors.border }}
                />
                <select
                  value={expMethod}
                  onChange={(e) => setExpMethod(e.target.value as 'cash' | 'upi' | 'card' | 'bank')}
                  className="min-h-10 shrink-0 rounded-xl border px-3 text-sm"
                  style={{ borderColor: colors.border }}
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                </select>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAddExpense()}
                className="min-h-11 rounded-xl font-semibold"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                Save Expense
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              {expenses.slice(0, 8).map((exp) => (
                <div
                  key={exp.id}
                  className="flex items-center justify-between rounded-xl border p-3 text-sm"
                  style={{ borderColor: colors.border }}
                >
                  <div>
                    <p className="font-semibold">
                      {exp.description} {exp.status === 'voided' ? '(VOIDED)' : ''}
                    </p>
                    <p className="text-xs" style={{ color: colors.textSecondary }}>
                      {exp.category} · {exp.method.toUpperCase()} · {exp.incurredAt.slice(0, 10)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{formatInr(exp.amountMinor)}</span>
                    {exp.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => void handleVoidExpense(exp.id)}
                        className="text-xs font-semibold"
                        style={{ color: colors.danger }}
                      >
                        Void
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section
            className="min-w-0 rounded-2xl border p-5"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <h3 className="text-base font-bold">Supplier Payable Settlement</h3>
            <div className="mt-3 flex min-w-0 flex-col gap-2">
              <select
                value={paySupplierId}
                onChange={(e) => setPaySupplierId(e.target.value)}
                className="min-h-10 w-full min-w-0 truncate rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (Due: {formatInr(s.payableMinor)})
                  </option>
                ))}
              </select>
              <div className="flex min-w-0 gap-2">
                <input
                  value={payAmountInr}
                  onChange={(e) => setPayAmountInr(e.target.value)}
                  placeholder="Pay Amount (₹)"
                  className="min-h-10 min-w-0 flex-1 rounded-xl border px-3 text-sm"
                  style={{ borderColor: colors.border }}
                />
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as 'cash' | 'upi' | 'bank')}
                  className="min-h-10 shrink-0 rounded-xl border px-3 text-sm"
                  style={{ borderColor: colors.border }}
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                </select>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePaySupplier()}
                className="min-h-11 rounded-xl font-semibold"
                style={{ backgroundColor: colors.success, color: '#FFFFFF' }}
              >
                Settle Supplier Payable
              </button>
            </div>
          </section>
        </div>
      )}

      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <h3 className="text-base font-bold">Purchase Orders</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-5">
          <select
            value={poSupplierId}
            onChange={(e) => setPoSupplierId(e.target.value)}
            className="min-h-10 rounded-xl border px-3 text-sm"
            style={{ borderColor: colors.border }}
          >
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={poProductId}
            onChange={(e) => setPoProductId(e.target.value)}
            className="min-h-10 rounded-xl border px-3 text-sm"
            style={{ borderColor: colors.border }}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.baseUnit})
              </option>
            ))}
          </select>
          <input
            value={poQty}
            onChange={(e) => setPoQty(e.target.value)}
            placeholder="Qty"
            className="min-h-10 rounded-xl border px-3 text-sm"
            style={{ borderColor: colors.border }}
          />
          <input
            value={poCostInr}
            onChange={(e) => setPoCostInr(e.target.value)}
            placeholder="Cost/unit (₹)"
            className="min-h-10 rounded-xl border px-3 text-sm"
            style={{ borderColor: colors.border }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCreatePo()}
            className="min-h-10 rounded-xl px-4 text-sm font-semibold"
            style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
          >
            Create PO Draft
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          {purchaseOrders.map((po) => (
            <div
              key={po.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            >
              <div>
                <p className="font-bold">
                  {po.poNumber} · {po.supplierName}
                </p>
                <p className="text-xs" style={{ color: colors.textSecondary }}>
                  Status: {po.status.toUpperCase()} · Total {formatInr(po.totalMinor)}
                </p>
              </div>
              <div className="flex gap-2">
                {po.status === 'draft' && (
                  <button
                    type="button"
                    onClick={() => void handlePoTransition(po.id, 'approved')}
                    className="rounded-lg border px-3 py-1 text-xs font-semibold"
                    style={{ borderColor: colors.border }}
                  >
                    Approve
                  </button>
                )}
                {(po.status === 'draft' || po.status === 'approved') && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handlePoTransition(po.id, 'received')}
                      className="rounded-lg px-3 py-1 text-xs font-semibold"
                      style={{ backgroundColor: colors.success, color: '#FFFFFF' }}
                    >
                      Mark Received
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePoTransition(po.id, 'cancelled')}
                      className="rounded-lg border px-3 py-1 text-xs font-semibold"
                      style={{ borderColor: colors.danger, color: colors.danger }}
                    >
                      Cancel
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
