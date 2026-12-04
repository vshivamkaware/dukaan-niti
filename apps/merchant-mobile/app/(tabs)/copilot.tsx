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
import type { CopilotAction, CopilotConversation, CopilotInputMode } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../../src/lib/firebase';

export default function CopilotTab() {
  const { language, context, refreshContext } = useMerchantSession();
  const dict = getDictionary(language);
  const business = context?.activeBusiness;

  const [conversations, setConversations] = useState<CopilotConversation[]>([]);
  const [pendingActions, setPendingActions] = useState<CopilotAction[]>([]);
  const [utterance, setUtterance] = useState('');
  const [mode, setMode] = useState<CopilotInputMode>('voice_transcript');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!business) return;
    setLoading(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      const res = await api.listAiConversations({ businessId: business.id, limit: 10 });
      setConversations(res.conversations);
      setPendingActions(res.pendingActions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Copilot.');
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

  async function handlePropose() {
    if (!business || !utterance.trim()) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const { api } = getMobileFirebase();
      const res = await api.proposeOrAnswerCopilot({
        businessId: business.id,
        conversationId: conversations[0]?.id,
        utterance: utterance.trim(),
        language,
        mode,
      });
      setUtterance('');
      if (res.action) {
        setFeedback('Draft ready. Review & confirm below.');
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Copilot error.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm(action: CopilotAction) {
    if (!business) return;
    setBusy(true);
    setError(null);
    try {
      const { api } = getMobileFirebase();
      const res = await api.confirmCopilotAction({
        businessId: business.id,
        actionId: action.id,
        expectedPayloadHash: action.payloadHash,
        idempotencyKey: `mob_cop_${action.id}_${action.payloadHash.slice(0, 8)}`,
      });
      setFeedback(res.executionMessage ?? 'Posted successfully.');
      await loadData();
      await refreshContext(business.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Confirmation failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(action: CopilotAction) {
    if (!business) return;
    setBusy(true);
    try {
      const { api } = getMobileFirebase();
      await api.cancelCopilotAction({ businessId: business.id, actionId: action.id });
      setFeedback('Draft cancelled.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancel failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>{dict.navCopilot}</Text>
          <Text style={styles.subtitle}>
            Speak or type in Marathi, Hindi, Hinglish, or English. Confirm before posting.
          </Text>

          <View style={styles.row}>
            <Pressable
              onPress={() => setMode(mode === 'voice_transcript' ? 'text' : 'voice_transcript')}
              style={[
                styles.chip,
                {
                  backgroundColor:
                    mode === 'voice_transcript' ? colors.brandSoft : colors.surfaceSubtle,
                },
              ]}
            >
              <Text style={styles.chipText}>
                {mode === 'voice_transcript' ? 'Mode: Voice Transcript' : 'Mode: Text'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() =>
                setUtterance(
                  language === 'mr'
                    ? 'रमेश पाटील ला 2 किलो तांदूळ उधार द्या'
                    : language === 'hi'
                      ? 'रमेश को 2 किलो चावल उधार दो'
                      : 'Sell 2 kg Indrayani Rice cash',
                )
              }
              style={styles.chip}
            >
              <Text style={styles.chipText}>Sample Prompt</Text>
            </Pressable>
          </View>

          <TextInput
            value={utterance}
            onChangeText={setUtterance}
            multiline
            placeholder="e.g. रमेश पाटील ₹500 UPI जमा..."
            style={styles.input}
          />

          <Pressable
            disabled={busy || !utterance.trim()}
            onPress={() => void handlePropose()}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryBtnText}>
              {busy ? dict.loadingLabel : 'Analyze / Draft'}
            </Text>
          </Pressable>
        </View>

        {error && <Text style={styles.errorText}>{error}</Text>}
        {feedback && <Text style={styles.successText}>{feedback}</Text>}

        {pendingActions.map((act) => (
          <View key={act.id} style={[styles.card, { borderColor: colors.warning }]}>
            <Text style={styles.badge}>
              {act.intent.toUpperCase()} · {Math.round(act.confidence * 100)}%
            </Text>
            <Text style={styles.actionSummary}>{act.humanSummary}</Text>
            {act.warnings.length > 0 && (
              <Text style={styles.warningText}>{act.warnings.join(' · ')}</Text>
            )}
            <View style={styles.row}>
              <Pressable
                disabled={busy}
                onPress={() => void handleConfirm(act)}
                style={[styles.actionBtn, { backgroundColor: colors.success }]}
              >
                <Text style={styles.primaryBtnText}>Confirm & Post</Text>
              </Pressable>
              <Pressable
                disabled={busy}
                onPress={() => void handleCancel(act)}
                style={[styles.actionBtn, { backgroundColor: colors.surfaceSubtle }]}
              >
                <Text style={{ color: colors.danger, fontWeight: '700' }}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ))}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Recent Replies</Text>
          {loading ? (
            <ActivityIndicator color={colors.brandPrimary} />
          ) : !conversations[0] ? (
            <Text style={styles.subtitle}>No Copilot messages yet.</Text>
          ) : (
            conversations[0].messages.map((m) => (
              <View
                key={m.id}
                style={[
                  styles.msgBox,
                  { backgroundColor: m.role === 'user' ? colors.brandSoft : colors.surfaceSubtle },
                ]}
              >
                <Text style={styles.msgRole}>{m.role === 'user' ? 'You' : 'Copilot'}</Text>
                <Text style={styles.msgText}>{m.text}</Text>
              </View>
            ))
          )}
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
    gap: spacing.sm,
  },
  title: { fontSize: typography.headingSize, fontWeight: '700', color: colors.textPrimary },
  sectionTitle: { fontSize: typography.titleSize, fontWeight: '700', color: colors.textPrimary },
  subtitle: { fontSize: typography.bodySize, color: colors.textSecondary },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSubtle,
  },
  chipText: { fontSize: typography.captionSize, fontWeight: '600', color: colors.textPrimary },
  input: {
    minHeight: 72,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    color: colors.textPrimary,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtn: {
    flex: 1,
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: colors.textOnBrand, fontWeight: '700', fontSize: typography.bodySize },
  badge: { fontSize: typography.captionSize, fontWeight: '700', color: colors.brandPrimary },
  actionSummary: { fontSize: typography.bodySize, fontWeight: '700', color: colors.textPrimary },
  warningText: { fontSize: typography.captionSize, color: colors.warning },
  errorText: { color: colors.danger, fontSize: typography.bodySize, fontWeight: '600' },
  successText: { color: colors.success, fontSize: typography.bodySize, fontWeight: '600' },
  msgBox: { borderRadius: radii.md, padding: spacing.md, gap: 4 },
  msgRole: { fontSize: typography.captionSize, fontWeight: '700', color: colors.textSecondary },
  msgText: { fontSize: typography.bodySize, color: colors.textPrimary },
});
