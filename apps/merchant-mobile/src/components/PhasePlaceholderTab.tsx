import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../context/MerchantSessionContext';

export function PhasePlaceholderTab({ moduleTitle }: { moduleTitle: string }) {
  const { language } = useMerchantSession();
  const dict = getDictionary(language);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.card}>
        <Text style={styles.badge}>{dict.comingSoonTitle}</Text>
        <Text style={styles.title}>{moduleTitle}</Text>
        <Text style={styles.body}>{dict.comingSoonBody}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surfaceSubtle,
    padding: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.brandSoft,
    color: colors.brandPrimary,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radii.pill,
    fontSize: typography.captionSize,
    fontWeight: '700',
  },
  title: { color: colors.textPrimary, fontSize: typography.headingSize, fontWeight: '700' },
  body: {
    color: colors.textSecondary,
    fontSize: typography.bodySize,
    lineHeight: typography.bodySize * typography.lineHeightMultiplier,
  },
});
