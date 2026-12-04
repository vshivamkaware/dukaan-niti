'use client';

import { useCallback, useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { History, Pencil, Plus, Search, SlidersHorizontal, Upload } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { createIdempotencyKey, formatUserFriendlyError } from '@dukaan-niti/api-client';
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

const ProductFormSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, 'Enter product name (at least 2 chars)'),
  aliases: z.string().optional(),
  category: z.enum(PRODUCT_CATEGORIES),
  baseUnit: z.enum(UNIT_CODES),
  purchaseCostInr: z.coerce.number().min(0, 'Cost must be >= 0'),
  sellingPriceInr: z.coerce.number().min(0, 'Selling price must be >= 0'),
  stockQty: z.coerce.number().min(0, 'Stock must be >= 0'),
  reorderPoint: z.coerce.number().min(0, 'Reorder level must be >= 0'),
  barcode: z.string().optional(),
});

type ProductFormInput = z.input<typeof ProductFormSchema>;

export function InventoryView({
  language,
  businessId,
  membership,
  onSummaryChanged,
}: {
  language: SupportedLanguage;
  businessId: string;
  membership: BusinessMember;
  onSummaryChanged: () => Promise<void>;
}) {
  const dict = getDictionary(language);
  const canEdit = canManageInventory(membership.role);

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | ''>('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjDirection, setAdjDirection] = useState<'adjustment_in' | 'adjustment_out'>(
    'adjustment_in',
  );
  const [adjQty, setAdjQty] = useState('10');
  const [adjUnit, setAdjUnit] = useState<UnitCode>('kg');
  const [adjReason, setAdjReason] = useState('');
  const [adjConfirmStep, setAdjConfirmStep] = useState(false);

  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [showCsv, setShowCsv] = useState(false);
  const [csvText, setCsvText] = useState(
    'name,category,baseUnit,purchaseCostInr,sellingPriceInr,stockQty,reorderPoint,barcode,aliases\nBasmati Rice,grains_pulses,kg,82,95,25,8,,बासमती तांदूळ',
  );
  const [csvPreview, setCsvPreview] = useState<CsvProductPreviewRow[] | null>(null);

  const form = useForm<ProductFormInput>({
    resolver: zodResolver(ProductFormSchema),
    defaultValues: {
      name: '',
      aliases: '',
      category: 'grains_pulses',
      baseUnit: 'kg',
      purchaseCostInr: 60,
      sellingPriceInr: 72,
      stockQty: 15,
      reorderPoint: 5,
      barcode: '',
    },
  });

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
        limit: 100,
      });
      setProducts(res.items);
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [businessId, search, categoryFilter, lowStockOnly]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) await loadProducts();
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadProducts]);

  function openAddModal() {
    setEditingProductId(null);
    form.reset({
      id: undefined,
      name: '',
      aliases: '',
      category: 'grains_pulses',
      baseUnit: 'kg',
      purchaseCostInr: 60,
      sellingPriceInr: 72,
      stockQty: 15,
      reorderPoint: 5,
      barcode: '',
    });
    setShowProductForm(true);
  }

  function openEditModal(product: Product) {
    setEditingProductId(product.id);
    form.reset({
      id: product.id,
      name: product.name,
      aliases: product.aliases.join(', '),
      category: product.category,
      baseUnit: product.baseUnit,
      purchaseCostInr: product.purchaseCostMinor / 100,
      sellingPriceInr: product.sellingPriceMinor / 100,
      stockQty: product.stockQty,
      reorderPoint: product.reorderPoint,
      barcode: product.barcode ?? '',
    });
    setShowProductForm(true);
  }

  const handleSaveProduct = form.handleSubmit(async (raw) => {
    const values = ProductFormSchema.parse(raw);
    setError(null);
    setFeedback(null);
    try {
      const { api } = getWebFirebase();
      await api.upsertProduct({
        productId: values.id,
        businessId,
        name: values.name,
        aliases: (values.aliases ?? '')
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean),
        category: values.category,
        baseUnit: values.baseUnit,
        unitConversions: [],
        purchaseCostMinor: rupeesToPaise(values.purchaseCostInr),
        sellingPriceMinor: rupeesToPaise(values.sellingPriceInr),
        taxRateBps: 0,
        initialStockQty: values.stockQty,
        reorderPoint: values.reorderPoint,
        barcode: values.barcode?.trim() || undefined,
        trackExpiry: false,
        status: 'active',
        idempotencyKey: createIdempotencyKey('web_prod'),
      });
      setShowProductForm(false);
      setFeedback(values.id ? 'Product updated.' : 'Product added to catalog.');
      await loadProducts();
      await onSummaryChanged();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  });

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
      setFeedback('Stock adjusted and ledger movement recorded.');
      await loadProducts();
      await onSummaryChanged();
    } catch (err) {
      setError(formatUserFriendlyError(err));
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
      setError(formatUserFriendlyError(err));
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
      setFeedback(`Imported ${res.importedCount} product(s).`);
      setShowCsv(false);
      setCsvPreview(null);
      await loadProducts();
      await onSummaryChanged();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">{dict.navInventory}</h2>
          <p className="text-xs" style={{ color: colors.textSecondary }}>
            Track stock quantities, purchase costs, margins, and batch audit movements
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowCsv((v) => !v)}
              className="flex min-h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold"
              style={{ borderColor: colors.border, backgroundColor: colors.surface }}
            >
              <Upload className="h-3.5 w-3.5" />
              {dict.csvImportTitle}
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-bold"
              style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
            >
              <Plus className="h-4 w-4" />
              {dict.addProductButton}
            </button>
          </div>
        )}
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

      {/* Search & Filter Bar */}
      <div
        className="flex flex-wrap items-center gap-3 rounded-2xl border p-3.5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <label className="relative flex min-w-52 flex-1 items-center">
          <Search
            className="pointer-events-none absolute left-3 h-4 w-4"
            style={{ color: colors.textSecondary }}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name, alias or barcode..."
            className="min-h-10 w-full rounded-xl border pl-9 pr-3 text-sm"
            style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
          />
        </label>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as ProductCategory | '')}
          className="min-h-10 rounded-xl border px-3 text-xs font-semibold"
          style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
        >
          <option value="">All Categories</option>
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {dict.categories[c]}
            </option>
          ))}
        </select>

        <label className="flex items-center gap-2 text-xs font-semibold">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
          />
          {dict.lowStockBadge} only
        </label>
      </div>

      {/* CSV Import Panel */}
      {showCsv && canEdit && (
        <section
          className="flex flex-col gap-3 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <h3 className="text-sm font-bold">{dict.csvImportTitle}</h3>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="rounded-xl border p-3 font-mono text-xs"
            style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCsvPreview(parseProductCsvPreview(csvText))}
              className="min-h-10 rounded-xl border px-4 text-xs font-semibold"
              style={{ borderColor: colors.border }}
            >
              {dict.csvPreviewButton}
            </button>
            {csvPreview && csvPreview.some((r) => r.valid) && (
              <button
                type="button"
                onClick={() => void handleCommitCsv()}
                className="min-h-10 rounded-xl px-4 text-xs font-bold"
                style={{ backgroundColor: colors.success, color: '#FFFFFF' }}
              >
                {dict.csvCommitButton} ({csvPreview.filter((r) => r.valid).length})
              </button>
            )}
          </div>
          {csvPreview && (
            <div className="flex flex-col gap-1 text-xs">
              {csvPreview.map((r) => (
                <p key={r.rowNumber} style={{ color: r.valid ? colors.success : colors.danger }}>
                  Line {r.rowNumber}: {r.valid ? `Valid (${r.data?.name})` : r.errors.join(', ')}
                </p>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Scannable Inventory Data Table */}
      <section
        className="overflow-hidden rounded-2xl border"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        {loading ? (
          <p className="p-6 text-center text-sm" style={{ color: colors.textSecondary }}>
            {dict.loadingLabel}
          </p>
        ) : products.length === 0 ? (
          <p className="p-8 text-center text-sm" style={{ color: colors.textSecondary }}>
            No products match your filter. Add a product or import CSV.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr
                  className="border-b text-xs uppercase"
                  style={{
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                    color: colors.textSecondary,
                  }}
                >
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Stock</th>
                  <th className="px-4 py-3 font-semibold">Cost</th>
                  <th className="px-4 py-3 font-semibold">Selling</th>
                  <th className="px-4 py-3 font-semibold">Margin</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const isLow = p.stockQty <= p.reorderPoint;
                  const marginPct =
                    p.sellingPriceMinor > 0
                      ? Math.round(
                          ((p.sellingPriceMinor - p.purchaseCostMinor) / p.sellingPriceMinor) * 100,
                        )
                      : 0;
                  return (
                    <tr
                      key={p.id}
                      className="border-b last:border-b-0"
                      style={{ borderColor: colors.border }}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold">{p.name}</p>
                        {p.aliases.length > 0 && (
                          <p className="text-xs" style={{ color: colors.textSecondary }}>
                            {p.aliases.join(', ')}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">{dict.categories[p.category]}</td>
                      <td className="px-4 py-3">
                        <span
                          className="inline-block rounded-lg px-2.5 py-1 text-xs font-bold"
                          style={{
                            backgroundColor: isLow ? colors.warningSoft : colors.successSoft,
                            color: isLow ? colors.warning : colors.success,
                          }}
                        >
                          {p.stockQty} {p.baseUnit}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs">{formatInr(p.purchaseCostMinor)}</td>
                      <td className="px-4 py-3 font-semibold">{formatInr(p.sellingPriceMinor)}</td>
                      <td className="px-4 py-3 text-xs font-semibold">{marginPct}%</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
                                style={{ borderColor: colors.border }}
                              >
                                <Pencil className="h-3 w-3" />
                                {dict.editProductButton}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjustTarget(p);
                                  setAdjUnit(p.baseUnit);
                                  setAdjConfirmStep(false);
                                  setAdjReason('');
                                }}
                                className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
                                style={{ borderColor: colors.border }}
                              >
                                <SlidersHorizontal className="h-3 w-3" />
                                Adjust
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleOpenHistory(p)}
                            className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
                            style={{ borderColor: colors.border }}
                          >
                            <History className="h-3 w-3" />
                            History
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Product Modal (RHF + Zod) */}
      {showProductForm && canEdit && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
        >
          <form
            onSubmit={handleSaveProduct}
            className="grid w-full max-w-xl gap-3 rounded-2xl border p-5 shadow-xl sm:grid-cols-2"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <h3 className="text-base font-bold sm:col-span-2">
              {editingProductId ? dict.editProductButton : dict.addProductButton}
            </h3>

            <label className="flex flex-col gap-1 text-xs font-semibold sm:col-span-2">
              Product Name
              <input
                {...form.register('name')}
                className="min-h-10 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
              {form.formState.errors.name && (
                <span className="text-xs" style={{ color: colors.danger }}>
                  {form.formState.errors.name.message}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold sm:col-span-2">
              Aliases (Marathi / Hindi / English, comma-separated)
              <input
                {...form.register('aliases')}
                placeholder="तांदूळ, चावल, rice"
                className="min-h-10 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold">
              Category
              <select
                {...form.register('category')}
                className="min-h-10 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {dict.categories[c]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold">
              Base Unit
              <select
                {...form.register('baseUnit')}
                className="min-h-10 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              >
                {UNIT_CODES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold">
              {dict.purchaseCostLabel} (₹)
              <input
                type="number"
                step="0.01"
                {...form.register('purchaseCostInr')}
                className="min-h-10 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold">
              {dict.sellingPriceLabel} (₹)
              <input
                type="number"
                step="0.01"
                {...form.register('sellingPriceInr')}
                className="min-h-10 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold">
              Stock Quantity
              <input
                type="number"
                step="0.01"
                {...form.register('stockQty')}
                className="min-h-10 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold">
              Reorder Alert Level
              <input
                type="number"
                step="1"
                {...form.register('reorderPoint')}
                className="min-h-10 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
            </label>

            <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
              <button
                type="button"
                onClick={() => setShowProductForm(false)}
                className="min-h-10 rounded-xl border px-4 text-xs font-semibold"
                style={{ borderColor: colors.border }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={form.formState.isSubmitting}
                className="min-h-10 rounded-xl px-5 text-xs font-bold"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                {form.formState.isSubmitting ? dict.loadingLabel : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustTarget && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
        >
          <div
            className="flex w-full max-w-md flex-col gap-3 rounded-2xl border p-5 shadow-xl"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <h3 className="text-base font-bold">Adjust Stock — {adjustTarget.name}</h3>
            <p className="text-xs" style={{ color: colors.textSecondary }}>
              Current stock: {adjustTarget.stockQty} {adjustTarget.baseUnit}
            </p>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={adjDirection}
                onChange={(e) =>
                  setAdjDirection(e.target.value as 'adjustment_in' | 'adjustment_out')
                }
                className="min-h-10 rounded-xl border px-2.5 text-xs"
                style={{ borderColor: colors.border }}
              >
                <option value="adjustment_in">Add Stock (+)</option>
                <option value="adjustment_out">Deduct / Wastage (-)</option>
              </select>
              <input
                type="number"
                step="0.01"
                value={adjQty}
                onChange={(e) => setAdjQty(e.target.value)}
                className="min-h-10 rounded-xl border px-3 text-xs"
                style={{ borderColor: colors.border }}
              />
              <select
                value={adjUnit}
                onChange={(e) => setAdjUnit(e.target.value as UnitCode)}
                className="min-h-10 rounded-xl border px-2.5 text-xs"
                style={{ borderColor: colors.border }}
              >
                {UNIT_CODES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex flex-col gap-1 text-xs font-semibold">
              Reason (required, minimum 3 characters)
              <input
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Morning wholesale sack restock"
                className="min-h-10 rounded-xl border px-3 text-xs"
                style={{ borderColor: colors.border }}
              />
              {adjReason.trim().length > 0 && adjReason.trim().length < 3 && (
                <span style={{ color: colors.warning }}>
                  Enter at least {3 - adjReason.trim().length} more character(s).
                </span>
              )}
            </label>

            {!adjConfirmStep ? (
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="min-h-10 rounded-xl border px-4 text-xs font-semibold"
                  style={{ borderColor: colors.border }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={adjReason.trim().length < 3 || Number(adjQty) <= 0}
                  onClick={() => setAdjConfirmStep(true)}
                  className="min-h-10 rounded-xl px-4 text-xs font-bold disabled:opacity-50"
                  style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
                >
                  Review Adjustment
                </button>
              </div>
            ) : (
              <div
                className="flex flex-col gap-2 rounded-xl border p-3"
                style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}
              >
                <p className="text-xs font-bold">
                  Confirm {adjDirection}: {adjQty} {adjUnit} ({adjReason.trim()})
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleConfirmAdjustment()}
                    className="min-h-10 flex-1 rounded-xl text-xs font-bold"
                    style={{ backgroundColor: colors.success, color: '#FFFFFF' }}
                  >
                    {dict.adjustStockButton}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjConfirmStep(false)}
                    className="min-h-10 rounded-xl border px-3 text-xs font-semibold"
                    style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                  >
                    Back
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Movement History Modal */}
      {historyProduct && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
        >
          <div
            className="flex max-h-[80vh] w-full max-w-lg flex-col gap-3 rounded-2xl border p-5 shadow-xl"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Stock History — {historyProduct.name}</h3>
              <button
                type="button"
                onClick={() => setHistoryProduct(null)}
                className="rounded-lg border px-2.5 py-1 text-xs font-semibold"
                style={{ borderColor: colors.border }}
              >
                Close
              </button>
            </div>
            <div className="flex flex-col gap-2 overflow-y-auto">
              {loadingHistory ? (
                <p className="text-sm">{dict.loadingLabel}</p>
              ) : movements.length === 0 ? (
                <p className="text-sm" style={{ color: colors.textSecondary }}>
                  No stock movements recorded yet.
                </p>
              ) : (
                movements.map((m) => (
                  <div
                    key={m.id}
                    className="flex justify-between rounded-xl border p-3 text-xs"
                    style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
                  >
                    <div>
                      <p className="font-bold uppercase">{m.movementType}</p>
                      <p style={{ color: colors.textSecondary }}>{m.reason}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">
                        {m.baseQuantityDelta >= 0 ? `+${m.baseQuantityDelta}` : m.baseQuantityDelta}{' '}
                        {m.baseUnit}
                      </p>
                      <p style={{ color: colors.textSecondary }}>{m.occurredAt.slice(0, 10)}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
