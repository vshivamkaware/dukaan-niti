import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { SUPPORTED_LANGUAGES } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../context/MerchantSessionContext';
import { getMobileFirebase } from '../lib/firebase';

export function MobileAuthScreen() {
  const { language, setLanguage, refreshContext } = useMerchantSession();
  const dict = getDictionary(language);

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);
    try {
      const { auth, api } = getMobileFirebase();
      if (mode === 'signup') {
        const cleanName = displayName.trim();
        if (cleanName.length < 2) {
          throw new Error('Please enter your name (at least 2 characters).');
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: cleanName });
        await api.upsertUserProfile({
          displayName: cleanName,
          preferredLanguage: language,
        });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      await refreshContext();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.sectionEyebrow}>{dict.chooseLanguageTitle}</Text>
            <Text style={styles.helperText}>{dict.chooseLanguageSubtitle}</Text>
            <View style={styles.langRow} accessibilityRole="radiogroup">
              {SUPPORTED_LANGUAGES.map((lang) => {
                const active = lang === language;
                return (
                  <Pressable
                    key={lang}
                    onPress={() => setLanguage(lang)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    style={[styles.langChip, active && styles.langChipActive]}
                  >
                    <Text style={[styles.langText, active && styles.langTextActive]}>
                      {getDictionary(lang).languageLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>
              {mode === 'signin' ? dict.signInTitle : dict.signUpTitle}
            </Text>
            <Text style={styles.subtitle}>{dict.tagline}</Text>

            {error && (
              <View style={styles.errorBox} accessibilityLiveRegion="polite">
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {mode === 'signup' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{dict.fullNameLabel}</Text>
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  style={styles.input}
                  autoCapitalize="words"
                />
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>{dict.emailLabel}</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                style={styles.input}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>{dict.passwordLabel}</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                style={styles.input}
                secureTextEntry
              />
            </View>

            <Pressable
              onPress={() => void handleSubmit()}
              disabled={submitting}
              accessibilityRole="button"
              style={[styles.primaryButton, submitting && styles.buttonDisabled]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.textOnBrand} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {mode === 'signin' ? dict.signInButton : dict.signUpButton}
                </Text>
              )}
            </Pressable>

            <Pressable
              onPress={() => {
                setError(null);
                setMode(mode === 'signin' ? 'signup' : 'signin');
              }}
              style={styles.linkButton}
            >
              <Text style={styles.linkText}>
                {mode === 'signin' ? dict.switchToSignUp : dict.switchToSignIn}
              </Text>
            </Pressable>

            <View style={styles.rationaleBox}>
              <Text style={styles.rationaleTitle}>{dict.permissionRationaleTitle}</Text>
              <Text style={styles.rationaleBody}>{dict.permissionRationaleBody}</Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  flex: { flex: 1 },
  container: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionEyebrow: {
    color: colors.brandPrimary,
    fontSize: typography.captionSize,
    fontWeight: '700',
  },
  helperText: {
    color: colors.textSecondary,
    fontSize: typography.captionSize,
  },
  langRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  langChip: {
    minHeight: touchTargets.minimumDp,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  langChipActive: {
    backgroundColor: colors.brandPrimary,
    borderColor: colors.brandPrimary,
  },
  langText: { color: colors.textPrimary, fontSize: typography.bodySize, fontWeight: '600' },
  langTextActive: { color: colors.textOnBrand },
  title: { color: colors.textPrimary, fontSize: typography.headingSize, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: typography.bodySize },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  errorText: { color: colors.danger, fontSize: typography.captionSize },
  fieldGroup: { gap: spacing.xxs },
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
  primaryButton: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  buttonDisabled: { opacity: 0.6 },
  primaryButtonText: {
    color: colors.textOnBrand,
    fontSize: typography.bodySize,
    fontWeight: '700',
  },
  linkButton: {
    minHeight: touchTargets.compactDp,
    justifyContent: 'center',
    alignItems: 'center',
  },
  linkText: { color: colors.brandPrimary, fontSize: typography.captionSize, fontWeight: '600' },
  rationaleBox: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    gap: spacing.xxs,
  },
  rationaleTitle: {
    color: colors.textPrimary,
    fontSize: typography.captionSize,
    fontWeight: '700',
  },
  rationaleBody: {
    color: colors.textSecondary,
    fontSize: typography.captionSize,
    lineHeight: typography.captionSize * typography.lineHeightMultiplier,
  },
});
