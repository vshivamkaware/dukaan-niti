import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { SUPPORTED_LANGUAGES, formatInr, type SupportedLanguage } from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';

export default function MerchantFoundationScreen() {
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const dict = getDictionary(language);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <Stack.Screen options={{ title: dict.appName }} />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{dict.emulatorReady}</Text>
        </View>

        <Text style={styles.title}>{dict.appName}</Text>
        <Text style={styles.subtitle}>{dict.tagline}</Text>

        <View style={styles.languageRow} accessibilityRole="radiogroup">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = lang === language;
            return (
              <Pressable
                key={lang}
                onPress={() => setLanguage(lang)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[styles.langButton, active && styles.langButtonActive]}
              >
                <Text style={[styles.langButtonText, active && styles.langButtonTextActive]}>
                  {getDictionary(lang).languageLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{dict.foundationStatusTitle}</Text>
          <Text style={styles.cardBody}>{dict.foundationStatusBody}</Text>

          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>INR Paise Smoke Check</Text>
            <Text style={styles.metricValue}>{formatInr(124550)}</Text>
          </View>
        </View>

        <View style={styles.navPreview}>
          <Text style={styles.navPreviewLabel}>Planned Bottom Tabs</Text>
          <Text style={styles.navPreviewText}>
            {dict.navHome} · {dict.navCopilot} · {dict.navInventory} · {dict.navKhata} ·{' '}
            {dict.navMore}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surfaceSubtle,
  },
  container: {
    padding: spacing.md,
    gap: spacing.md,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.brandSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radii.pill,
  },
  badgeText: {
    color: colors.brandPrimary,
    fontSize: typography.captionSize,
    fontWeight: '600',
  },
  title: {
    color: colors.textPrimary,
    fontSize: typography.displaySize,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: typography.bodySize,
    lineHeight: typography.bodySize * typography.lineHeightMultiplier,
  },
  languageRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  langButton: {
    minHeight: touchTargets.minimumDp,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  langButtonActive: {
    backgroundColor: colors.brandPrimary,
    borderColor: colors.brandPrimary,
  },
  langButtonText: {
    color: colors.textPrimary,
    fontSize: typography.bodySize,
    fontWeight: '600',
  },
  langButtonTextActive: {
    color: colors.textOnBrand,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  cardTitle: {
    color: colors.textPrimary,
    fontSize: typography.titleSize,
    fontWeight: '700',
  },
  cardBody: {
    color: colors.textSecondary,
    fontSize: typography.bodySize,
    lineHeight: typography.bodySize * typography.lineHeightMultiplier,
  },
  metricBox: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metricLabel: {
    color: colors.textSecondary,
    fontSize: typography.captionSize,
  },
  metricValue: {
    color: colors.textPrimary,
    fontSize: typography.headingSize,
    fontWeight: '700',
    marginTop: spacing.xxs,
  },
  navPreview: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  navPreviewLabel: {
    color: colors.textSecondary,
    fontSize: typography.captionSize,
    marginBottom: spacing.xxs,
  },
  navPreviewText: {
    color: colors.textPrimary,
    fontSize: typography.bodySize,
    fontWeight: '500',
  },
});
