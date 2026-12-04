import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { MobileAuthScreen } from '../src/components/MobileAuthScreen';
import { MobileOnboardingScreen } from '../src/components/MobileOnboardingScreen';
import { useMerchantSession } from '../src/context/MerchantSessionContext';

export default function EntryRoute() {
  const {
    language,
    authUser,
    authReady,
    context,
    loadingContext,
    error,
    showOnboarding,
    refreshContext,
  } = useMerchantSession();
  const dict = getDictionary(language);

  if (!authReady || (authUser && loadingContext && !context)) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={colors.brandPrimary} />
        <Text style={styles.loadingText}>{dict.loadingLabel}</Text>
      </SafeAreaView>
    );
  }

  if (!authUser) {
    return <MobileAuthScreen />;
  }

  if (error && !context) {
    return (
      <SafeAreaView style={styles.center}>
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => void refreshContext()} style={styles.retryButton}>
            <Text style={styles.retryText}>{dict.retryButton}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (showOnboarding || !context?.activeBusiness || !context.activeMembership) {
    return <MobileOnboardingScreen />;
  }

  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.surfaceSubtle,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  loadingText: { color: colors.textSecondary, fontSize: typography.bodySize },
  errorCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    alignItems: 'center',
  },
  errorText: { color: colors.danger, fontSize: typography.bodySize, textAlign: 'center' },
  retryButton: {
    minHeight: touchTargets.minimumDp,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
    justifyContent: 'center',
  },
  retryText: { color: colors.textOnBrand, fontWeight: '700' },
});
