'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createIdempotencyKey } from '@dukaan-niti/api-client';
import {
  PRODUCT_CATEGORIES,
  UNIT_CODES,
  canManageInventory,
  formatInr,
  parseProductCsvPreview,
  rupeesToPaise,
  type BusinessMember,
  type CsvProductPreviewRow,
  type InventoryMovement,
  type Product,
  type ProductCategory,
  type SupportedLanguage,
  type UnitCode,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

interface InventoryViewProps {
  language: SupportedLanguage;
  businessId: string;
  membership: BusinessMember;
  onSummaryChanged: () => Promise<void>;
}

export function InventoryView({
  language,
  businessId,
  membership,
  onSummaryChanged,
}: InventoryViewProps) {
  const dict = getDictionary(language);
  const canEdit = canManageInventory(membership.role);

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | ''>('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [prodName, setProdName] = useState('');
  const [prodAliases, setProdAliases] = useState('');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('grains_pulses');
  const [prodUnit, setProdUnit] = useState<UnitCode>('kg');
  const [prodCostInr, setProdCostInr] = useState('0');
  const [prodSellInr, setProdSellInr] = useState('0');
  const [prodStock, setProdStock] = useState('0');
  const [prodReorder, setProdReorder] = useState('5');
  const [prodBarcode, setProdBarcode] = useState('');
  const [savingProd, setSavingProd] = useState(false);

  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjDirection, setAdjDirection] = useState<'adjustment_in' | 'adjustment_out'>(
    'adjustment_in',
  );
  const [adjQty, setAdjQty] = useState('1');
  const [adjUnit, setAdjUnit] = useState<UnitCode>('kg');
  const [adjReason, setAdjReason] = useState('');
  const [adjConfirmStep, setAdjConfirmStep] = useState(false);

  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [showCsv, setShowCsv] = useState(false);
  const [csvText, setCsvText] = useState(
    'name,category,baseUnit,purchaseCostInr,sellingPriceInr,stockQty,reorderPoint,barcode,aliases\nToor Dal,grains_pulses,kg,135,155,20,5,890111222333,तूर डाळ|dal',
  );
  const [csvPreview, setCsvPreview] = useState<CsvProductPreviewRow[] | null>(null);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      const res = await api.listProducts({
        businessId,
        search: search.trim() || undefined,
        category: categoryFilter || undefined,
        lowStockOnly,
        limit: 50,
      });
      setProducts(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load products.');
    } finally {
      setLoading(false);
    }
  }, [businessId, search, categoryFilter, lowStockOnly]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) {
        await loadProducts();
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadProducts]);

  async function handleCreateProduct(e: FormEvent) {
    e.preventDefault();
    setSavingProd(true);
    setError(null);
    setFeedback(null);
    try {
      const { api } = getWebFirebase();
      await api.upsertProduct({
        businessId,
        name: prodName.trim(),
        aliases: prodAliases
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean),
        category: prodCategory,
        baseUnit: prodUnit,
        unitConversions: [],
        purchaseCostMinor: rupeesToPaise(Number(prodCostInr)),
        sellingPriceMinor: rupeesToPaise(Number(prodSellInr)),
        taxRateBps: 0,
        initialStockQty: Number(prodStock),
        reorderPoint: Number(prodReorder),
        barcode: prodBarcode.trim() || undefined,
        trackExpiry: false,
        status: 'active',
        idempotencyKey: createIdempotencyKey('web_prod'),
      });
      setProdName('');
      setProdAliases('');
      setProdBarcode('');
      setShowAddForm(false);
      setFeedback('Product added.');
      await loadProducts();
      await onSummaryChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSavingProd(false);
    }
  }

  async function handleConfirmAdjustment() {
    if (!adjustTarget) return;
    setError(null);
    setFeedback(null);
    try {
      const { api } = getWebFirebase();
      await api.adjustStock({
        businessId,
        productId: adjustTarget.id,
        direction: adjDirection,
        quantity: Number(adjQty),
        unit: adjUnit,
        reason: adjReason.trim(),
        idempotencyKey: createIdempotencyKey('web_adj'),
      });
      setAdjustTarget(null);
      setAdjConfirmStep(false);
      setAdjReason('');
      setFeedback('Stock adjusted and movement recorded.');
      await loadProducts();
      await onSummaryChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock adjustment failed.');
    }
  }

  async function handleOpenHistory(product: Product) {
    setHistoryProduct(product);
    setLoadingHistory(true);
    try {
      const { api } = getWebFirebase();
      const rows = await api.listProductMovements({ businessId, productId: product.id, limit: 25 });
      setMovements(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load movements.');
    } finally {
      setLoadingHistory(false);
    }
  }

  async function handleCommitCsv() {
    if (!csvPreview) return;
    const validRows = csvPreview.flatMap((r) => (r.valid && r.data ? [r.data] : []));
    if (validRows.length === 0) return;
    setError(null);
    try {
      const { api } = getWebFirebase();
      const res = await api.importProductsCsv({
        businessId,
        rows: validRows,
        idempotencyKey: createIdempotencyKey('web_csv'),
      });
      setFeedback(`Imported ${res.importedCount} products.`);
      setShowCsv(false);
      setCsvPreview(null);
      await loadProducts();
      await onSummaryChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed.');
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{dict.navInventory}</h2>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowCsv((v) => !v)}
              className="min-h-11 rounded-xl border px-4 text-sm font-semibold"
              style={{ borderColor: colors.border, backgroundColor: colors.surface }}
            >
              {dict.csvImportTitle}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-11 rounded-xl px-4 text-sm font-semibold"
              style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
            >
              {dict.addProductButton}
            </button>
          </div>
        )}
      </div>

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

      {showAddForm && canEdit && (
        <form
          onSubmit={handleCreateProduct}
          className="grid gap-3 rounded-2xl border p-5 sm:grid-cols-3"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <input
            required
            placeholder="Product name"
            value={prodName}
            onChange={(e) => setProdName(e.target.value)}
            className="min-h-11 rounded-xl border px-3 sm:col-span-2"
            style={{ borderColor: colors.border }}
          />
          <input
            placeholder="Aliases (comma-separated, e.g. तांदूळ, rice)"
            value={prodAliases}
            onChange={(e) => setProdAliases(e.target.value)}
            className="min-h-11 rounded-xl border px-3"
            style={{ borderColor: colors.border }}
          />
          <select
            value={prodCategory}
            onChange={(e) => setProdCategory(e.target.value as ProductCategory)}
            className="min-h-11 rounded-xl border px-3"
            style={{ borderColor: colors.border }}
          >
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={prodUnit}
            onChange={(e) => setProdUnit(e.target.value as UnitCode)}
            className="min-h-11 rounded-xl border px-3"
            style={{ borderColor: colors.border }}
          >
            {UNIT_CODES.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <input
            placeholder="Barcode (optional)"
            value={prodBarcode}
            onChange={(e) => setProdBarcode(e.target.value)}
            className="min-h-11 rounded-xl border px-3"
            style={{ borderColor: colors.border }}
          />
          <label className="flex flex-col gap-1 text-xs font-medium">
            {dict.purchaseCostLabel} (INR)
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={prodCostInr}
              onChange={(e) => setProdCostInr(e.target.value)}
              className="min-h-11 rounded-xl border px-3 text-sm"
              style={{ borderColor: colors.border }}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            {dict.sellingPriceLabel} (INR)
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={prodSellInr}
              onChange={(e) => setProdSellInr(e.target.value)}
              className="min-h-11 rounded-xl border px-3 text-sm"
              style={{ borderColor: colors.border }}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs font-medium">
              Opening Stock
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={prodStock}
                onChange={(e) => setProdStock(e.target.value)}
                className="min-h-11 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              {dict.reorderPointLabel}
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={prodReorder}
                onChange={(e) => setProdReorder(e.target.value)}
                className="min-h-11 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
            </label>
          </div>
          <div className="flex gap-2 sm:col-span-3">
            <button
              type="submit"
              disabled={savingProd}
              className="min-h-11 rounded-xl px-5 font-semibold"
              style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
            >
              {savingProd ? dict.loadingLabel : dict.saveShopProfileButton}
            </button>
          </div>
        </form>
      )}

      {showCsv && canEdit && (
        <section
          className="flex flex-col gap-3 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <h3 className="font-bold">{dict.csvImportTitle}</h3>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="rounded-xl border p-3 font-mono text-xs"
            style={{ borderColor: colors.border }}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setCsvPreview(parseProductCsvPreview(csvText))}
              className="min-h-11 rounded-xl border px-4 text-sm font-semibold"
              style={{ borderColor: colors.border }}
            >
              {dict.csvPreviewButton}
            </button>
            {csvPreview && csvPreview.some((r) => r.valid) && (
              <button
                type="button"
                onClick={() => void handleCommitCsv()}
                className="min-h-11 rounded-xl px-4 text-sm font-semibold"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                {dict.csvCommitButton}
              </button>
            )}
          </div>
          {csvPreview && (
            <div className="flex flex-col gap-1 text-xs">
              {csvPreview.map((r) => (
                <div
                  key={r.rowNumber}
                  className="rounded-lg border px-3 py-2"
                  style={{
                    borderColor: r.valid ? colors.success : colors.danger,
                    backgroundColor: r.valid ? colors.successSoft : colors.dangerSoft,
                  }}
                >
                  Row {r.rowNumber}:{' '}
                  {r.valid && r.data
                    ? `${r.data.name} (${r.data.stockQty} ${r.data.baseUnit})`
                    : r.errors.join(', ')}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div
        className="flex flex-wrap items-center gap-3 rounded-2xl border p-4"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={dict.searchProductsPlaceholder}
          className="min-h-11 flex-1 rounded-xl border px-3.5 text-sm"
          style={{ borderColor: colors.border }}
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as ProductCategory | '')}
          className="min-h-11 rounded-xl border px-3 text-sm"
          style={{ borderColor: colors.border }}
        >
          <option value="">All Categories</option>
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <label className="flex min-h-11 items-center gap-2 px-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
          />
          {dict.lowStockBadge}
        </label>
      </div>

      {loading ? (
        <p className="text-sm" style={{ color: colors.textSecondary }}>
          {dict.loadingLabel}
        </p>
      ) : products.length === 0 ? (
        <div
          className="rounded-2xl border p-6 text-center text-sm"
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            color: colors.textSecondary,
          }}
        >
          No products found. Add a product or adjust filters.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {products.map((p) => {
            const isLow = p.stockQty <= p.reorderPoint;
            return (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
                style={{ backgroundColor: colors.surface, borderColor: colors.border }}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold">{p.name}</p>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{
                        backgroundColor: isLow ? colors.warningSoft : colors.successSoft,
                        color: isLow ? colors.warning : colors.success,
                      }}
                    >
                      {isLow ? dict.lowStockBadge : dict.inStockBadge}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs" style={{ color: colors.textSecondary }}>
                    {dict.currentStockLabel}:{' '}
                    <strong>
                      {p.stockQty} {p.baseUnit}
                    </strong>{' '}
                    · {dict.sellingPriceLabel}: <strong>{formatInr(p.sellingPriceMinor)}</strong> ·{' '}
                    {dict.purchaseCostLabel}: {formatInr(p.purchaseCostMinor)}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleOpenHistory(p)}
                    className="min-h-10 rounded-xl border px-3 text-xs font-semibold"
                    style={{ borderColor: colors.border }}
                  >
                    {dict.movementHistoryTitle}
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustTarget(p);
                        setAdjUnit(p.baseUnit);
                        setAdjConfirmStep(false);
                      }}
                      className="min-h-10 rounded-xl px-3 text-xs font-semibold"
                      style={{ backgroundColor: colors.brandSoft, color: colors.brandPrimary }}
                    >
                      {dict.adjustStockButton}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {adjustTarget && (
        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.brandPrimary }}
        >
          <h3 className="font-bold">
            {dict.confirmStockAdjustmentTitle}: {adjustTarget.name}
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <select
              value={adjDirection}
              onChange={(e) =>
                setAdjDirection(e.target.value as 'adjustment_in' | 'adjustment_out')
              }
              className="min-h-11 rounded-xl border px-3 text-sm"
              style={{ borderColor: colors.border }}
            >
              <option value="adjustment_in">Stock In (+)</option>
              <option value="adjustment_out">Stock Out (-)</option>
            </select>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={adjQty}
              onChange={(e) => setAdjQty(e.target.value)}
              className="min-h-11 rounded-xl border px-3 text-sm"
              style={{ borderColor: colors.border }}
            />
            <select
              value={adjUnit}
              onChange={(e) => setAdjUnit(e.target.value as UnitCode)}
              className="min-h-11 rounded-xl border px-3 text-sm"
              style={{ borderColor: colors.border }}
            >
              {UNIT_CODES.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <input
              placeholder="Reason (e.g. Spoilage, Count fix)"
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              className="min-h-11 rounded-xl border px-3 text-sm"
              style={{ borderColor: colors.border }}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {!adjConfirmStep ? (
              <button
                type="button"
                disabled={adjReason.trim().length < 2}
                onClick={() => setAdjConfirmStep(true)}
                className="min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-50"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                Review Adjustment
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleConfirmAdjustment()}
                className="min-h-11 rounded-xl px-4 text-sm font-semibold"
                style={{ backgroundColor: colors.success, color: colors.textOnBrand }}
              >
                Confirm {adjDirection === 'adjustment_in' ? '+' : '-'}
                {adjQty} {adjUnit}
              </button>
            )}
            <button
              type="button"
              onClick={() => setAdjustTarget(null)}
              className="min-h-11 rounded-xl border px-4 text-sm"
              style={{ borderColor: colors.border }}
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {historyProduct && (
        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-bold">
              {dict.movementHistoryTitle} — {historyProduct.name}
            </h3>
            <button
              type="button"
              onClick={() => setHistoryProduct(null)}
              className="text-xs font-semibold"
              style={{ color: colors.brandPrimary }}
            >
              Close
            </button>
          </div>
          {loadingHistory ? (
            <p className="mt-2 text-xs">{dict.loadingLabel}</p>
          ) : movements.length === 0 ? (
            <p className="mt-2 text-xs" style={{ color: colors.textSecondary }}>
              No movements recorded.
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2 text-xs">
              {movements.map((m) => (
                <li
                  key={m.id}
                  className="flex justify-between rounded-lg border px-3 py-2"
                  style={{ borderColor: colors.border }}
                >
                  <span>
                    {m.movementType} ({m.baseQuantityDelta > 0 ? '+' : ''}
                    {m.baseQuantityDelta} {m.baseUnit}) — {m.reason ?? m.sourceType}
                  </span>
                  <span style={{ color: colors.textSecondary }}>{m.occurredAt.slice(0, 10)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
