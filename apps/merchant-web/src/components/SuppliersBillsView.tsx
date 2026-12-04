'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { FileUp, Image as ImageIcon, ShieldAlert } from 'lucide-react';
import { createIdempotencyKey, formatUserFriendlyError } from '@dukaan-niti/api-client';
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

const SAMPLE_BILL_TEXT = `Supplier: Pune Agro Traders
Bill: INV-2026-409
Date: 2026-12-05
Indrayani Rice, 10 kg, 70.00
Toor Dal, 5 kg, 128.00`;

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
}: {
  language: SupportedLanguage;
  businessId: string;
  membership: BusinessMember;
  onUpdated: () => Promise<void>;
}) {
  const dict = getDictionary(language);
  const canEdit = canManageInventory(membership.role);

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [bills, setBills] = useState<SupplierBill[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [rawBillText, setRawBillText] = useState(SAMPLE_BILL_TEXT);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);

  const [activeBill, setActiveBill] = useState<SupplierBill | null>(null);
  const [editLines, setEditLines] = useState<EditableBillLine[]>([]);
  const [editSupplierId, setEditSupplierId] = useState<string>('');
  const [paidInr, setPaidInr] = useState('0');
  const [negotiationDraft, setNegotiationDraft] = useState<string | null>(null);

  const [scanning, setScanning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const { api } = getWebFirebase();
      const [supList, billList, prodRes] = await Promise.all([
        api.listSuppliers({ businessId, limit: 50 }),
        api.listSupplierBills({ businessId, limit: 20 }),
        api.listProducts({ businessId, lowStockOnly: false, limit: 100 }),
      ]);
      setSuppliers(supList);
      setBills(billList);
      setProducts(prodRes.items);
      if (supList[0] && !editSupplierId) {
        setEditSupplierId(supList[0].id);
      }
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  }, [businessId, editSupplierId]);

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

  function handleBillImagePick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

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
      setFeedback('Supplier added.');
      await loadAll();
    } catch (err) {
      setError(formatUserFriendlyError(err));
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
        mimeType: uploadedFileName ? 'image/jpeg' : 'text/plain',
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
      setError(formatUserFriendlyError(err));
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
      setError(formatUserFriendlyError(err));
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
      <div>
        <h2 className="text-xl font-bold">{dict.navSuppliers} — Margin Guard</h2>
        <p className="text-xs" style={{ color: colors.textSecondary }}>
          Upload wholesale supplier bill photos or text to inspect deterministic rate hikes before
          stock check-in
        </p>
      </div>

      {feedback && (
        <div
          className="rounded-xl border px-4 py-3 text-sm font-medium"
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
          className="rounded-xl border px-4 py-3 text-sm font-medium"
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
          className="flex min-w-0 flex-col gap-3 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <h3 className="font-bold">Suppliers Directory</h3>
          {canEdit && (
            <form onSubmit={handleAddSupplier} className="flex flex-wrap gap-2">
              <input
                required
                placeholder="Supplier name"
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                className="min-h-10 min-w-36 flex-1 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
              <input
                placeholder="Phone (+91...)"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                className="min-h-10 w-36 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
              <button
                type="submit"
                className="min-h-10 rounded-xl px-4 text-xs font-bold"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                + Add
              </button>
            </form>
          )}
          <div className="flex flex-col gap-2">
            {suppliers.length === 0 ? (
              <p className="text-xs" style={{ color: colors.textSecondary }}>
                No suppliers added yet.
              </p>
            ) : (
              suppliers.map((s) => (
                <div
                  key={s.id}
                  className="flex justify-between rounded-xl border px-3 py-2 text-sm"
                  style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                >
                  <span className="font-semibold">{s.name}</span>
                  <span style={{ color: colors.textSecondary }}>
                    Payable: <strong>{formatInr(s.payableMinor)}</strong>
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section
          className="flex min-w-0 flex-col gap-3 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <h3 className="flex items-center gap-2 font-bold">
            <FileUp className="h-4 w-4" style={{ color: colors.brandPrimary }} />
            Scan Supplier Bill
          </h3>
          <form onSubmit={handleScanBill} className="flex flex-col gap-3">
            <label
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed p-3 text-xs"
              style={{ borderColor: colors.brandPrimary, backgroundColor: colors.surfaceSubtle }}
            >
              <span className="flex items-center gap-2 font-semibold">
                <ImageIcon className="h-4 w-4" style={{ color: colors.brandPrimary }} />
                {uploadedFileName
                  ? `Attached: ${uploadedFileName}`
                  : 'Attach bill image (JPG / PNG / WebP)'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleBillImagePick}
                className="hidden"
              />
              <span
                className="rounded-lg px-2.5 py-1 font-semibold"
                style={{ backgroundColor: colors.surface }}
              >
                Choose File
              </span>
            </label>

            {uploadedPreviewUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={uploadedPreviewUrl}
                alt="Supplier bill preview"
                className="max-h-36 w-full rounded-xl border object-contain"
                style={{ borderColor: colors.border }}
              />
            )}

            <textarea
              rows={5}
              value={rawBillText}
              onChange={(e) => setRawBillText(e.target.value)}
              className="rounded-xl border p-3 font-mono text-xs"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            />
            {canEdit && (
              <button
                type="submit"
                disabled={scanning}
                className="min-h-11 rounded-xl px-4 text-sm font-bold"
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

          <div className="flex flex-col gap-3">
            {editLines.map((line, idx) => {
              const deltaMinor =
                line.previousCostMinor !== undefined && line.newCostMinor !== undefined
                  ? line.newCostMinor - line.previousCostMinor
                  : undefined;
              const pctDelta =
                deltaMinor !== undefined && line.previousCostMinor && line.previousCostMinor > 0
                  ? Math.round((deltaMinor / line.previousCostMinor) * 1000) / 10
                  : undefined;

              return (
                <div
                  key={`${line.rawItemName}_${idx}`}
                  className="flex flex-col gap-2 rounded-xl border p-3"
                  style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                >
                  <div className="grid gap-2 sm:grid-cols-5">
                    <div className="sm:col-span-2">
                      <p className="text-xs font-bold">{line.rawItemName}</p>
                      <select
                        value={line.matchedProductId}
                        onChange={(e) => {
                          const v = e.target.value;
                          setEditLines((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, matchedProductId: v } : row,
                            ),
                          );
                        }}
                        className="mt-1 min-h-9 w-full rounded-lg border px-2 text-xs"
                        style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.baseUnit})
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="text-xs font-semibold">
                      Qty
                      <input
                        type="number"
                        step="0.01"
                        value={line.quantity}
                        onChange={(e) => {
                          const q = Number(e.target.value);
                          setEditLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, quantity: q } : row)),
                          );
                        }}
                        className="mt-1 min-h-9 w-full rounded-lg border px-2 text-xs"
                        style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                      />
                    </label>
                    <label className="text-xs font-semibold">
                      Unit
                      <select
                        value={line.unit}
                        onChange={(e) => {
                          const u = e.target.value as UnitCode;
                          setEditLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, unit: u } : row)),
                          );
                        }}
                        className="mt-1 min-h-9 w-full rounded-lg border px-2 text-xs"
                        style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                      >
                        {UNIT_CODES.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-semibold">
                      Unit Cost (₹)
                      <input
                        type="number"
                        step="0.01"
                        value={line.unitCostInr}
                        onChange={(e) => {
                          const c = e.target.value;
                          setEditLines((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, unitCostInr: c } : row)),
                          );
                        }}
                        className="mt-1 min-h-9 w-full rounded-lg border px-2 text-xs"
                        style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                      />
                    </label>
                  </div>

                  {/* Margin Guard Comparison Badges */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {deltaMinor !== undefined && pctDelta !== undefined && (
                      <span
                        className="flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold"
                        style={{
                          backgroundColor: deltaMinor > 0 ? colors.dangerSoft : colors.successSoft,
                          color: deltaMinor > 0 ? colors.danger : colors.success,
                        }}
                      >
                        {deltaMinor > 0 && <ShieldAlert className="h-3.5 w-3.5" />}
                        Cost {deltaMinor >= 0 ? `+${pctDelta}%` : `${pctDelta}%`} (
                        {formatInr(line.previousCostMinor!)} → {formatInr(line.newCostMinor!)})
                      </span>
                    )}
                    {line.grossMarginBps !== undefined && (
                      <span
                        className="rounded-lg px-2.5 py-1 font-semibold"
                        style={{ backgroundColor: colors.surface }}
                      >
                        Gross Margin: {(line.grossMarginBps / 100).toFixed(1)}%
                      </span>
                    )}
                    {line.alerts.map((al, aIdx) => (
                      <span
                        key={aIdx}
                        className="rounded-lg px-2.5 py-1 font-semibold"
                        style={{ backgroundColor: colors.warningSoft, color: colors.warning }}
                      >
                        {al.replace(/_/g, ' ').toUpperCase()}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div
            className="flex flex-wrap items-end justify-between gap-3 border-t pt-3"
            style={{ borderColor: colors.border }}
          >
            <div className="flex flex-wrap gap-3">
              <label className="text-xs font-semibold">
                Link Supplier
                <select
                  value={editSupplierId}
                  onChange={(e) => setEditSupplierId(e.target.value)}
                  className="mt-1 block min-h-10 rounded-xl border px-3 text-xs"
                  style={{ borderColor: colors.border }}
                >
                  <option value="">Unlinked</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold">
                Paid Now (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={paidInr}
                  onChange={(e) => setPaidInr(e.target.value)}
                  className="mt-1 block min-h-10 w-32 rounded-xl border px-3 text-xs"
                  style={{ borderColor: colors.border }}
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleBuildNegotiation}
                className="min-h-10 rounded-xl border px-4 text-xs font-semibold"
                style={{ borderColor: colors.border }}
              >
                Draft Rate Negotiation
              </button>
              <button
                type="button"
                disabled={confirming}
                onClick={() => void handleConfirmBill()}
                className="min-h-10 rounded-xl px-5 text-xs font-bold"
                style={{ backgroundColor: colors.success, color: '#FFFFFF' }}
              >
                {confirming ? dict.loadingLabel : 'Confirm & Update Stock'}
              </button>
            </div>
          </div>

          {negotiationDraft && (
            <div
              className="rounded-xl border p-3 text-xs"
              style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}
            >
              <p className="font-bold">Negotiation Message Draft (Review Only):</p>
              <p className="mt-1 whitespace-pre-wrap">{negotiationDraft}</p>
            </div>
          )}
        </section>
      )}

      {/* Past Bills */}
      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <h3 className="text-base font-bold">Scanned Supplier Bills</h3>
        {bills.length === 0 ? (
          <p className="mt-2 text-sm" style={{ color: colors.textSecondary }}>
            No supplier bills scanned yet.
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-2">
            {bills.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              >
                <div>
                  <p className="font-semibold">
                    {b.supplierName} {b.billNumber ? `· ${b.billNumber}` : ''}
                  </p>
                  <p className="text-xs" style={{ color: colors.textSecondary }}>
                    {b.items.length} line item(s) · {b.reviewStatus.replace(/_/g, ' ')}
                  </p>
                </div>
                <span className="font-bold">{formatInr(b.grandTotalMinor)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
