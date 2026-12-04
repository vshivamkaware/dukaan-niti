import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { formatInr, type BusinessNotification } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../../src/lib/firebase';

export default function HomeDashboardScreen() {
  const { language, context, loadingContext, refreshContext } = useMerchantSession();
  const dict = getDictionary(language);
  const business = context?.activeBusiness;
  const membership = context?.activeMembership;
  const summary = context?.dashboardSummary;
  const [alerts, setAlerts] = useState<BusinessNotification[]>([]);

  const loadAlerts = useCallback(async () => {
    if (!business) return;
    try {
      const { api } = getMobileFirebase();
      setAlerts(await api.listBusinessNotifications({ businessId: business.id, limit: 5 }));
    } catch {
      // Keep non-fatal home dashboard resilient offline
    }
  }, [business]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) await loadAlerts();
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadAlerts]);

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

        <View style={styles.headerCard}>
          <Text style={styles.shopName}>{business.name}</Text>
          <Text style={styles.shopMeta}>
            {dict.roles[membership.role]} · {business.city}, {business.state}
          </Text>
        </View>

        <Pressable onPress={() => router.push('/pos')} style={styles.newSaleCta}>
          <Text style={styles.newSaleCtaText}>+ {dict.newSaleButton}</Text>
        </Pressable>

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
          <Text style={styles.emptyText}>{dict.recentActivityEmpty}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  container: { padding: spacing.md, gap: spacing.md },
  demoBanner: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.xxs,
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
  newSaleCta: {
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
});
