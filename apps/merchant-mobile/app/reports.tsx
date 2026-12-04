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
  formatInr,
  rupeesToPaise,
  type Expense,
  type FinancialReportSummary,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../src/lib/firebase';

export default function FinanceReportsScreen() {
  const { language, context, refreshContext } = useMerchantSession();
  const dict = getDictionary(language);
  const business = context?.activeBusiness;

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;

  const [summary, setSummary] = useState<FinancialReportSummary | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [desc, setDesc] = useState('');
  const [amountInr, setAmountInr] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!business) return;
    setLoading(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      const rep = await api.getFinancialReport({
        businessId: business.id,
        startDateIso: monthStart,
        endDateIso: today,
      });
      setSummary(rep.summary);
      setExpenses(rep.expenses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, [business, monthStart, today]);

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

  if (!business) return null;

  async function handleAddExpense() {
    if (!business) return;
    const val = Number(amountInr);
    if (!desc.trim() || !Number.isFinite(val) || val <= 0) {
      setError('Enter valid expense description and ₹ amount.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      await api.createExpense({
        businessId: business.id,
        category: 'other',
        description: desc.trim(),
        amountMinor: rupeesToPaise(val),
        method: 'cash',
        incurredAt: today,
        idempotencyKey: `mob_exp_${Date.now()}`,
      });
      setDesc('');
      setAmountInr('');
      await loadData();
      await refreshContext(business.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add expense.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Expenses & Reports' }} />
      <ScrollView contentContainerStyle={styles.container}>
        {error && <Text style={styles.errorText}>{error}</Text>}

        {loading && !summary ? (
          <ActivityIndicator color={colors.brandPrimary} />
        ) : summary ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Monthly P&L & Cash Flow</Text>
            <Text style={styles.rowText}>Gross Sales: {formatInr(summary.grossSalesMinor)}</Text>
            <Text style={styles.rowText}>
              Est. Gross Profit: {formatInr(summary.estimatedGrossProfitMinor)}
            </Text>
            <Text style={styles.rowText}>Expenses: {formatInr(summary.totalExpensesMinor)}</Text>
            <Text style={styles.rowTextBold}>
              Est. Operating Profit: {formatInr(summary.estimatedOperatingProfitMinor)}
            </Text>
            <Text style={styles.rowText}>Net Cash Flow: {formatInr(summary.netCashFlowMinor)}</Text>
            <Text style={styles.caption}>{summary.disclaimer}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Record Shop Expense</Text>
          <TextInput
            value={desc}
            onChangeText={setDesc}
            placeholder="Description"
            style={styles.input}
          />
          <TextInput
            value={amountInr}
            onChangeText={setAmountInr}
            keyboardType="decimal-pad"
            placeholder="Amount in ₹"
            style={styles.input}
          />
          <Pressable
            disabled={busy}
            onPress={() => void handleAddExpense()}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryBtnText}>{busy ? dict.loadingLabel : 'Save Expense'}</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Recent Expenses ({expenses.length})</Text>
          {expenses.slice(0, 10).map((e) => (
            <View key={e.id} style={styles.expenseRow}>
              <Text style={styles.rowText}>{e.description}</Text>
              <Text style={styles.rowTextBold}>{formatInr(e.amountMinor)}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  container: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  sectionTitle: { fontSize: typography.titleSize, fontWeight: '700', color: colors.textPrimary },
  rowText: { fontSize: typography.bodySize, color: colors.textPrimary },
  rowTextBold: { fontSize: typography.bodySize, fontWeight: '700', color: colors.brandPrimary },
  caption: { fontSize: typography.captionSize, color: colors.textSecondary, marginTop: 4 },
  input: {
    minHeight: touchTargets.minimumDp,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
  },
  primaryBtn: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: colors.textOnBrand, fontWeight: '700', fontSize: typography.bodySize },
  errorText: { color: colors.danger, fontSize: typography.bodySize, fontWeight: '600' },
  expenseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
