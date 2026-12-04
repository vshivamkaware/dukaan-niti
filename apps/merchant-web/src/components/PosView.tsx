'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  createIdempotencyKey,
  enqueueOfflineSaleDraft,
  formatUserFriendlyError,
  loadOfflineDrafts,
  syncOfflineSaleDrafts,
} from '@dukaan-niti/api-client';
import {
  PRODUCT_CATEGORIES,
  computeSaleFinancials,
  computeSaleLineAmounts,
  formatInr,
  resolveProductBaseQuantity,
  rupeesToPaise,
  type Customer,
  type Invoice,
  type OfflineSaleDraft,
  type PaymentMethod,
  type Product,
  type ProductCategory,
  type Sale,
  type SupportedLanguage,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

interface PosViewProps {
  language: SupportedLanguage;
  businessId: string;
  onSalePosted: () => Promise<void>;
}

interface CartRow {
  product: Product;
  quantity: number;
}

function getBrowserStorage() {
  if (typeof window === 'undefined') {
    return {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    };
  }
  return window.localStorage;
}

export function PosView({ language, businessId, onSalePosted }: PosViewProps) {
  const dict = getDictionary(language);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineSaleDraft[]>([]);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | ''>('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState<CartRow[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [splitCreditMode, setSplitCreditMode] = useState(false);
  const [cashSplitInr, setCashSplitInr] = useState('0');
  const [discountInr, setDiscountInr] = useState('0');

  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<{ sale: Sale; invoice: Invoice } | null>(null);
  const [reverseTarget, setReverseTarget] = useState<Sale | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      const [prodRes, custRows, saleRows] = await Promise.all([
        api.listProducts({
          businessId,
          search: search.trim() || undefined,
          category: categoryFilter || undefined,
          lowStockOnly: false,
          limit: 100,
        }),
        api.listCustomers({ businessId, limit: 50 }),
        api.listSales({ businessId, limit: 15 }),
      ]);
      setProducts(prodRes.items);
      setCustomers(custRows);
      setRecentSales(saleRows);
      setOfflineDrafts(loadOfflineDrafts(getBrowserStorage(), businessId));
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [businessId, categoryFilter, search]);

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

  function addToCart(product: Product) {
    setError(null);
    setReviewing(false);
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: Number((c.quantity + 1).toFixed(3)) } : c,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }

  function updateQty(productId: string, qty: number) {
    setReviewing(false);
    if (qty <= 0 || !Number.isFinite(qty)) {
      setCart((prev) => prev.filter((c) => c.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((c) =>
        c.product.id === productId ? { ...c, quantity: Number(qty.toFixed(3)) } : c,
      ),
    );
  }

  function handleBarcodeMatch() {
    const code = barcodeInput.trim().toLowerCase();
    if (!code) return;
    const match = products.find(
      (p) => p.barcode?.toLowerCase() === code || p.normalizedName === code,
    );
    if (match) {
      addToCart(match);
      setBarcodeInput('');
      setFeedback(`Added ${match.name} via barcode.`);
    } else {
      setError(`No catalog item found with barcode "${barcodeInput.trim()}".`);
    }
  }

  const preview = useMemo(() => {
    if (cart.length === 0) return null;
    try {
      const lineAmounts = cart.map((c) => {
        const baseQty = resolveProductBaseQuantity(c.product, c.quantity, c.product.baseUnit);
        return computeSaleLineAmounts({
          baseQuantity: baseQty,
          unitPriceMinor: c.product.sellingPriceMinor,
          purchaseCostMinor: c.product.purchaseCostMinor,
          taxRateBps: c.product.taxRateBps,
        });
      });
      const discountMinor = rupeesToPaise(Math.max(0, Number(discountInr) || 0));
      const subtotalMinor = lineAmounts.reduce((acc, l) => acc + l.lineSubtotalMinor, 0);
      const taxMinor = lineAmounts.reduce((acc, l) => acc + l.lineTaxMinor, 0);
      const roughTotal = Math.max(0, subtotalMinor + taxMinor - discountMinor);

      const tenders = splitCreditMode
        ? [
            ...(rupeesToPaise(Number(cashSplitInr) || 0) > 0
              ? [{ method: 'cash' as const, amountMinor: rupeesToPaise(Number(cashSplitInr) || 0) }]
              : []),
            ...(roughTotal - rupeesToPaise(Number(cashSplitInr) || 0) > 0
              ? [
                  {
                    method: 'credit' as const,
                    amountMinor: roughTotal - rupeesToPaise(Number(cashSplitInr) || 0),
                  },
                ]
              : []),
          ]
        : [{ method: paymentMethod, amountMinor: roughTotal }];

      const financials = computeSaleFinancials(lineAmounts, discountMinor, tenders);
      return { financials, tenders, subtotalMinor, taxMinor };
    } catch {
      return null;
    }
  }, [cart, discountInr, splitCreditMode, cashSplitInr, paymentMethod]);

  async function handleConfirmPostSale() {
    if (!preview || cart.length === 0) return;
    if ((splitCreditMode || paymentMethod === 'credit') && !selectedCustomerId) {
      setError('Select a Khata customer for credit / udhar tender.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setFeedback(null);
    const idempotencyKey = createIdempotencyKey('web_sale');

    try {
      const { api } = getWebFirebase();
      const res = await api.createSale({
        businessId,
        customerId: selectedCustomerId || undefined,
        items: cart.map((c) => ({
          productId: c.product.id,
          quantity: c.quantity,
          unit: c.product.baseUnit,
        })),
        discountMinor: preview.financials.discountMinor,
        tenders: preview.tenders,
        idempotencyKey,
      });
      setLastReceipt(res);
      setCart([]);
      setReviewing(false);
      setDiscountInr('0');
      setFeedback(`Posted sale ${res.sale.receiptNumber}`);
      await loadData();
      await onSalePosted();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  }

  function handleSaveOfflineDraft() {
    if (!preview || cart.length === 0) return;
    const customer = customers.find((c) => c.id === selectedCustomerId);
    const next = enqueueOfflineSaleDraft(getBrowserStorage(), {
      draftId: createIdempotencyKey('draft'),
      businessId,
      idempotencyKey: createIdempotencyKey('off_sale'),
      customerId: customer?.id,
      customerName: customer?.name,
      items: cart.map((c) => ({
        productId: c.product.id,
        productName: c.product.name,
        quantity: c.quantity,
        unit: c.product.baseUnit,
        displayPriceMinor: c.product.sellingPriceMinor,
      })),
      discountMinor: preview.financials.discountMinor,
      tenders: preview.tenders,
      createdAt: new Date().toISOString(),
      syncStatus: 'unsynced',
    });
    setOfflineDrafts(next);
    setCart([]);
    setReviewing(false);
    setFeedback('Saved unsynced offline draft on this device.');
  }

  async function handleSyncDrafts() {
    setError(null);
    try {
      const { api } = getWebFirebase();
      const res = await syncOfflineSaleDrafts(getBrowserStorage(), businessId, async (draft) => {
        await api.createSale({
          businessId: draft.businessId,
          customerId: draft.customerId,
          items: draft.items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            unit: i.unit,
          })),
          discountMinor: draft.discountMinor,
          tenders: draft.tenders,
          idempotencyKey: draft.idempotencyKey,
        });
      });
      setOfflineDrafts(res.remainingDrafts);
      setFeedback(`Synced ${res.syncedCount} offline draft(s).`);
      await loadData();
      await onSalePosted();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  }

  async function handleReverseSale() {
    if (!reverseTarget) return;
    setError(null);
    try {
      const { api } = getWebFirebase();
      await api.reverseSale({
        businessId,
        saleId: reverseTarget.id,
        reason: reverseReason.trim(),
        idempotencyKey: createIdempotencyKey('web_rev'),
      });
      setReverseTarget(null);
      setReverseReason('');
      setFeedback('Sale reversed and stock/khata updated.');
      await loadData();
      await onSalePosted();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">{dict.posTitle}</h2>
          <p className="text-xs" style={{ color: colors.textSecondary }}>
            Fast two-pane counter billing with GST calculation, Khata credit & offline draft sync
          </p>
        </div>
        {offlineDrafts.length > 0 && (
          <button
            type="button"
            onClick={() => void handleSyncDrafts()}
            className="flex min-h-10 items-center gap-2 rounded-xl border px-3.5 text-xs font-bold"
            style={{
              backgroundColor: colors.warningSoft,
              borderColor: colors.warning,
              color: colors.textPrimary,
            }}
          >
            <WifiOff className="h-3.5 w-3.5" style={{ color: colors.warning }} />
            Sync {offlineDrafts.length} Offline Draft(s)
          </button>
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

      {/* 2-Column POS Cash Register */}
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left Catalog Pane (60%) */}
        <section
          className="flex min-w-0 flex-col gap-4 rounded-2xl border p-4 lg:col-span-7"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3 h-4 w-4"
                style={{ color: colors.textSecondary }}
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item / alias (e.g. तांदूळ, rice)..."
                aria-label="Search catalog items"
                className="min-h-11 w-full rounded-xl border pl-9 pr-3 text-sm"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              />
            </label>

            <div className="flex gap-1.5">
              <input
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleBarcodeMatch();
                  }
                }}
                placeholder="Scan barcode..."
                aria-label="Barcode input"
                className="min-h-11 min-w-0 flex-1 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              />
              <button
                type="button"
                onClick={handleBarcodeMatch}
                className="min-h-11 rounded-xl border px-3 text-xs font-semibold"
                style={{ borderColor: colors.border }}
              >
                Add
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('')}
              className="rounded-lg border px-2.5 py-1 text-xs font-semibold"
              style={{
                backgroundColor: categoryFilter === '' ? colors.brandPrimary : colors.surfaceSubtle,
                color: categoryFilter === '' ? colors.textOnBrand : colors.textSecondary,
                borderColor: categoryFilter === '' ? colors.brandPrimary : colors.border,
              }}
            >
              All
            </button>
            {PRODUCT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className="rounded-lg border px-2.5 py-1 text-xs font-semibold"
                style={{
                  backgroundColor:
                    categoryFilter === cat ? colors.brandPrimary : colors.surfaceSubtle,
                  color: categoryFilter === cat ? colors.textOnBrand : colors.textSecondary,
                  borderColor: categoryFilter === cat ? colors.brandPrimary : colors.border,
                }}
              >
                {dict.categories[cat]}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="py-6 text-center text-sm" style={{ color: colors.textSecondary }}>
              {dict.loadingLabel}
            </p>
          ) : products.length === 0 ? (
            <p className="py-6 text-center text-sm" style={{ color: colors.textSecondary }}>
              No matching products in catalog.
            </p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {products.map((p) => {
                const inCart = cart.find((c) => c.product.id === p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addToCart(p)}
                    className="flex min-h-20 flex-col justify-between rounded-xl border p-3 text-left transition-colors hover:border-indigo-400"
                    style={{
                      backgroundColor: inCart ? colors.brandSoft : colors.surfaceSubtle,
                      borderColor: inCart ? colors.brandPrimary : colors.border,
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-bold leading-snug">{p.name}</span>
                      {inCart && (
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: colors.brandPrimary,
                            color: colors.textOnBrand,
                          }}
                        >
                          {inCart.quantity}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="font-bold" style={{ color: colors.brandPrimary }}>
                        {formatInr(p.sellingPriceMinor)}/{p.baseUnit}
                      </span>
                      <span
                        style={{
                          color:
                            p.stockQty <= p.reorderPoint ? colors.warning : colors.textSecondary,
                        }}
                      >
                        {p.stockQty} {p.baseUnit} left
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Sticky Cart & Payment Pane (40%) */}
        <section
          className="flex min-w-0 flex-col gap-3 rounded-2xl border p-4 lg:sticky lg:top-20 lg:col-span-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div
            className="flex items-center justify-between border-b pb-2.5"
            style={{ borderColor: colors.border }}
          >
            <h3 className="flex items-center gap-2 text-base font-bold">
              <ShoppingCart className="h-4 w-4" style={{ color: colors.brandPrimary }} />
              {dict.newSaleButton} ({cart.length})
            </h3>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  setReviewing(false);
                }}
                className="text-xs font-semibold"
                style={{ color: colors.danger }}
              >
                Clear Cart
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <div className="py-8 text-center text-sm" style={{ color: colors.textSecondary }}>
              Tap items on the left or scan a barcode to start a bill.
            </div>
          ) : (
            <div className="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1">
              {cart.map((c) => (
                <div
                  key={c.product.id}
                  className="flex items-center justify-between gap-2 rounded-xl border p-2.5"
                  style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold">{c.product.name}</p>
                    <p className="text-[11px]" style={{ color: colors.textSecondary }}>
                      {formatInr(c.product.sellingPriceMinor)} × {c.quantity} {c.product.baseUnit}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Decrease quantity for ${c.product.name}`}
                      onClick={() => updateQty(c.product.id, c.quantity - 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border"
                      style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      aria-label={`Quantity for ${c.product.name}`}
                      value={c.quantity}
                      onChange={(e) => updateQty(c.product.id, Number(e.target.value))}
                      className="h-8 w-14 rounded-lg border px-1 text-center text-xs font-semibold"
                      style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                    />
                    <button
                      type="button"
                      aria-label={`Increase quantity for ${c.product.name}`}
                      onClick={() => updateQty(c.product.id, c.quantity + 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border"
                      style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${c.product.name}`}
                      onClick={() => updateQty(c.product.id, 0)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg"
                      style={{ color: colors.danger }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Customer, Payment & Discount Controls */}
          <div
            className="flex flex-col gap-2.5 border-t pt-3"
            style={{ borderColor: colors.border }}
          >
            <label className="flex flex-col gap-1 text-xs font-semibold">
              {dict.customersTitle}
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="min-h-10 w-full rounded-xl border px-3 text-xs"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              >
                <option value="">Walk-in Customer</option>
                {customers.map((cust) => (
                  <option key={cust.id} value={cust.id}>
                    {cust.name} (Due {formatInr(cust.balanceProjectionMinor)})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-xs font-semibold">
                Payment Mode
                <select
                  value={splitCreditMode ? 'split' : paymentMethod}
                  onChange={(e) => {
                    if (e.target.value === 'split') {
                      setSplitCreditMode(true);
                    } else {
                      setSplitCreditMode(false);
                      setPaymentMethod(e.target.value as PaymentMethod);
                    }
                  }}
                  className="min-h-10 w-full rounded-xl border px-2.5 text-xs"
                  style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                  <option value="credit">Full Khata (Udhar)</option>
                  <option value="split">Split Cash + Khata</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold">
                Discount (₹)
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={discountInr}
                  onChange={(e) => setDiscountInr(e.target.value)}
                  className="min-h-10 w-full rounded-xl border px-3 text-xs"
                  style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
                />
              </label>
            </div>

            {splitCreditMode && (
              <label className="flex flex-col gap-1 text-xs font-semibold">
                Cash Paid Now (₹) — Remainder goes to Customer Khata
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={cashSplitInr}
                  onChange={(e) => setCashSplitInr(e.target.value)}
                  className="min-h-10 w-full rounded-xl border px-3 text-xs"
                  style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
                />
              </label>
            )}
          </div>

          {/* Totals Breakdown */}
          {preview && (
            <div
              className="flex flex-col gap-1 rounded-xl border p-3 text-xs"
              style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
            >
              <div className="flex justify-between">
                <span style={{ color: colors.textSecondary }}>{dict.subtotalLabel}</span>
                <span className="font-semibold">{formatInr(preview.subtotalMinor)}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: colors.textSecondary }}>{dict.gstTaxLabel}</span>
                <span className="font-semibold">{formatInr(preview.taxMinor)}</span>
              </div>
              {preview.financials.discountMinor > 0 && (
                <div className="flex justify-between">
                  <span style={{ color: colors.textSecondary }}>Discount</span>
                  <span style={{ color: colors.success }}>
                    -{formatInr(preview.financials.discountMinor)}
                  </span>
                </div>
              )}
              <div
                className="mt-1 flex justify-between border-t pt-1.5 text-sm font-bold"
                style={{ borderColor: colors.border }}
              >
                <span>Grand Total</span>
                <span style={{ color: colors.brandPrimary }}>
                  {formatInr(preview.financials.grandTotalMinor)}
                </span>
              </div>
              {preview.financials.creditMinor > 0 && (
                <p className="text-[11px] font-semibold" style={{ color: colors.warning }}>
                  Includes {formatInr(preview.financials.creditMinor)} Khata Udhar
                </p>
              )}
            </div>
          )}

          {/* Action Buttons */}
          {!reviewing ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!preview}
                onClick={() => setReviewing(true)}
                className="min-h-11 rounded-xl px-4 text-sm font-bold disabled:opacity-50"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                {dict.reviewAndConfirmSale}
              </button>
              <button
                type="button"
                disabled={!preview}
                onClick={handleSaveOfflineDraft}
                className="min-h-11 rounded-xl border px-3 text-xs font-semibold disabled:opacity-50"
                style={{ borderColor: colors.border, backgroundColor: colors.surface }}
              >
                {dict.saveOfflineDraftButton}
              </button>
            </div>
          ) : (
            <div
              className="flex flex-col gap-2 rounded-xl border p-3"
              style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}
            >
              <p className="text-xs font-bold">
                Confirm & post bill of{' '}
                {preview ? formatInr(preview.financials.grandTotalMinor) : '₹0'}?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmPostSale()}
                  className="min-h-10 flex-1 rounded-xl px-4 text-xs font-bold"
                  style={{ backgroundColor: colors.success, color: '#FFFFFF' }}
                >
                  {submitting ? dict.loadingLabel : dict.postSaleButton}
                </button>
                <button
                  type="button"
                  onClick={() => setReviewing(false)}
                  className="min-h-10 rounded-xl border px-3 text-xs font-semibold"
                  style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                >
                  Back
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Receipt Preview */}
      {lastReceipt && (
        <section
          className="rounded-2xl border p-4"
          style={{ backgroundColor: colors.surface, borderColor: colors.success }}
        >
          <div className="flex items-center justify-between">
            <h3
              className="flex items-center gap-2 text-sm font-bold"
              style={{ color: colors.success }}
            >
              <Printer className="h-4 w-4" />
              Receipt {lastReceipt.invoice.receiptNumber}
            </h3>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg border px-3 py-1 text-xs font-semibold"
              style={{ borderColor: colors.border }}
            >
              Print Invoice
            </button>
          </div>
          <p className="mt-1 text-xs" style={{ color: colors.textSecondary }}>
            {dict.receiptTitle} · Total {formatInr(lastReceipt.invoice.grandTotalMinor)}
          </p>
        </section>
      )}

      {/* Recent Posted Bills + Reversal Modal Trigger */}
      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <h3 className="text-base font-bold">Recent POS Bills</h3>
        {recentSales.length === 0 ? (
          <p className="mt-2 text-sm" style={{ color: colors.textSecondary }}>
            No POS sales recorded yet.
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-2">
            {recentSales.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              >
                <div>
                  <p className="font-semibold">
                    {s.receiptNumber} ·{' '}
                    <span
                      style={{ color: s.status === 'reversed' ? colors.danger : colors.success }}
                    >
                      {s.status.toUpperCase()}
                    </span>
                  </p>
                  <p className="text-xs" style={{ color: colors.textSecondary }}>
                    {s.items.map((i) => `${i.productName} × ${i.quantity} ${i.unit}`).join(', ')}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold">{formatInr(s.grandTotalMinor)}</span>
                  {s.status === 'posted' && (
                    <button
                      type="button"
                      onClick={() => setReverseTarget(s)}
                      className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
                      style={{ borderColor: colors.danger, color: colors.danger }}
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reverse
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {reverseTarget && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
        >
          <div
            className="flex w-full max-w-md flex-col gap-3 rounded-2xl border p-5 shadow-xl"
            style={{ backgroundColor: colors.surface, borderColor: colors.border }}
          >
            <h3 className="text-base font-bold">
              Reverse Bill {reverseTarget.receiptNumber} ({formatInr(reverseTarget.grandTotalMinor)}
              )
            </h3>
            <p className="text-xs" style={{ color: colors.textSecondary }}>
              Append-only reversal: restores inventory stock and adjusts customer khata balance
              automatically.
            </p>
            <label className="flex flex-col gap-1 text-xs font-semibold">
              Reason (min 3 characters)
              <input
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="Customer returned damaged packet"
                className="min-h-10 rounded-xl border px-3 text-sm"
                style={{ borderColor: colors.border }}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReverseTarget(null);
                  setReverseReason('');
                }}
                className="min-h-10 rounded-xl border px-4 text-xs font-semibold"
                style={{ borderColor: colors.border }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reverseReason.trim().length < 3}
                onClick={() => void handleReverseSale()}
                className="min-h-10 rounded-xl px-4 text-xs font-bold disabled:opacity-50"
                style={{ backgroundColor: colors.danger, color: '#FFFFFF' }}
              >
                Confirm Reversal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
