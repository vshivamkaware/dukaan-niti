import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createIdempotencyKey } from '@dukaan-niti/api-client';
import {
  UNIT_CODES,
  canManageInventory,
  formatInr,
  rupeesToPaise,
  type InventoryMovement,
  type Product,
  type UnitCode,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../../src/lib/firebase';

export default function InventoryScreen() {
  const { language, context, refreshContext } = useMerchantSession();
  const dict = getDictionary(language);
  const business = context?.activeBusiness;
  const membership = context?.activeMembership;

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<UnitCode>('kg');
  const [costInr, setCostInr] = useState('0');
  const [sellInr, setSellInr] = useState('0');
  const [stock, setStock] = useState('0');
  const [reorder, setReorder] = useState('5');
  const [busy, setBusy] = useState(false);

  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjDir, setAdjDir] = useState<'adjustment_in' | 'adjustment_out'>('adjustment_in');
  const [adjQty, setAdjQty] = useState('1');
  const [adjUnit, setAdjUnit] = useState<UnitCode>('kg');
  const [adjReason, setAdjReason] = useState('');
  const [adjReview, setAdjReview] = useState(false);

  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);

  const loadProducts = useCallback(async () => {
    if (!business) return;
    setLoading(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      const res = await api.listProducts({
        businessId: business.id,
        search: search.trim() || undefined,
        lowStockOnly,
        limit: 50,
      });
      setProducts(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load inventory.');
    } finally {
      setLoading(false);
    }
  }, [business, search, lowStockOnly]);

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

  if (!business || !membership) return null;
  const canEdit = canManageInventory(membership.role);

  async function handleAddProduct() {
    if (!business) return;
    setBusy(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      await api.upsertProduct({
        businessId: business.id,
        name: name.trim(),
        aliases: [],
        category: 'other',
        baseUnit: unit,
        unitConversions: [],
        purchaseCostMinor: rupeesToPaise(Number(costInr)),
        sellingPriceMinor: rupeesToPaise(Number(sellInr)),
        taxRateBps: 0,
        initialStockQty: Number(stock),
        reorderPoint: Number(reorder),
        trackExpiry: false,
        status: 'active',
        idempotencyKey: createIdempotencyKey('mob_prod'),
      });
      setName('');
      setShowAdd(false);
      await loadProducts();
      await refreshContext(business.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create product.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmAdjust() {
    if (!business || !adjustTarget) return;
    setBusy(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      await api.adjustStock({
        businessId: business.id,
        productId: adjustTarget.id,
        direction: adjDir,
        quantity: Number(adjQty),
        unit: adjUnit,
        reason: adjReason.trim(),
        idempotencyKey: createIdempotencyKey('mob_adj'),
      });
      setAdjustTarget(null);
      setAdjReview(false);
      setAdjReason('');
      await loadProducts();
      await refreshContext(business.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock adjustment failed.');
    } finally {
      setBusy(false);
    }
  }

  async function openHistory(product: Product) {
    if (!business) return;
    setHistoryProduct(product);
    try {
      const { api } = getMobileFirebase();
      const rows = await api.listProductMovements({
        businessId: business.id,
        productId: product.id,
        limit: 20,
      });
      setMovements(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load movements.');
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadProducts()}
            tintColor={colors.brandPrimary}
          />
        }
      >
        <View style={styles.topRow}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={dict.searchProductsPlaceholder}
            style={[styles.input, styles.flex]}
          />
          <Pressable
            onPress={() => setLowStockOnly((v) => !v)}
            style={[styles.filterBtn, lowStockOnly && styles.filterBtnActive]}
          >
            <Text style={[styles.filterText, lowStockOnly && styles.filterTextActive]}>
              {dict.lowStockBadge}
            </Text>
          </Pressable>
        </View>

        {canEdit && (
          <Pressable onPress={() => setShowAdd((v) => !v)} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>{dict.addProductButton}</Text>
          </Pressable>
        )}

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {showAdd && canEdit && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{dict.addProductButton}</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Product name"
              style={styles.input}
            />
            <View style={styles.chipRow}>
              {UNIT_CODES.map((u) => (
                <Pressable
                  key={u}
                  onPress={() => setUnit(u)}
                  style={[styles.chip, u === unit && styles.chipActive]}
                >
                  <Text style={[styles.chipText, u === unit && styles.chipTextActive]}>{u}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={costInr}
              onChangeText={setCostInr}
              keyboardType="decimal-pad"
              placeholder={dict.purchaseCostLabel}
              style={styles.input}
            />
            <TextInput
              value={sellInr}
              onChangeText={setSellInr}
              keyboardType="decimal-pad"
              placeholder={dict.sellingPriceLabel}
              style={styles.input}
            />
            <TextInput
              value={stock}
              onChangeText={setStock}
              keyboardType="decimal-pad"
              placeholder="Opening Stock"
              style={styles.input}
            />
            <TextInput
              value={reorder}
              onChangeText={setReorder}
              keyboardType="decimal-pad"
              placeholder={dict.reorderPointLabel}
              style={styles.input}
            />
            <Pressable
              disabled={busy}
              onPress={() => void handleAddProduct()}
              style={styles.primaryButton}
            >
              {busy ? (
                <ActivityIndicator color={colors.textOnBrand} />
              ) : (
                <Text style={styles.primaryButtonText}>{dict.saveShopProfileButton}</Text>
              )}
            </Pressable>
          </View>
        )}

        {adjustTarget && (
          <View style={styles.cardHighlight}>
            <Text style={styles.cardTitle}>
              {dict.confirmStockAdjustmentTitle}: {adjustTarget.name}
            </Text>
            <View style={styles.topRow}>
              <Pressable
                onPress={() => setAdjDir('adjustment_in')}
                style={[styles.chip, adjDir === 'adjustment_in' && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, adjDir === 'adjustment_in' && styles.chipTextActive]}
                >
                  + In
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setAdjDir('adjustment_out')}
                style={[styles.chip, adjDir === 'adjustment_out' && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, adjDir === 'adjustment_out' && styles.chipTextActive]}
                >
                  - Out
                </Text>
              </Pressable>
            </View>
            <TextInput
              value={adjQty}
              onChangeText={setAdjQty}
              keyboardType="decimal-pad"
              style={styles.input}
            />
            <View style={styles.chipRow}>
              {UNIT_CODES.map((u) => (
                <Pressable
                  key={u}
                  onPress={() => setAdjUnit(u)}
                  style={[styles.chip, u === adjUnit && styles.chipActive]}
                >
                  <Text style={[styles.chipText, u === adjUnit && styles.chipTextActive]}>{u}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={adjReason}
              onChangeText={setAdjReason}
              placeholder="Reason"
              style={styles.input}
            />
            {!adjReview ? (
              <Pressable
                disabled={adjReason.trim().length < 2}
                onPress={() => setAdjReview(true)}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Review</Text>
              </Pressable>
            ) : (
              <Pressable
                disabled={busy}
                onPress={() => void handleConfirmAdjust()}
                style={styles.confirmButton}
              >
                <Text style={styles.primaryButtonText}>
                  Confirm {adjDir === 'adjustment_in' ? '+' : '-'}
                  {adjQty} {adjUnit}
                </Text>
              </Pressable>
            )}
            <Pressable onPress={() => setAdjustTarget(null)} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        )}

        {historyProduct && (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{historyProduct.name}</Text>
              <Pressable onPress={() => setHistoryProduct(null)}>
                <Text style={styles.linkText}>Close</Text>
              </Pressable>
            </View>
            {movements.map((m) => (
              <Text key={m.id} style={styles.metaText}>
                {m.movementType}: {m.baseQuantityDelta > 0 ? '+' : ''}
                {m.baseQuantityDelta} {m.baseUnit} ({m.reason ?? m.sourceType})
              </Text>
            ))}
          </View>
        )}

        {products.length === 0 && !loading ? (
          <View style={styles.card}>
            <Text style={styles.metaText}>No products found.</Text>
          </View>
        ) : (
          products.map((p) => {
            const isLow = p.stockQty <= p.reorderPoint;
            return (
              <View key={p.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{p.name}</Text>
                  <View style={[styles.badge, isLow ? styles.badgeWarn : styles.badgeOk]}>
                    <Text style={isLow ? styles.badgeWarnText : styles.badgeOkText}>
                      {isLow ? dict.lowStockBadge : dict.inStockBadge}
                    </Text>
                  </View>
                </View>
                <Text style={styles.metaText}>
                  {p.stockQty} {p.baseUnit} · {formatInr(p.sellingPriceMinor)}
                </Text>
                <View style={styles.topRow}>
                  <Pressable onPress={() => void openHistory(p)} style={styles.secondaryBtn}>
                    <Text style={styles.secondaryText}>{dict.movementHistoryTitle}</Text>
                  </Pressable>
                  {canEdit && (
                    <Pressable
                      onPress={() => {
                        setAdjustTarget(p);
                        setAdjUnit(p.baseUnit);
                        setAdjReview(false);
                      }}
                      style={styles.secondaryBtn}
                    >
                      <Text style={styles.linkText}>{dict.adjustStockButton}</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  container: { padding: spacing.md, gap: spacing.sm },
  flex: { flex: 1 },
  topRow: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: {
    minHeight: touchTargets.minimumDp,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    color: colors.textPrimary,
  },
  filterBtn: {
    minHeight: touchTargets.minimumDp,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  filterBtnActive: { backgroundColor: colors.warningSoft, borderColor: colors.warning },
  filterText: { color: colors.textSecondary, fontWeight: '600', fontSize: typography.captionSize },
  filterTextActive: { color: colors.warning },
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
  primaryButtonText: { color: colors.textOnBrand, fontWeight: '700' },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  errorText: { color: colors.danger, fontSize: typography.captionSize },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardHighlight: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 2,
    borderColor: colors.brandPrimary,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardTitle: { color: colors.textPrimary, fontSize: typography.titleSize, fontWeight: '700' },
  metaText: { color: colors.textSecondary, fontSize: typography.captionSize },
  badge: { paddingHorizontal: spacing.xs, paddingVertical: 2, borderRadius: radii.pill },
  badgeWarn: { backgroundColor: colors.warningSoft },
  badgeOk: { backgroundColor: colors.successSoft },
  badgeWarnText: { color: colors.warning, fontSize: typography.microSize, fontWeight: '700' },
  badgeOkText: { color: colors.success, fontSize: typography.microSize, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    minHeight: touchTargets.compactDp,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { color: colors.textPrimary, fontSize: typography.captionSize },
  chipTextActive: { color: colors.textOnBrand, fontWeight: '700' },
  secondaryBtn: {
    flex: 1,
    minHeight: touchTargets.compactDp,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryText: { color: colors.textPrimary, fontSize: typography.captionSize, fontWeight: '600' },
  linkText: { color: colors.brandPrimary, fontSize: typography.captionSize, fontWeight: '700' },
  cancelBtn: { minHeight: touchTargets.compactDp, justifyContent: 'center', alignItems: 'center' },
  cancelText: { color: colors.textSecondary, fontWeight: '600' },
});
