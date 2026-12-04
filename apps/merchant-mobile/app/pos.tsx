import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Stack } from 'expo-router';
import { createIdempotencyKey, formatUserFriendlyError } from '@dukaan-niti/api-client';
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
  type Product,
  type Sale,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../src/lib/firebase';
import {
  enqueueMobileOfflineSaleDraft,
  loadMobileOfflineDrafts,
  syncMobileOfflineSaleDrafts,
} from '../src/lib/offlineStorage';
import { usePosStore } from '../src/store/posStore';

export default function PosScreen() {
  const { language, context, refreshContext } = useMerchantSession();
  const dict = getDictionary(language);
  const business = context?.activeBusiness;

  const {
    cart,
    selectedCustomerId,
    discountInr,
    method,
    addItem,
    decrementItem,
    setSelectedCustomerId,
    setDiscountInr,
    setMethod,
    clearCart,
  } = usePosStore();

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ sale: Sale; invoice: Invoice } | null>(null);
  const [drafts, setDrafts] = useState<OfflineSaleDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const loadPos = useCallback(async () => {
    if (!business) return;
    try {
      const { api } = getMobileFirebase();
      const [prodRes, custRows, storedDrafts] = await Promise.all([
        api.listProducts({
          businessId: business.id,
          search: search.trim() || undefined,
          lowStockOnly: false,
          limit: 30,
        }),
        api.listCustomers({ businessId: business.id, limit: 40 }),
        loadMobileOfflineDrafts(business.id),
      ]);
      setProducts(prodRes.items);
      setCustomers(custRows);
      setDrafts(storedDrafts);
    } catch (err) {
      setError(formatUserFriendlyError(err));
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

  async function handleOpenBarcodeScanner() {
    setError(null);
    if (!cameraPermission?.granted) {
      const perm = await requestCameraPermission();
      if (!perm.granted) {
        setError('Camera permission is required to scan product barcodes.');
        return;
      }
    }
    setScannerOpen(true);
  }

  function handleBarcodeScanned(code: string) {
    const clean = code.trim().toLowerCase();
    const found = products.find(
      (p) => p.barcode?.toLowerCase() === clean || p.normalizedName === clean,
    );
    setScannerOpen(false);
    if (found) {
      addItem(found);
      setFeedback(`Added ${found.name} via barcode.`);
    } else {
      setError(`No catalog item matched barcode "${code}".`);
    }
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
      const discountMinor = rupeesToPaise(Math.max(0, Number(discountInr) || 0));
      const subtotalMinor = lines.reduce((acc, l) => acc + l.lineSubtotalMinor, 0);
      const taxMinor = lines.reduce((acc, l) => acc + l.lineTaxMinor, 0);
      const total = Math.max(0, subtotalMinor + taxMinor - discountMinor);
      const tenders = [{ method, amountMinor: total }];
      const financials = computeSaleFinancials(lines, discountMinor, tenders);
      return { financials, tenders, subtotalMinor, taxMinor };
    } catch {
      return null;
    }
  }

  const preview = computePreview();

  async function handleConfirmPost() {
    if (!business || !preview) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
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
      clearCart();
      setReviewing(false);
      setFeedback(`Posted ${res.invoice.receiptNumber}`);
      await loadPos();
      await refreshContext(business.id);
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveDraft() {
    if (!business || !preview) return;
    const customer = customers.find((c) => c.id === selectedCustomerId);
    const next = await enqueueMobileOfflineSaleDraft({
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
    clearCart();
    setReviewing(false);
    setFeedback('Saved offline draft to device storage.');
  }

  async function handleSync() {
    if (!business) return;
    setError(null);
    try {
      const { api } = getMobileFirebase();
      const res = await syncMobileOfflineSaleDrafts(business.id, async (d) => {
        await api.createSale({
          businessId: d.businessId,
          customerId: d.customerId,
          items: d.items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            unit: i.unit,
          })),
          discountMinor: d.discountMinor,
          tenders: d.tenders,
          idempotencyKey: d.idempotencyKey,
        });
      });
      setDrafts(res.remainingDrafts);
      setFeedback(`Synced ${res.syncedCount} offline draft(s).`);
      await loadPos();
      await refreshContext(business.id);
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: true, title: dict.posTitle }} />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.searchRow}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={dict.searchProductsPlaceholder}
            style={[styles.input, { flex: 1 }]}
          />
          <Pressable onPress={() => void handleOpenBarcodeScanner()} style={styles.scanBarcodeBtn}>
            <Text style={styles.primaryText}>Scan</Text>
          </Pressable>
        </View>

        {feedback && (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{feedback}</Text>
          </View>
        )}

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
              onPress={() => {
                setReviewing(false);
                addItem(p);
              }}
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
                      onPress={() => {
                        setReviewing(false);
                        decrementItem(c.product.id);
                      }}
                      style={styles.qtyBtn}
                    >
                      <Text>-</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setReviewing(false);
                        addItem(c.product);
                      }}
                      style={styles.qtyBtn}
                    >
                      <Text>+</Text>
                    </Pressable>
                  </View>
                </View>
              ))}

              <Text style={styles.metaText}>{dict.customersTitle} (optional unless Credit):</Text>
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
                <View style={styles.totalsBox}>
                  <Text style={styles.metaText}>
                    {dict.subtotalLabel}: {formatInr(preview.subtotalMinor)} · {dict.gstTaxLabel}:{' '}
                    {formatInr(preview.taxMinor)}
                  </Text>
                  <Text style={styles.totalText}>
                    {dict.grandTotalLabel}: {formatInr(preview.financials.grandTotalMinor)}
                  </Text>
                </View>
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

              <Pressable onPress={() => void handleSaveDraft()} style={styles.secondaryBtn}>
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

      <Modal
        visible={scannerOpen}
        animationType="slide"
        onRequestClose={() => setScannerOpen(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{
              barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'qr'],
            }}
            onBarcodeScanned={(res) => {
              if (res?.data) {
                handleBarcodeScanned(res.data);
              }
            }}
          />
          <Pressable
            onPress={() => setScannerOpen(false)}
            style={{
              margin: spacing.md,
              minHeight: touchTargets.minimumDp,
              borderRadius: radii.md,
              backgroundColor: colors.danger,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Text style={styles.primaryText}>Close Scanner</Text>
          </Pressable>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  container: { padding: spacing.md, gap: spacing.md },
  searchRow: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  scanBarcodeBtn: {
    minHeight: touchTargets.minimumDp,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    minHeight: touchTargets.minimumDp,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    color: colors.textPrimary,
  },
  successBox: {
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  successText: { color: colors.success, fontSize: typography.captionSize, fontWeight: '700' },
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
    backgroundColor: colors.surfaceSubtle,
  },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { color: colors.textPrimary, fontSize: typography.captionSize, fontWeight: '600' },
  chipTextActive: { color: colors.textOnBrand },
  totalsBox: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: 4,
  },
  totalText: { fontSize: typography.headingSize, fontWeight: '700', color: colors.brandPrimary },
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
    minHeight: touchTargets.minimumDp,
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
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.xxs,
  },
});
