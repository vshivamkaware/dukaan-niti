'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createIdempotencyKey } from '@dukaan-niti/api-client';
import {
  UNIT_CODES,
  buildNegotiationDraft,
  canManageInventory,
  formatInr,
  rupeesToPaise,
  type BusinessMember,
  type Product,
  type Supplier,
  type SupplierBill,
  type SupportedLanguage,
  type UnitCode,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

interface SuppliersBillsViewProps {
  language: SupportedLanguage;
  businessId: string;
  membership: BusinessMember;
  onUpdated: () => Promise<void>;
}

interface EditableBillLine {
  rawItemName: string;
  matchedProductId: string;
  quantity: number;
  unit: UnitCode;
  unitCostInr: string;
  alerts: string[];
  incomparableReason?: string;
  previousCostMinor?: number;
  newCostMinor?: number;
  grossMarginBps?: number;
}

export function SuppliersBillsView({
  language,
  businessId,
  membership,
  onUpdated,
}: SuppliersBillsViewProps) {
  const dict = getDictionary(language);
  const canEdit = canManageInventory(membership.role);

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [bills, setBills] = useState<SupplierBill[]>([]);

  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [rawBillText, setRawBillText] = useState(
    'Supplier: Pune Agro Traders\nBill: INV-101\nDate: 2026-12-05\nIndrayani Rice, 10 kg, 66.00',
  );
  const [activeBill, setActiveBill] = useState<SupplierBill | null>(null);
  const [editSupplierId, setEditSupplierId] = useState('');
  const [editLines, setEditLines] = useState<EditableBillLine[]>([]);
  const [paidInr, setPaidInr] = useState('0');
  const [negotiationDraft, setNegotiationDraft] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const { api } = getWebFirebase();
      const [supList, prodRes, billList] = await Promise.all([
        api.listSuppliers({ businessId, limit: 40 }),
        api.listProducts({ businessId, lowStockOnly: false, limit: 100 }),
        api.listSupplierBills({ businessId, limit: 20 }),
      ]);
      setSuppliers(supList);
      setProducts(prodRes.items);
      setBills(billList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load suppliers/bills.');
    }
  }, [businessId]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) await loadAll();
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadAll]);

  async function handleAddSupplier(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const { api } = getWebFirebase();
      await api.upsertSupplier({
        businessId,
        name: supName.trim(),
        phoneE164: supPhone.trim() || undefined,
        status: 'active',
      });
      setSupName('');
      setSupPhone('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save supplier.');
    }
  }

  async function handleScanBill(e: FormEvent) {
    e.preventDefault();
    setScanning(true);
    setError(null);
    setFeedback(null);
    setNegotiationDraft(null);
    try {
      const { api } = getWebFirebase();
      const bill = await api.scanSupplierBill({
        businessId,
        rawBillText: rawBillText.trim(),
        mimeType: 'text/plain',
      });
      setActiveBill(bill);
      setEditLines(
        bill.items.map((item) => ({
          rawItemName: item.rawItemName,
          matchedProductId: item.matchedProductId ?? products[0]?.id ?? '',
          quantity: item.quantity,
          unit: item.unit,
          unitCostInr: (item.unitCostMinor / 100).toFixed(2),
          alerts: item.marginEvaluation?.alerts ?? [],
          incomparableReason: item.marginEvaluation?.incomparableReason,
          previousCostMinor: item.marginEvaluation?.previousCostMinor,
          newCostMinor: item.marginEvaluation?.newCostPerBaseUnitMinor,
          grossMarginBps: item.marginEvaluation?.grossMarginBps,
        })),
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bill scan failed.');
    } finally {
      setScanning(false);
    }
  }

  async function handleConfirmBill() {
    if (!activeBill || editLines.length === 0) return;
    setConfirming(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      await api.confirmSupplierBill({
        businessId,
        billId: activeBill.id,
        supplierId: editSupplierId || undefined,
        supplierName: activeBill.supplierName,
        billNumber: activeBill.billNumber,
        billDateIso: activeBill.billDateIso,
        items: editLines.map((l) => ({
          rawItemName: l.rawItemName,
          matchedProductId: l.matchedProductId,
          quantity: Number(l.quantity),
          unit: l.unit,
          unitCostMinor: rupeesToPaise(Number(l.unitCostInr)),
        })),
        taxMinor: activeBill.taxMinor,
        paidMinor: rupeesToPaise(Number(paidInr) || 0),
        idempotencyKey: createIdempotencyKey('web_bill_conf'),
      });
      setActiveBill(null);
      setEditLines([]);
      setFeedback('Supplier bill confirmed. Stock and purchase costs updated.');
      await loadAll();
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Confirmation failed.');
    } finally {
      setConfirming(false);
    }
  }

  function handleBuildNegotiation() {
    if (!activeBill) return;
    const flagged = editLines
      .filter((l) => l.previousCostMinor !== undefined && l.newCostMinor !== undefined)
      .map((l) => ({
        name: l.rawItemName,
        previousCostMinor: l.previousCostMinor!,
        newCostMinor: l.newCostMinor!,
      }));
    if (flagged.length === 0) return;
    setNegotiationDraft(
      buildNegotiationDraft({
        supplierName: activeBill.supplierName,
        flaggedItems: flagged,
        language,
      }),
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-xl font-bold">Suppliers & Bill Scanner (Margin Guard)</h2>

      {feedback && (
        <div
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: colors.successSoft,
            borderColor: colors.success,
            color: colors.success,
          }}
        >
          {feedback}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: colors.dangerSoft,
            borderColor: colors.danger,
            color: colors.danger,
          }}
        >
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section
          className="flex flex-col gap-3 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <h3 className="font-bold">Suppliers</h3>
          {canEdit && (
            <form onSubmit={handleAddSupplier} className="flex flex-wrap gap-2">
              <input
                required
                placeholder="Supplier name"
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                className="min-h-11 flex-1 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
              <input
                placeholder="Phone (+91...)"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                className="min-h-11 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
              <button
                type="submit"
                className="min-h-11 rounded-xl px-4 text-sm font-semibold"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                + Add
              </button>
            </form>
          )}
          <div className="flex flex-col gap-2">
            {suppliers.map((s) => (
              <div
                key={s.id}
                className="flex justify-between rounded-xl border px-3 py-2 text-sm"
                style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
              >
                <span className="font-semibold">{s.name}</span>
                <span style={{ color: colors.textSecondary }}>
                  Payable: {formatInr(s.payableMinor)}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section
          className="flex flex-col gap-3 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <h3 className="font-bold">Scan Supplier Bill</h3>
          <form onSubmit={handleScanBill} className="flex flex-col gap-3">
            <textarea
              rows={5}
              value={rawBillText}
              onChange={(e) => setRawBillText(e.target.value)}
              className="rounded-xl border p-3 font-mono text-xs"
              style={{ borderColor: colors.border }}
            />
            {canEdit && (
              <button
                type="submit"
                disabled={scanning}
                className="min-h-11 rounded-xl px-4 text-sm font-semibold"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                {scanning ? dict.loadingLabel : 'Extract & Run Margin Guard'}
              </button>
            )}
          </form>
        </section>
      </div>

      {activeBill && (
        <section
          className="flex flex-col gap-4 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.brandPrimary }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold">Review Bill — {activeBill.supplierName}</h3>
              <p className="text-xs" style={{ color: colors.textSecondary }}>
                Confidence: {Math.round(activeBill.overallConfidence * 100)}% · Status:{' '}
                {activeBill.extractionStatus}
              </p>
            </div>
            {activeBill.duplicateOfBillId && (
              <span
                className="rounded-full px-3 py-1 text-xs font-bold"
                style={{ backgroundColor: colors.warningSoft, color: colors.warning }}
              >
                Possible Duplicate Bill
              </span>
            )}
          </div>

          {activeBill.uncertaintyReasons.length > 0 && (
            <div
              className="rounded-xl border p-3 text-xs"
              style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}
            >
              Uncertainty: {activeBill.uncertaintyReasons.join('; ')}
            </div>
          )}

          <div className="flex flex-col gap-3">
            {editLines.map((line, idx) => (
              <div
                key={`${line.rawItemName}_${idx}`}
                className="flex flex-col gap-2 rounded-xl border p-3"
                style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{line.rawItemName}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {line.alerts.map((a) => (
                      <span
                        key={a}
                        className="rounded-full px-2.5 py-0.5 text-xs font-bold"
                        style={{ backgroundColor: colors.dangerSoft, color: colors.danger }}
                      >
                        {a}
                      </span>
                    ))}
                    {line.grossMarginBps !== undefined && (
                      <span className="text-xs" style={{ color: colors.textSecondary }}>
                        Est. Gross Margin: {(line.grossMarginBps / 100).toFixed(2)}%
                      </span>
                    )}
                  </div>
                </div>
                {line.incomparableReason && (
                  <p className="text-xs" style={{ color: colors.warning }}>
                    {line.incomparableReason}
                  </p>
                )}
                <div className="grid gap-2 sm:grid-cols-4">
                  <select
                    value={line.matchedProductId}
                    onChange={(e) =>
                      setEditLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, matchedProductId: e.target.value } : x,
                        ),
                      )
                    }
                    className="min-h-10 rounded-lg border px-2 text-xs"
                    style={{ borderColor: colors.border }}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    value={line.quantity}
                    onChange={(e) =>
                      setEditLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, quantity: Number(e.target.value) } : x,
                        ),
                      )
                    }
                    className="min-h-10 rounded-lg border px-2 text-xs"
                    style={{ borderColor: colors.border }}
                  />
                  <select
                    value={line.unit}
                    onChange={(e) =>
                      setEditLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, unit: e.target.value as UnitCode } : x,
                        ),
                      )
                    }
                    className="min-h-10 rounded-lg border px-2 text-xs"
                    style={{ borderColor: colors.border }}
                  >
                    {UNIT_CODES.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    value={line.unitCostInr}
                    onChange={(e) =>
                      setEditLines((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, unitCostInr: e.target.value } : x)),
                      )
                    }
                    className="min-h-10 rounded-lg border px-2 text-xs"
                    style={{ borderColor: colors.border }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium">
              Link Supplier
              <select
                value={editSupplierId}
                onChange={(e) => setEditSupplierId(e.target.value)}
                className="min-h-10 rounded-lg border px-2 text-xs"
                style={{ borderColor: colors.border }}
              >
                <option value="">Unlinked / Cash Purchase</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              Paid Now (INR)
              <input
                type="number"
                min="0"
                value={paidInr}
                onChange={(e) => setPaidInr(e.target.value)}
                className="min-h-10 rounded-lg border px-2 text-xs"
                style={{ borderColor: colors.border }}
              />
            </label>
            <button
              type="button"
              onClick={handleBuildNegotiation}
              className="min-h-10 rounded-xl border px-3 text-xs font-semibold"
              style={{ borderColor: colors.border }}
            >
              Draft Negotiation Message
            </button>
            <button
              type="button"
              disabled={confirming || editLines.length === 0}
              onClick={() => void handleConfirmBill()}
              className="min-h-10 rounded-xl px-4 text-sm font-semibold disabled:opacity-50"
              style={{ backgroundColor: colors.success, color: colors.textOnBrand }}
            >
              {confirming ? dict.loadingLabel : 'Confirm Purchase & Update Stock'}
            </button>
          </div>

          {negotiationDraft && (
            <div
              className="rounded-xl border p-3 text-xs"
              style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}
            >
              <p className="font-bold">Negotiation Draft (Not Sent):</p>
              <p className="mt-1">{negotiationDraft}</p>
            </div>
          )}
        </section>
      )}

      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <h3 className="font-bold">Recent Scanned Bills</h3>
        <div className="mt-2 flex flex-col gap-2 text-xs">
          {bills.map((b) => (
            <div
              key={b.id}
              className="flex justify-between rounded-lg border px-3 py-2"
              style={{ borderColor: colors.border }}
            >
              <span>
                {b.supplierName} ({b.billNumber ?? 'No #'}) — {b.reviewStatus}
              </span>
              <strong>{formatInr(b.grandTotalMinor)}</strong>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
