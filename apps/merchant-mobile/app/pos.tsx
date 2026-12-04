import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import {
  createIdempotencyKey,
  createMemoryStorageAdapter,
  enqueueOfflineSaleDraft,
  loadOfflineDrafts,
  syncOfflineSaleDrafts,
} from '@dukaan-niti/api-client';
import {
  PAYMENT_METHODS,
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
  type Sale,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../src/lib/firebase';

const mobileDraftStorage = createMemoryStorageAdapter();

interface CartItem {
  product: Product;
  quantity: number;
}

export default function PosScreen() {
  const { language, context, refreshContext } = useMerchantSession();
  const dict = getDictionary(language);
  const business = context?.activeBusiness;

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [discountInr, setDiscountInr] = useState('0');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ sale: Sale; invoice: Invoice } | null>(null);
  const [drafts, setDrafts] = useState<OfflineSaleDraft[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadPos = useCallback(async () => {
    if (!business) return;
    try {
      const { api } = getMobileFirebase();
      const [prodRes, custRows] = await Promise.all([
        api.listProducts({
          businessId: business.id,
          search: search.trim() || undefined,
          lowStockOnly: false,
          limit: 30,
        }),
        api.listCustomers({ businessId: business.id, limit: 40 }),
      ]);
      setProducts(prodRes.items);
      setCustomers(custRows);
      setDrafts(loadOfflineDrafts(mobileDraftStorage, business.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load POS.');
    }
  }, [business, search]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) await loadPos();
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadPos]);

  if (!business) return null;

  function addItem(product: Product) {
    setReviewing(false);
    setCart((prev) => {
      const found = prev.find((i) => i.product.id === product.id);
      if (found) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: Number((i.quantity + 1).toFixed(3)) } : i,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }

  function computePreview() {
    if (cart.length === 0) return null;
    try {
      const lines = cart.map((c) => {
        const baseQty = resolveProductBaseQuantity(c.product, c.quantity, c.product.baseUnit);
        return computeSaleLineAmounts({
          baseQuantity: baseQty,
          unitPriceMinor: c.product.sellingPriceMinor,
          purchaseCostMinor: c.product.purchaseCostMinor,
          taxRateBps: c.product.taxRateBps,
        });
      });
      const discountMinor = rupeesToPaise(Number(discountInr) || 0);
      const total =
        lines.reduce((acc, l) => acc + l.lineSubtotalMinor + l.lineTaxMinor, 0) - discountMinor;
      const tenders = [{ method, amountMinor: Math.max(0, total) }];
      const financials = computeSaleFinancials(lines, discountMinor, tenders);
      return { financials, tenders };
    } catch {
      return null;
    }
  }

  const preview = computePreview();

  async function handleConfirmPost() {
    if (!business || !preview) return;
    setBusy(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      const res = await api.createSale({
        businessId: business.id,
        customerId: selectedCustomerId || undefined,
        items: cart.map((c) => ({
          productId: c.product.id,
          quantity: c.quantity,
          unit: c.product.baseUnit,
        })),
        discountMinor: preview.financials.discountMinor,
        tenders: preview.tenders,
        idempotencyKey: createIdempotencyKey('mob_sale'),
      });
      setReceipt(res);
      setCart([]);
      setReviewing(false);
      await loadPos();
      await refreshContext(business.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post sale.');
    } finally {
      setBusy(false);
    }
  }

  function handleSaveDraft() {
    if (!business || !preview) return;
    const customer = customers.find((c) => c.id === selectedCustomerId);
    const next = enqueueOfflineSaleDraft(mobileDraftStorage, {
      draftId: createIdempotencyKey('mob_draft'),
      businessId: business.id,
      idempotencyKey: createIdempotencyKey('mob_off'),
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
    setDrafts(next);
    setCart([]);
    setReviewing(false);
  }

  async function handleSync() {
    if (!business) return;
    const { api } = getMobileFirebase();
    const res = await syncOfflineSaleDrafts(mobileDraftStorage, business.id, async (d) => {
      await api.createSale({
        businessId: d.businessId,
        customerId: d.customerId,
        items: d.items.map((i) => ({ productId: i.productId, quantity: i.quantity, unit: i.unit })),
        discountMinor: d.discountMinor,
        tenders: d.tenders,
        idempotencyKey: d.idempotencyKey,
      });
    });
    setDrafts(res.remainingDrafts);
    await loadPos();
    await refreshContext(business.id);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: true, title: dict.posTitle }} />
      <ScrollView contentContainerStyle={styles.container}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={dict.searchProductsPlaceholder}
          style={styles.input}
        />

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.chipRow}>
          {products.map((p) => (
            <Pressable
              key={p.id}
              disabled={p.stockQty <= 0}
              onPress={() => addItem(p)}
              style={[styles.prodBtn, p.stockQty <= 0 && styles.disabled]}
            >
              <Text style={styles.prodTitle}>{p.name}</Text>
              <Text style={styles.metaText}>
                {formatInr(p.sellingPriceMinor)} · {p.stockQty} {p.baseUnit}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Cart ({cart.length})</Text>
          {cart.length === 0 ? (
            <Text style={styles.metaText}>{dict.cartEmpty}</Text>
          ) : (
            <>
              {cart.map((c) => (
                <View key={c.product.id} style={styles.rowBetween}>
                  <Text style={styles.prodTitle}>
                    {c.product.name} ({c.quantity} {c.product.baseUnit})
                  </Text>
                  <View style={styles.qtyActions}>
                    <Pressable
                      onPress={() =>
                        setCart((prev) =>
                          prev
                            .map((i) =>
                              i.product.id === c.product.id
                                ? { ...i, quantity: i.quantity - 1 }
                                : i,
                            )
                            .filter((i) => i.quantity > 0),
                        )
                      }
                      style={styles.qtyBtn}
                    >
                      <Text>-</Text>
                    </Pressable>
                    <Pressable onPress={() => addItem(c.product)} style={styles.qtyBtn}>
                      <Text>+</Text>
                    </Pressable>
                  </View>
                </View>
              ))}

              <Text style={styles.metaText}>Customer (optional unless Credit):</Text>
              <View style={styles.chipRow}>
                {customers.map((cust) => {
                  const active = cust.id === selectedCustomerId;
                  return (
                    <Pressable
                      key={cust.id}
                      onPress={() => setSelectedCustomerId(active ? '' : cust.id)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {cust.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={discountInr}
                onChangeText={setDiscountInr}
                keyboardType="decimal-pad"
                placeholder={dict.discountLabel}
                style={styles.input}
              />

              <View style={styles.chipRow}>
                {PAYMENT_METHODS.map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => {
                      setReviewing(false);
                      setMethod(m);
                    }}
                    style={[styles.chip, method === m && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, method === m && styles.chipTextActive]}>
                      {m.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {preview && (
                <Text style={styles.totalText}>
                  {dict.grandTotalLabel}: {formatInr(preview.financials.grandTotalMinor)}
                </Text>
              )}

              {!reviewing ? (
                <Pressable
                  disabled={!preview}
                  onPress={() => setReviewing(true)}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryText}>{dict.reviewAndConfirmSale}</Text>
                </Pressable>
              ) : (
                <Pressable
                  disabled={busy}
                  onPress={() => void handleConfirmPost()}
                  style={styles.confirmButton}
                >
                  {busy ? (
                    <ActivityIndicator color={colors.textOnBrand} />
                  ) : (
                    <Text style={styles.primaryText}>{dict.postSaleButton}</Text>
                  )}
                </Pressable>
              )}

              <Pressable onPress={handleSaveDraft} style={styles.secondaryBtn}>
                <Text style={styles.secondaryText}>{dict.saveOfflineDraftButton}</Text>
              </Pressable>
            </>
          )}
        </View>

        {receipt && (
          <View style={styles.receiptBox}>
            <Text style={styles.cardTitle}>
              {dict.receiptTitle}: {receipt.invoice.receiptNumber}
            </Text>
            <Text style={styles.metaText}>
              {dict.grandTotalLabel}: {formatInr(receipt.sale.grandTotalMinor)}
            </Text>
          </View>
        )}

        {drafts.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {dict.offlineQueueTitle} ({drafts.length})
            </Text>
            <Pressable onPress={() => void handleSync()} style={styles.primaryButton}>
              <Text style={styles.primaryText}>{dict.syncNowButton}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  container: { padding: spacing.md, gap: spacing.md },
  input: {
    minHeight: touchTargets.minimumDp,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    color: colors.textPrimary,
  },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  errorText: { color: colors.danger, fontSize: typography.captionSize },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  prodBtn: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    minHeight: touchTargets.minimumDp,
  },
  disabled: { opacity: 0.45 },
  prodTitle: { color: colors.textPrimary, fontWeight: '600', fontSize: typography.bodySize },
  metaText: { color: colors.textSecondary, fontSize: typography.captionSize },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardTitle: { color: colors.textPrimary, fontSize: typography.titleSize, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  qtyActions: { flexDirection: 'row', gap: spacing.xs },
  qtyBtn: {
    minWidth: 40,
    minHeight: 40,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chip: {
    minHeight: touchTargets.compactDp,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { color: colors.textPrimary, fontSize: typography.captionSize, fontWeight: '600' },
  chipTextActive: { color: colors.textOnBrand },
  totalText: { color: colors.textPrimary, fontSize: typography.headingSize, fontWeight: '700' },
  primaryButton: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmButton: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.success,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryText: { color: colors.textOnBrand, fontWeight: '700' },
  secondaryBtn: {
    minHeight: touchTargets.compactDp,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryText: { color: colors.textPrimary, fontWeight: '600' },
  receiptBox: {
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
});
