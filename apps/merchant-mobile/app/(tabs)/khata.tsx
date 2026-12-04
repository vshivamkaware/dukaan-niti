import { useCallback, useEffect, useState } from 'react';
import {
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
  buildPaymentReminderDraft,
  formatInr,
  rupeesToPaise,
  type Customer,
  type LedgerEvent,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../../src/lib/firebase';

export default function KhataScreen() {
  const { language, context, refreshContext } = useMerchantSession();
  const dict = getDictionary(language);
  const business = context?.activeBusiness;

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [payInr, setPayInr] = useState('');
  const [draft, setDraft] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!business) return;
    setLoading(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      const [custs, evs] = await Promise.all([
        api.listCustomers({ businessId: business.id, limit: 50 }),
        api.listLedgerEvents({ businessId: business.id, customerId: selected?.id, limit: 25 }),
      ]);
      setCustomers(custs);
      setEvents(evs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load khata.');
    } finally {
      setLoading(false);
    }
  }, [business, selected]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) await load();
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [load]);

  if (!business) return null;

  async function handlePay() {
    if (!business || !selected) return;
    setError(null);
    try {
      const { api } = getMobileFirebase();
      await api.recordCustomerPayment({
        businessId: business.id,
        customerId: selected.id,
        amountMinor: rupeesToPaise(Number(payInr)),
        method: 'upi',
        idempotencyKey: createIdempotencyKey('mob_pay'),
      });
      setPayInr('');
      await load();
      await refreshContext(business.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void load()}
            tintColor={colors.brandPrimary}
          />
        }
      >
        {error && <Text style={styles.errorText}>{error}</Text>}

        {customers.map((c) => (
          <View key={c.id} style={styles.card}>
            <Pressable
              onPress={() => {
                setSelected(c);
                setDraft(null);
              }}
            >
              <Text style={styles.cardTitle}>{c.name}</Text>
              <Text style={styles.metaText}>
                {dict.balanceLabel}: {formatInr(c.balanceProjectionMinor)}
              </Text>
            </Pressable>
            {c.balanceProjectionMinor > 0 && (
              <Pressable
                onPress={() =>
                  setDraft(
                    buildPaymentReminderDraft({
                      shopName: business.name,
                      customerName: c.name,
                      balanceMinor: c.balanceProjectionMinor,
                      language: c.preferredLanguage,
                    }),
                  )
                }
                style={styles.secondaryBtn}
              >
                <Text style={styles.linkText}>{dict.reminderDraftButton}</Text>
              </Pressable>
            )}
          </View>
        ))}

        {selected && (
          <View style={styles.cardHighlight}>
            <Text style={styles.cardTitle}>
              {dict.recordPaymentButton} — {selected.name}
            </Text>
            <TextInput
              value={payInr}
              onChangeText={setPayInr}
              keyboardType="decimal-pad"
              placeholder="Amount (INR)"
              style={styles.input}
            />
            <Pressable onPress={() => void handlePay()} style={styles.primaryButton}>
              <Text style={styles.primaryText}>{dict.recordPaymentButton}</Text>
            </Pressable>
          </View>
        )}

        {draft && (
          <View style={styles.draftBox}>
            <Text style={styles.cardTitle}>Reminder Draft (Not Sent)</Text>
            <Text style={styles.metaText}>{draft}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Ledger Events</Text>
          {events.map((ev) => (
            <Text key={ev.id} style={styles.metaText}>
              {ev.customerName} · {ev.eventType} · {formatInr(ev.amountMinor)}
            </Text>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  container: { padding: spacing.md, gap: spacing.sm },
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
  input: {
    minHeight: touchTargets.minimumDp,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
  },
  primaryButton: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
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
  linkText: { color: colors.brandPrimary, fontWeight: '700', fontSize: typography.captionSize },
  draftBox: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xxs,
  },
});
