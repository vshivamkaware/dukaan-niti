import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { formatInr, type BusinessNotification, type Sale } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../../src/lib/firebase';
import { loadMobileOfflineDrafts } from '../../src/lib/offlineStorage';

export default function HomeDashboardScreen() {
  const { language, context, loadingContext, refreshContext } = useMerchantSession();
  const dict = getDictionary(language);
  const business = context?.activeBusiness;
  const membership = context?.activeMembership;
  const summary = context?.dashboardSummary;
  const [alerts, setAlerts] = useState<BusinessNotification[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [queuedDraftCount, setQueuedDraftCount] = useState(0);

  const loadDashboardExtras = useCallback(async () => {
    if (!business) return;
    try {
      const drafts = await loadMobileOfflineDrafts(business.id);
      setQueuedDraftCount(drafts.length);
      const { api } = getMobileFirebase();
      const [notifRows, saleRows] = await Promise.all([
        api.listBusinessNotifications({ businessId: business.id, limit: 5 }),
        api.listSales({ businessId: business.id, limit: 5 }),
      ]);
      setAlerts(notifRows);
      setRecentSales(saleRows);
    } catch {
      // Keep non-fatal home dashboard resilient offline
    }
  }, [business]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) await loadDashboardExtras();
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadDashboardExtras]);

  if (!business || !membership) {
    return null;
  }

  const kpis: [string, number][] = [
    [dict.todaySalesLabel, summary?.todaySalesMinor ?? 0],
    [dict.paymentsReceivedLabel, summary?.paymentsReceivedMinor ?? 0],
    [dict.creditGivenLabel, summary?.creditGivenMinor ?? 0],
    [dict.expensesLabel, summary?.expensesMinor ?? 0],
    [dict.estimatedProfitLabel, summary?.estimatedGrossProfitMinor ?? 0],
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={styles.container}
          refreshControl={
            <RefreshControl
              refreshing={loadingContext}
              onRefresh={() => void refreshContext(business.id)}
              tintColor={colors.brandPrimary}
            />
          }
        >
          {business.isDemo && (
            <View style={styles.demoBanner} accessibilityRole="alert">
              <Text style={styles.demoTitle}>{dict.demoBannerTitle}</Text>
              <Text style={styles.demoBody}>{dict.demoBannerBody}</Text>
            </View>
          )}

          {queuedDraftCount > 0 && (
            <Pressable onPress={() => router.push('/pos')} style={styles.offlineBanner}>
              <Text style={styles.demoTitle}>
                {queuedDraftCount} {dict.offlineQueueTitle} — Tap to sync
              </Text>
            </Pressable>
          )}

          <View style={styles.headerCard}>
            <Text style={styles.shopName}>{business.name}</Text>
            <Text style={styles.shopMeta}>
              {dict.roles[membership.role]} · {business.city}, {business.state}
            </Text>
          </View>

          <View style={styles.quickActionRow}>
            <Pressable onPress={() => router.push('/pos')} style={styles.newSaleCta}>
              <Text style={styles.newSaleCtaText}>+ {dict.newSaleButton}</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/bill-scanner')} style={styles.secondaryCta}>
              <Text style={styles.secondaryCtaText}>Scan Bill</Text>
            </Pressable>
          </View>

          <View style={styles.kpiGrid}>
            {kpis.map(([label, amountMinor]) => (
              <View key={label} style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>{label}</Text>
                <Text style={styles.kpiValue}>{formatInr(amountMinor)}</Text>
              </View>
            ))}
          </View>

          <Text style={styles.disclaimer}>{dict.profitDisclaimer}</Text>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>
              {dict.alertsTitle} ({alerts.length})
            </Text>
            {alerts.length === 0 ? (
              <Text style={styles.emptyText}>{dict.alertsEmpty}</Text>
            ) : (
              alerts.slice(0, 4).map((a) => (
                <View key={a.id} style={{ marginBottom: 6 }}>
                  <Text style={{ fontWeight: '700', color: colors.textPrimary }}>{a.title}</Text>
                  <Text style={styles.emptyText}>{a.body}</Text>
                </View>
              ))
            )}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>{dict.recentActivityTitle}</Text>
            {recentSales.length === 0 ? (
              <Text style={styles.emptyText}>{dict.recentActivityEmpty}</Text>
            ) : (
              recentSales.slice(0, 4).map((sale) => (
                <View key={sale.id} style={styles.saleRow}>
                  <Text style={{ fontWeight: '600', color: colors.textPrimary }}>
                    {sale.receiptNumber}
                  </Text>
                  <Text style={{ fontWeight: '700', color: colors.brandPrimary }}>
                    {formatInr(sale.grandTotalMinor)}
                  </Text>
                </View>
              ))
            )}
          </View>
        </ScrollView>

        <Pressable
          onPress={() => router.push('/(tabs)/copilot')}
          accessibilityLabel={dict.navCopilot}
          style={styles.copilotFab}
        >
          <Text style={styles.copilotFabText}>{dict.navCopilot}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  container: { padding: spacing.md, gap: spacing.md, paddingBottom: 88 },
  demoBanner: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.xxs,
  },
  offlineBanner: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brandPrimary,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  demoTitle: { color: colors.warning, fontWeight: '700', fontSize: typography.bodySize },
  demoBody: { color: colors.textPrimary, fontSize: typography.captionSize },
  headerCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xxs,
  },
  shopName: { color: colors.textPrimary, fontSize: typography.headingSize, fontWeight: '700' },
  shopMeta: { color: colors.textSecondary, fontSize: typography.captionSize },
  quickActionRow: { flexDirection: 'row', gap: spacing.sm },
  newSaleCta: {
    flex: 2,
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  newSaleCtaText: {
    color: colors.textOnBrand,
    fontSize: typography.titleSize,
    fontWeight: '700',
  },
  secondaryCta: {
    flex: 1,
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryCtaText: {
    color: colors.brandPrimary,
    fontSize: typography.bodySize,
    fontWeight: '700',
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  kpiCard: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    gap: spacing.xxs,
  },
  kpiLabel: { color: colors.textSecondary, fontSize: typography.captionSize },
  kpiValue: { color: colors.textPrimary, fontSize: typography.titleSize, fontWeight: '700' },
  disclaimer: { color: colors.textSecondary, fontSize: typography.microSize },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  sectionTitle: { color: colors.textPrimary, fontSize: typography.titleSize, fontWeight: '700' },
  emptyText: {
    color: colors.textSecondary,
    fontSize: typography.bodySize,
    lineHeight: typography.bodySize * typography.lineHeightMultiplier,
  },
  saleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xxs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  copilotFab: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    minHeight: touchTargets.minimumDp,
    paddingHorizontal: spacing.md,
    borderRadius: 999,
    backgroundColor: colors.brandAccent,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
  },
  copilotFabText: { color: colors.textOnBrand, fontWeight: '700', fontSize: typography.bodySize },
});
