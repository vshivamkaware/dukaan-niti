import { useState } from 'react';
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
import { createIdempotencyKey } from '@dukaan-niti/api-client';
import { BUSINESS_TYPES, type BusinessType } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../context/MerchantSessionContext';
import { getMobileFirebase } from '../lib/firebase';

export function MobileOnboardingScreen() {
  const { language, context, setShowOnboarding, refreshContext } = useMerchantSession();
  const dict = getDictionary(language);

  const [tab, setTab] = useState<'create' | 'join' | 'demo'>('create');
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('kirana');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Pune');
  const [stateName, setStateName] = useState('Maharashtra');
  const [pincode, setPincode] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate() {
    setError(null);
    setSubmitting(true);
    try {
      const { api } = getMobileFirebase();
      const res = await api.createBusiness({
        name: name.trim(),
        businessType,
        address: address.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim() || undefined,
        defaultLanguage: language,
        taxMode: 'none',
        idempotencyKey: createIdempotencyKey('mob_create'),
      });
      setShowOnboarding(false);
      await refreshContext(res.business.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create shop.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoin() {
    setError(null);
    setSubmitting(true);
    try {
      const { api } = getMobileFirebase();
      const res = await api.acceptStaffInvite({ inviteCode: inviteCode.trim().toUpperCase() });
      setShowOnboarding(false);
      await refreshContext(res.businessId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid invite code.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemo() {
    setError(null);
    setSubmitting(true);
    try {
      const { api } = getMobileFirebase();
      const res = await api.bootstrapDemoBusiness({
        preferredLanguage: language,
        idempotencyKey: createIdempotencyKey('mob_demo'),
      });
      setShowOnboarding(false);
      await refreshContext(res.business.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch demo store.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.title}>{dict.onboardingTitle}</Text>
          <Text style={styles.subtitle}>{dict.onboardingSubtitle}</Text>

          {context?.activeBusiness && (
            <Pressable onPress={() => setShowOnboarding(false)} style={styles.backBtn}>
              <Text style={styles.backBtnText}>← {dict.navHome}</Text>
            </Pressable>
          )}

          <View style={styles.tabRow}>
            {(
              [
                ['create', dict.createShopTab],
                ['join', dict.joinShopTab],
                ['demo', dict.demoShopTab],
              ] as const
            ).map(([key, label]) => {
              const active = tab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    setError(null);
                    setTab(key);
                  }}
                  style={[styles.tabButton, active && styles.tabButtonActive]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {tab === 'create' && (
            <View style={styles.form}>
              <Text style={styles.label}>{dict.shopNameLabel}</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Shree Ganesh Kirana"
                style={styles.input}
              />

              <Text style={styles.label}>{dict.shopCategoryLabel}</Text>
              <View style={styles.chipRow}>
                {BUSINESS_TYPES.map((t) => {
                  const active = t === businessType;
                  return (
                    <Pressable
                      key={t}
                      onPress={() => setBusinessType(t)}
                      style={[styles.typeChip, active && styles.typeChipActive]}
                    >
                      <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>
                        {t}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>{dict.shopAddressLabel}</Text>
              <TextInput value={address} onChangeText={setAddress} style={styles.input} />

              <Text style={styles.label}>{dict.shopCityLabel}</Text>
              <TextInput value={city} onChangeText={setCity} style={styles.input} />

              <Text style={styles.label}>{dict.shopStateLabel}</Text>
              <TextInput value={stateName} onChangeText={setStateName} style={styles.input} />

              <Text style={styles.label}>{dict.shopPincodeLabel}</Text>
              <TextInput
                value={pincode}
                onChangeText={setPincode}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="411004"
                style={styles.input}
              />

              <Pressable
                onPress={() => void handleCreate()}
                disabled={submitting}
                style={styles.primaryButton}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.textOnBrand} />
                ) : (
                  <Text style={styles.primaryButtonText}>{dict.createShopButton}</Text>
                )}
              </Pressable>
            </View>
          )}

          {tab === 'join' && (
            <View style={styles.form}>
              <Text style={styles.label}>{dict.inviteCodeLabel}</Text>
              <TextInput
                value={inviteCode}
                onChangeText={setInviteCode}
                autoCapitalize="characters"
                placeholder="K7M9P2XQ"
                style={styles.input}
              />
              <Pressable
                onPress={() => void handleJoin()}
                disabled={submitting}
                style={styles.primaryButton}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.textOnBrand} />
                ) : (
                  <Text style={styles.primaryButtonText}>{dict.joinShopButton}</Text>
                )}
              </Pressable>
            </View>
          )}

          {tab === 'demo' && (
            <View style={styles.form}>
              <View style={styles.demoInfo}>
                <Text style={styles.demoTitle}>{dict.demoBannerTitle}</Text>
                <Text style={styles.demoBody}>{dict.demoBannerBody}</Text>
              </View>
              <Pressable
                onPress={() => void handleDemo()}
                disabled={submitting}
                style={styles.primaryButton}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.textOnBrand} />
                ) : (
                  <Text style={styles.primaryButtonText}>{dict.launchDemoButton}</Text>
                )}
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  container: { padding: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  title: { color: colors.textPrimary, fontSize: typography.headingSize, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: typography.bodySize },
  backBtn: { alignSelf: 'flex-start', minHeight: touchTargets.compactDp, justifyContent: 'center' },
  backBtnText: { color: colors.brandPrimary, fontWeight: '600' },
  tabRow: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs },
  tabButton: {
    flex: 1,
    minHeight: touchTargets.minimumDp,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSubtle,
    paddingHorizontal: spacing.xs,
  },
  tabButtonActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  tabText: { color: colors.textPrimary, fontSize: typography.captionSize, fontWeight: '600' },
  tabTextActive: { color: colors.textOnBrand },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  errorText: { color: colors.danger, fontSize: typography.captionSize },
  form: { gap: spacing.xs, marginTop: spacing.xs },
  label: { color: colors.textPrimary, fontSize: typography.captionSize, fontWeight: '600' },
  input: {
    minHeight: touchTargets.minimumDp,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    fontSize: typography.bodySize,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  typeChip: {
    minHeight: touchTargets.compactDp,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSubtle,
  },
  typeChipActive: { backgroundColor: colors.brandSoft, borderColor: colors.brandPrimary },
  typeChipText: { color: colors.textSecondary, fontSize: typography.captionSize },
  typeChipTextActive: { color: colors.brandPrimary, fontWeight: '700' },
  primaryButton: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  primaryButtonText: {
    color: colors.textOnBrand,
    fontSize: typography.bodySize,
    fontWeight: '700',
  },
  demoInfo: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.xxs,
  },
  demoTitle: { color: colors.warning, fontWeight: '700', fontSize: typography.bodySize },
  demoBody: { color: colors.textPrimary, fontSize: typography.captionSize },
});
