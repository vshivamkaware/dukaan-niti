import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  INVITABLE_ROLES,
  SUPPORTED_LANGUAGES,
  canEditShopProfile,
  canInviteRole,
  canRevokeMember,
  canViewStaffDirectory,
  type InvitableRole,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../../src/lib/firebase';

export default function MoreSettingsScreen() {
  const { language, setLanguage, context, refreshContext, setShowOnboarding, signOutUser } =
    useMerchantSession();
  const dict = getDictionary(language);
  const business = context?.activeBusiness;
  const membership = context?.activeMembership;

  const [shopName, setShopName] = useState(business?.name ?? '');
  const [address, setAddress] = useState(business?.address ?? '');
  const [inviteRole, setInviteRole] = useState<InvitableRole>('cashier');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!business || !membership) {
    return null;
  }

  const canEdit = canEditShopProfile(membership.role);
  const canSeeStaff = canViewStaffDirectory(membership.role);

  async function handleSaveProfile() {
    if (!business) return;
    setBusy(true);
    setFeedback(null);
    try {
      const { api } = getMobileFirebase();
      await api.updateShopProfile({
        businessId: business.id,
        name: shopName.trim(),
        businessType: business.businessType,
        address: address.trim(),
        city: business.city,
        state: business.state,
        pincode: business.pincode,
        phone: business.phone,
        openingHours: business.openingHours,
        defaultLanguage: language,
        taxMode: business.taxMode,
        gstin: business.gstin,
      });
      await refreshContext(business.id);
      setFeedback('Saved.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save.');
    } finally {
      setBusy(false);
    }
  }

  async function handleInvite() {
    if (!business) return;
    setBusy(true);
    setFeedback(null);
    try {
      const { api } = getMobileFirebase();
      const invite = await api.inviteStaff({
        businessId: business.id,
        role: inviteRole,
        expiresInHours: 72,
      });
      setGeneratedCode(invite.inviteCode);
      await refreshContext(business.id);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to invite.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(targetUid: string) {
    if (!business) return;
    setBusy(true);
    try {
      const { api } = getMobileFirebase();
      await api.revokeMember({ businessId: business.id, targetUid });
      await refreshContext(business.id);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to revoke member.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        {feedback && (
          <View style={styles.feedbackBox}>
            <Text style={styles.feedbackText}>{feedback}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{dict.chooseLanguageTitle}</Text>
          <View style={styles.rowWrap}>
            {SUPPORTED_LANGUAGES.map((lang) => {
              const active = lang === language;
              return (
                <Pressable
                  key={lang}
                  onPress={() => setLanguage(lang)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {getDictionary(lang).languageLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {context.memberships.length > 1 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Switch Shop</Text>
            {context.memberships.map((m) => (
              <Pressable
                key={m.businessId}
                onPress={() => void refreshContext(m.businessId)}
                style={[styles.shopRow, m.businessId === business.id && styles.shopRowActive]}
              >
                <Text style={styles.shopRowText}>
                  {m.isDemo ? `[DEMO] ${m.businessName}` : m.businessName} ({dict.roles[m.role]})
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{dict.shopProfileTitle}</Text>
          {!canEdit && <Text style={styles.warnText}>{dict.permissionDeniedMessage}</Text>}
          <TextInput
            editable={canEdit}
            value={shopName}
            onChangeText={setShopName}
            style={styles.input}
          />
          <TextInput
            editable={canEdit}
            value={address}
            onChangeText={setAddress}
            style={styles.input}
          />
          {canEdit && (
            <Pressable
              disabled={busy}
              onPress={() => void handleSaveProfile()}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{dict.saveShopProfileButton}</Text>
            </Pressable>
          )}
        </View>

        {canSeeStaff && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{dict.staffTitle}</Text>
            {canEdit && (
              <View style={styles.inviteBlock}>
                <View style={styles.rowWrap}>
                  {INVITABLE_ROLES.filter((r) => canInviteRole(membership.role, r)).map((r) => {
                    const active = r === inviteRole;
                    return (
                      <Pressable
                        key={r}
                        onPress={() => setInviteRole(r)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {dict.roles[r]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable
                  disabled={busy}
                  onPress={() => void handleInvite()}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>{dict.inviteStaffButton}</Text>
                </Pressable>
                {generatedCode && (
                  <View style={styles.codeBox}>
                    <Text style={styles.codeLabel}>{dict.staffInviteCreated}</Text>
                    <Text style={styles.codeValue}>{generatedCode}</Text>
                  </View>
                )}
              </View>
            )}

            {context.staffMembers.map((member) => (
              <View key={member.uid} style={styles.memberRow}>
                <View style={styles.flex}>
                  <Text style={styles.memberName}>{member.displayName}</Text>
                  <Text style={styles.memberMeta}>{dict.roles[member.role]}</Text>
                </View>
                {canRevokeMember(membership.uid, membership.role, member.uid, member.role) && (
                  <Pressable onPress={() => void handleRevoke(member.uid)} style={styles.revokeBtn}>
                    <Text style={styles.revokeText}>Revoke</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        )}

        <Pressable onPress={() => router.push('/bill-scanner')} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Bill Scanner & Margin Guard</Text>
        </Pressable>

        <Pressable onPress={() => router.push('/reports')} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Expenses & Financial Reports</Text>
        </Pressable>

        <Pressable onPress={() => router.push('/marketing')} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Marketing Studio</Text>
        </Pressable>

        <Pressable onPress={() => router.push('/customers')} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>{dict.customersTitle}</Text>
        </Pressable>

        <Pressable onPress={() => setShowOnboarding(true)} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>
            + {dict.createShopTab} / {dict.joinShopTab}
          </Text>
        </Pressable>

        <Pressable onPress={() => void signOutUser()} style={styles.signOutButton}>
          <Text style={styles.signOutText}>{dict.signOutButton}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  container: { padding: spacing.md, gap: spacing.md },
  flex: { flex: 1 },
  feedbackBox: {
    backgroundColor: colors.brandSoft,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  feedbackText: { color: colors.brandPrimary, fontWeight: '600' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: { color: colors.textPrimary, fontSize: typography.titleSize, fontWeight: '700' },
  warnText: { color: colors.warning, fontSize: typography.captionSize },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    minHeight: touchTargets.compactDp,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { color: colors.textPrimary, fontSize: typography.captionSize, fontWeight: '600' },
  chipTextActive: { color: colors.textOnBrand },
  shopRow: {
    minHeight: touchTargets.minimumDp,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  shopRowActive: { backgroundColor: colors.brandSoft, borderColor: colors.brandPrimary },
  shopRowText: { color: colors.textPrimary, fontWeight: '600' },
  input: {
    minHeight: touchTargets.minimumDp,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    color: colors.textPrimary,
  },
  primaryButton: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryButtonText: { color: colors.textOnBrand, fontWeight: '700' },
  inviteBlock: { gap: spacing.sm },
  codeBox: {
    backgroundColor: colors.brandSoft,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.xxs,
  },
  codeLabel: { color: colors.textPrimary, fontSize: typography.captionSize },
  codeValue: {
    color: colors.brandPrimary,
    fontSize: typography.headingSize,
    fontWeight: '700',
    letterSpacing: 2,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  memberName: { color: colors.textPrimary, fontWeight: '600' },
  memberMeta: { color: colors.textSecondary, fontSize: typography.captionSize },
  revokeBtn: {
    minHeight: touchTargets.compactDp,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  revokeText: { color: colors.danger, fontWeight: '600', fontSize: typography.captionSize },
  secondaryButton: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryButtonText: { color: colors.textPrimary, fontWeight: '600' },
  signOutButton: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.danger,
    justifyContent: 'center',
    alignItems: 'center',
  },
  signOutText: { color: colors.danger, fontWeight: '700' },
});
