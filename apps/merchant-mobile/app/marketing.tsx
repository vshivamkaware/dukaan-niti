import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { CAMPAIGN_GOALS, type CampaignGoal, type MarketingCampaign } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../src/lib/firebase';

export default function MarketingStudioScreen() {
  const { language, context } = useMerchantSession();
  const dict = getDictionary(language);
  const business = context?.activeBusiness;

  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [title, setTitle] = useState('');
  const [goal, setGoal] = useState<CampaignGoal>('khata_reminder');
  const [headline, setHeadline] = useState('Festive Kirana Offers');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!business) return;
    setLoading(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      setCampaigns(await api.listCampaignDrafts({ businessId: business.id, limit: 15 }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Marketing Studio.');
    } finally {
      setLoading(false);
    }
  }, [business]);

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

  async function handleGenerate() {
    if (!business || !title.trim() || !headline.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      await api.createCampaignDraft({
        businessId: business.id,
        title: title.trim(),
        goal,
        language,
        offerHeadline: headline.trim(),
        cooldownHours: 48,
        idempotencyKey: `mob_cmp_${Date.now()}`,
      });
      setTitle('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create campaign draft.');
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenWhatsApp(campaignId: string, customerId: string, url?: string) {
    if (!business) return;
    setBusy(true);
    try {
      const { api } = getMobileFirebase();
      await api.markCampaignRecipientShared({ businessId: business.id, campaignId, customerId });
      if (url) await Linking.openURL(url);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open draft.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Marketing Studio' }} />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Create Consent-Filtered Draft</Text>
          <View style={styles.row}>
            {CAMPAIGN_GOALS.map((g) => (
              <Pressable
                key={g}
                onPress={() => setGoal(g)}
                style={[styles.chip, goal === g && styles.chipActive]}
              >
                <Text style={styles.chipText}>{g.replaceAll('_', ' ')}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Campaign title"
            style={styles.input}
          />
          <TextInput
            value={headline}
            onChangeText={setHeadline}
            placeholder="Offer headline"
            style={styles.input}
          />
          <Pressable
            disabled={busy}
            onPress={() => void handleGenerate()}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryBtnText}>
              {busy ? dict.loadingLabel : 'Generate Drafts'}
            </Text>
          </Pressable>
        </View>

        {error && <Text style={styles.errorText}>{error}</Text>}

        {loading ? (
          <ActivityIndicator color={colors.brandPrimary} />
        ) : (
          campaigns.map((cmp) => (
            <View key={cmp.id} style={styles.card}>
              <Text style={styles.sectionTitle}>{cmp.title}</Text>
              <Text style={styles.caption}>
                Eligible: {cmp.eligibleCount} · Opted-out skipped: {cmp.skippedNoConsentCount}
              </Text>
              {cmp.recipients.map((rec) => (
                <View key={rec.customerId} style={styles.recBox}>
                  <Text style={styles.recName}>{rec.customerName}</Text>
                  <Text style={styles.caption}>{rec.messageText}</Text>
                  <Pressable
                    disabled={busy || Boolean(rec.sharedAt)}
                    onPress={() => void handleOpenWhatsApp(cmp.id, rec.customerId, rec.whatsappUrl)}
                    style={styles.waBtn}
                  >
                    <Text style={styles.primaryBtnText}>
                      {rec.sharedAt ? 'Shared ✓' : 'Open WhatsApp Draft'}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ))
        )}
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
  caption: { fontSize: typography.captionSize, color: colors.textSecondary },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.brandSoft, borderColor: colors.brandPrimary },
  chipText: { fontSize: typography.captionSize, fontWeight: '600', color: colors.textPrimary },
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
  waBtn: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryBtnText: { color: colors.textOnBrand, fontWeight: '700', fontSize: typography.bodySize },
  recBox: {
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceSubtle,
    gap: 4,
  },
  recName: { fontSize: typography.bodySize, fontWeight: '700', color: colors.textPrimary },
  errorText: { color: colors.danger, fontSize: typography.bodySize, fontWeight: '600' },
});
