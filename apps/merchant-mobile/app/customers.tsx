import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import {
  canSetCustomerCreditLimit,
  formatInr,
  rupeesToPaise,
  type Customer,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../src/lib/firebase';

export default function CustomersScreen() {
  const { language, context } = useMerchantSession();
  const dict = getDictionary(language);
  const business = context?.activeBusiness;
  const membership = context?.activeMembership;

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [creditLimitInr, setCreditLimitInr] = useState('0');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!business) return;
    try {
      const { api } = getMobileFirebase();
      const rows = await api.listCustomers({
        businessId: business.id,
        search: search.trim() || undefined,
        limit: 50,
      });
      setCustomers(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customers.');
    }
  }, [business, search]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) {
        await load();
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [load]);

  if (!business || !membership) return null;
  const canSetCredit = canSetCustomerCreditLimit(membership.role);

  async function handleSave() {
    if (!business) return;
    setError(null);
    try {
      const { api } = getMobileFirebase();
      await api.upsertCustomer({
        businessId: business.id,
        name: name.trim(),
        phoneE164: phone.trim() || undefined,
        preferredLanguage: language,
        communicationConsent: consent,
        creditLimitMinor: canSetCredit ? rupeesToPaise(Number(creditLimitInr)) : 0,
        status: 'active',
      });
      setName('');
      setPhone('');
      setShowAdd(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save customer.');
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: true, title: dict.customersTitle }} />
      <ScrollView contentContainerStyle={styles.container}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={dict.searchCustomersPlaceholder}
          style={styles.input}
        />

        <Pressable onPress={() => setShowAdd((v) => !v)} style={styles.primaryButton}>
          <Text style={styles.primaryText}>{dict.addCustomerButton}</Text>
        </Pressable>

        {error && <Text style={styles.errorText}>{error}</Text>}

        {showAdd && (
          <View style={styles.card}>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Customer name"
              style={styles.input}
            />
            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder="+919822000111"
              style={styles.input}
            />
            {canSetCredit && (
              <TextInput
                value={creditLimitInr}
                onChangeText={setCreditLimitInr}
                keyboardType="decimal-pad"
                placeholder={dict.creditLimitLabel}
                style={styles.input}
              />
            )}
            <View style={styles.switchRow}>
              <Text style={styles.metaText}>{dict.consentGranted}</Text>
              <Switch value={consent} onValueChange={setConsent} />
            </View>
            <Pressable onPress={() => void handleSave()} style={styles.primaryButton}>
              <Text style={styles.primaryText}>{dict.saveShopProfileButton}</Text>
            </Pressable>
          </View>
        )}

        {customers.map((c) => (
          <View key={c.id} style={styles.card}>
            <Text style={styles.cardTitle}>{c.name}</Text>
            <Text style={styles.metaText}>
              {c.phoneE164 ?? 'No phone'} ·{' '}
              {c.communicationConsent ? dict.consentGranted : dict.consentNotGranted}
            </Text>
            <Text style={styles.metaText}>
              {dict.balanceLabel}: {formatInr(c.balanceProjectionMinor)} · {dict.creditLimitLabel}:{' '}
              {formatInr(c.creditLimitMinor)}
            </Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  container: { padding: spacing.md, gap: spacing.sm },
  input: {
    minHeight: touchTargets.minimumDp,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    color: colors.textPrimary,
  },
  primaryButton: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryText: { color: colors.textOnBrand, fontWeight: '700' },
  errorText: { color: colors.danger, fontSize: typography.captionSize },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardTitle: { color: colors.textPrimary, fontSize: typography.titleSize, fontWeight: '700' },
  metaText: { color: colors.textSecondary, fontSize: typography.captionSize },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
