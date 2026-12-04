'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  createIdempotencyKey,
  enqueueOfflineSaleDraft,
  loadOfflineDrafts,
  syncOfflineSaleDrafts,
  type OfflineStorageAdapter,
} from '@dukaan-niti/api-client';
import {
  PAYMENT_METHODS,
  canReverseSale,
  computeSaleFinancials,
  computeSaleLineAmounts,
  formatInr,
  resolveProductBaseQuantity,
  rupeesToPaise,
  type BusinessMember,
  type Customer,
  type Invoice,
  type OfflineSaleDraft,
  type PaymentMethod,
  type Product,
  type Sale,
  type SupportedLanguage,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

interface PosViewProps {
  language: SupportedLanguage;
  businessId: string;
  membership: BusinessMember;
  onSalePosted: () => Promise<void>;
}

interface CartItem {
  product: Product;
  quantity: number;
}

function getBrowserStorage(): OfflineStorageAdapter {
  return {
    getItem(k) {
      return typeof window !== 'undefined' ? window.localStorage.getItem(k) : null;
    },
    setItem(k, v) {
      if (typeof window !== 'undefined') window.localStorage.setItem(k, v);
    },
  };
}

export function PosView({ language, businessId, membership, onSalePosted }: PosViewProps) {
  const dict = getDictionary(language);
  const canReverse = canReverseSale(membership.role);

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [discountInr, setDiscountInr] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [cashSplitInr, setCashSplitInr] = useState('0');
  const [splitCreditMode, setSplitCreditMode] = useState(false);

  const [reviewing, setReviewing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<{ sale: Sale; invoice: Invoice } | null>(null);
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineSaleDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [reverseTarget, setReverseTarget] = useState<Sale | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const loadData = useCallback(async () => {
    try {
      const { api } = getWebFirebase();
      const [prodRes, custRows, saleRows] = await Promise.all([
        api.listProducts({
          businessId,
          search: search.trim() || undefined,
          lowStockOnly: false,
          limit: 40,
        }),
        api.listCustomers({ businessId, limit: 50 }),
        api.listSales({ businessId, limit: 15 }),
      ]);
      setProducts(prodRes.items);
      setCustomers(custRows);
      setRecentSales(saleRows);
      setOfflineDrafts(loadOfflineDrafts(getBrowserStorage(), businessId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load POS data.');
    }
  }, [businessId, search]);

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
    setCart((prev) => prev.map((c) => (c.product.id === productId ? { ...c, quantity: qty } : c)));
  }

  function computeCartPreview() {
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
      const discountMinor = rupeesToPaise(Number(discountInr) || 0);
      const roughTotal =
        lineAmounts.reduce((acc, l) => acc + l.lineSubtotalMinor + l.lineTaxMinor, 0) -
        discountMinor;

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
        : [{ method: paymentMethod, amountMinor: Math.max(0, roughTotal) }];

      const financials = computeSaleFinancials(lineAmounts, discountMinor, tenders);
      return { financials, tenders };
    } catch {
      return null;
    }
  }

  const preview = computeCartPreview();

  async function handleConfirmPostSale() {
    if (!preview || cart.length === 0) return;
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
      setError(err instanceof Error ? err.message : 'Failed to post sale.');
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
    setFeedback('Saved unsynced offline draft.');
  }

  async function handleSyncDrafts() {
    setError(null);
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
      setFeedback('Sale reversed and stock/ledger updated.');
      await loadData();
      await onSalePosted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reversal failed.');
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <h2 className="text-xl font-bold">{dict.posTitle}</h2>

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
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={dict.searchProductsPlaceholder}
            className="min-h-11 rounded-xl border px-3 text-sm"
            style={{ borderColor: colors.border }}
          />
          <div className="grid gap-2 sm:grid-cols-2">
            {products.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={p.stockQty <= 0}
                onClick={() => addToCart(p)}
                className="min-h-14 rounded-xl border p-3 text-left transition-colors disabled:opacity-50"
                style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
              >
                <p className="font-semibold">{p.name}</p>
                <p className="text-xs" style={{ color: colors.textSecondary }}>
                  {formatInr(p.sellingPriceMinor)} / {p.baseUnit} · Stock: {p.stockQty} {p.baseUnit}
                </p>
              </button>
            ))}
          </div>
        </section>

        <section
          className="flex flex-col gap-4 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <h3 className="font-bold">Cart</h3>
          {cart.length === 0 ? (
            <p className="text-sm" style={{ color: colors.textSecondary }}>
              {dict.cartEmpty}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {cart.map((c) => (
                <div
                  key={c.product.id}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                  style={{ borderColor: colors.border }}
                >
                  <div>
                    <p className="text-sm font-semibold">{c.product.name}</p>
                    <p className="text-xs" style={{ color: colors.textSecondary }}>
                      {formatInr(c.product.sellingPriceMinor)} / {c.product.baseUnit}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={c.quantity}
                      onChange={(e) => updateQty(c.product.id, Number(e.target.value))}
                      className="min-h-10 w-20 rounded-lg border px-2 text-sm"
                      style={{ borderColor: colors.border }}
                    />
                    <span className="text-xs">{c.product.baseUnit}</span>
                  </div>
                </div>
              ))}

              <div className="grid gap-3 pt-2 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs font-medium">
                  Customer (required for Udhar)
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="min-h-11 rounded-xl border px-3 text-sm"
                    style={{ borderColor: colors.border }}
                  >
                    <option value="">Walk-in Customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Bal: {formatInr(c.balanceProjectionMinor)})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs font-medium">
                  {dict.discountLabel}
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={discountInr}
                    onChange={(e) => {
                      setReviewing(false);
                      setDiscountInr(e.target.value);
                    }}
                    className="min-h-11 rounded-xl border px-3 text-sm"
                    style={{ borderColor: colors.border }}
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={splitCreditMode}
                  onChange={(e) => {
                    setReviewing(false);
                    setSplitCreditMode(e.target.checked);
                  }}
                />
                Partial Payment + Credit (Split Tender)
              </label>

              {splitCreditMode ? (
                <label className="flex flex-col gap-1 text-xs font-medium">
                  Cash Paid Now (INR)
                  <input
                    type="number"
                    min="0"
                    value={cashSplitInr}
                    onChange={(e) => {
                      setReviewing(false);
                      setCashSplitInr(e.target.value);
                    }}
                    className="min-h-11 rounded-xl border px-3 text-sm"
                    style={{ borderColor: colors.border }}
                  />
                </label>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {PAYMENT_METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setReviewing(false);
                        setPaymentMethod(m);
                      }}
                      className="min-h-10 rounded-xl border px-3 text-xs font-semibold uppercase"
                      style={{
                        backgroundColor:
                          paymentMethod === m ? colors.brandPrimary : colors.surfaceSubtle,
                        color: paymentMethod === m ? colors.textOnBrand : colors.textPrimary,
                        borderColor: paymentMethod === m ? colors.brandPrimary : colors.border,
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}

              {preview && (
                <div
                  className="rounded-xl border p-3 text-sm"
                  style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
                >
                  <div className="flex justify-between font-bold">
                    <span>{dict.grandTotalLabel}</span>
                    <span>{formatInr(preview.financials.grandTotalMinor)}</span>
                  </div>
                  <p className="mt-1 text-xs" style={{ color: colors.textSecondary }}>
                    Paid: {formatInr(preview.financials.paidMinor)} · Credit:{' '}
                    {formatInr(preview.financials.creditMinor)}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                {!reviewing ? (
                  <button
                    type="button"
                    disabled={!preview}
                    onClick={() => setReviewing(true)}
                    className="min-h-11 flex-1 rounded-xl px-4 text-sm font-semibold disabled:opacity-50"
                    style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
                  >
                    {dict.reviewAndConfirmSale}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleConfirmPostSale()}
                    className="min-h-11 flex-1 rounded-xl px-4 text-sm font-semibold"
                    style={{ backgroundColor: colors.success, color: colors.textOnBrand }}
                  >
                    {submitting ? dict.loadingLabel : dict.postSaleButton}
                  </button>
                )}
                <button
                  type="button"
                  disabled={!preview}
                  onClick={handleSaveOfflineDraft}
                  className="min-h-11 rounded-xl border px-3 text-xs font-semibold"
                  style={{ borderColor: colors.border }}
                >
                  {dict.saveOfflineDraftButton}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {lastReceipt && (
        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: colors.successSoft, borderColor: colors.success }}
        >
          <h3 className="font-bold">
            {dict.receiptTitle}: {lastReceipt.invoice.receiptNumber}
          </h3>
          <p className="mt-1 text-sm">
            Total: <strong>{formatInr(lastReceipt.sale.grandTotalMinor)}</strong> · Paid:{' '}
            {formatInr(lastReceipt.sale.paidMinor)} · Credit:{' '}
            {formatInr(lastReceipt.sale.creditMinor)}
          </p>
        </section>
      )}

      {offlineDrafts.length > 0 && (
        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold">
              {dict.offlineQueueTitle} ({offlineDrafts.length})
            </h3>
            <button
              type="button"
              onClick={() => void handleSyncDrafts()}
              className="min-h-10 rounded-xl px-4 text-xs font-semibold"
              style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
            >
              {dict.syncNowButton}
            </button>
          </div>
          {offlineDrafts.map((d) => (
            <p key={d.draftId} className="mt-1 text-xs">
              Draft {d.draftId} ({d.syncStatus}) {d.lastError ? `— ${d.lastError}` : ''}
            </p>
          ))}
        </section>
      )}

      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <h3 className="font-bold">Recent Sales</h3>
        <div className="mt-3 flex flex-col gap-2">
          {recentSales.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: colors.border }}
            >
              <span>
                <strong>{s.receiptNumber}</strong> · {formatInr(s.grandTotalMinor)} ({s.status})
              </span>
              {canReverse && s.status === 'posted' && (
                <button
                  type="button"
                  onClick={() => setReverseTarget(s)}
                  className="rounded-lg border px-2.5 py-1 font-semibold"
                  style={{ borderColor: colors.danger, color: colors.danger }}
                >
                  {dict.reverseSaleButton}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {reverseTarget && (
        <section
          className="rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.danger }}
        >
          <h3 className="font-bold">
            {dict.reverseSaleButton}: {reverseTarget.receiptNumber}
          </h3>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              placeholder="Reversal reason"
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              className="min-h-11 flex-1 rounded-xl border px-3 text-sm"
              style={{ borderColor: colors.border }}
            />
            <button
              type="button"
              disabled={reverseReason.trim().length < 3}
              onClick={() => void handleReverseSale()}
              className="min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-50"
              style={{ backgroundColor: colors.danger, color: colors.textOnBrand }}
            >
              Confirm Reversal
            </button>
            <button
              type="button"
              onClick={() => setReverseTarget(null)}
              className="min-h-11 rounded-xl border px-4 text-sm"
              style={{ borderColor: colors.border }}
            >
              Cancel
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
