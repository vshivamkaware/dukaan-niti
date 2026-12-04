'use client';

import { useState, type FormEvent } from 'react';
import { formatUserFriendlyError } from '@dukaan-niti/api-client';
import {
  BUSINESS_TYPES,
  INVITABLE_ROLES,
  SUPPORTED_LANGUAGES,
  canChangeMemberRole,
  canEditShopProfile,
  canInviteRole,
  canRevokeMember,
  canViewStaffDirectory,
  type Business,
  type BusinessMember,
  type BusinessType,
  type InvitableRole,
  type StaffInvite,
  type SupportedLanguage,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

interface SettingsStaffViewProps {
  language: SupportedLanguage;
  business: Business;
  membership: BusinessMember;
  staffMembers: BusinessMember[];
  pendingInvites: StaffInvite[];
  onRefresh: () => Promise<void>;
  onChangeLanguage: (lang: SupportedLanguage) => void;
}

export function SettingsStaffView({
  language,
  business,
  membership,
  staffMembers,
  pendingInvites,
  onRefresh,
  onChangeLanguage,
}: SettingsStaffViewProps) {
  const dict = getDictionary(language);
  const canEdit = canEditShopProfile(membership.role);
  const canSeeStaff = canViewStaffDirectory(membership.role);

  const [name, setName] = useState(business.name);
  const [businessType, setBusinessType] = useState<BusinessType>(business.businessType);
  const [address, setAddress] = useState(business.address);
  const [city, setCity] = useState(business.city);
  const [stateName, setStateName] = useState(business.state);
  const [defaultLang, setDefaultLang] = useState<SupportedLanguage>(business.defaultLanguage);
  const [savingProfile, setSavingProfile] = useState(false);

  const [inviteRole, setInviteRole] = useState<InvitableRole>('cashier');
  const [inviteEmail, setInviteEmail] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);

  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSavingProfile(true);
    try {
      const { api } = getWebFirebase();
      await api.updateShopProfile({
        businessId: business.id,
        name: name.trim(),
        businessType,
        address: address.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: business.pincode,
        phone: business.phone,
        openingHours: business.openingHours,
        defaultLanguage: defaultLang,
        taxMode: business.taxMode,
        gstin: business.gstin,
      });
      onChangeLanguage(defaultLang);
      await onRefresh();
      setFeedback({ kind: 'success', text: 'Shop profile saved.' });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: formatUserFriendlyError(err),
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleInviteStaff(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setGeneratedCode(null);
    setInviting(true);
    try {
      const { api } = getWebFirebase();
      const invite = await api.inviteStaff({
        businessId: business.id,
        role: inviteRole,
        targetEmail: inviteEmail.trim() || undefined,
        expiresInHours: 72,
      });
      setGeneratedCode(invite.inviteCode);
      setInviteEmail('');
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to invite staff.',
      });
    } finally {
      setInviting(false);
    }
  }

  async function handleRoleChange(targetUid: string, nextRole: InvitableRole) {
    setFeedback(null);
    try {
      const { api } = getWebFirebase();
      await api.updateMemberRole({ businessId: business.id, targetUid, nextRole });
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to update role.',
      });
    }
  }

  async function handleRevoke(targetUid: string) {
    setFeedback(null);
    try {
      const { api } = getWebFirebase();
      await api.revokeMember({ businessId: business.id, targetUid });
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to revoke member.',
      });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {feedback && (
        <div
          role="status"
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: feedback.kind === 'success' ? colors.successSoft : colors.dangerSoft,
            borderColor: feedback.kind === 'success' ? colors.success : colors.danger,
            color: feedback.kind === 'success' ? colors.success : colors.danger,
          }}
        >
          {feedback.text}
        </div>
      )}

      <section
        className="rounded-2xl border p-6"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <h2 className="text-lg font-bold">{dict.shopProfileTitle}</h2>
        {!canEdit && (
          <p className="mt-2 text-sm" style={{ color: colors.warning }}>
            {dict.permissionDeniedMessage}
          </p>
        )}

        <form onSubmit={handleSaveProfile} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
            {dict.shopNameLabel}
            <input
              type="text"
              disabled={!canEdit}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-11 rounded-xl border px-3 py-2 disabled:opacity-60"
              style={{ borderColor: colors.border }}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            {dict.shopCategoryLabel}
            <select
              disabled={!canEdit}
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value as BusinessType)}
              className="min-h-11 rounded-xl border px-3 py-2 disabled:opacity-60"
              style={{ borderColor: colors.border }}
            >
              {BUSINESS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {dict.businessTypes[t]}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Default Language
            <select
              disabled={!canEdit}
              value={defaultLang}
              onChange={(e) => setDefaultLang(e.target.value as SupportedLanguage)}
              className="min-h-11 rounded-xl border px-3 py-2 disabled:opacity-60"
              style={{ borderColor: colors.border }}
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {getDictionary(l).languageLabel}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
            {dict.shopAddressLabel}
            <input
              type="text"
              disabled={!canEdit}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="min-h-11 rounded-xl border px-3 py-2 disabled:opacity-60"
              style={{ borderColor: colors.border }}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            {dict.shopCityLabel}
            <input
              type="text"
              disabled={!canEdit}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="min-h-11 rounded-xl border px-3 py-2 disabled:opacity-60"
              style={{ borderColor: colors.border }}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            {dict.shopStateLabel}
            <input
              type="text"
              disabled={!canEdit}
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="min-h-11 rounded-xl border px-3 py-2 disabled:opacity-60"
              style={{ borderColor: colors.border }}
            />
          </label>

          {canEdit && (
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-11 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-60"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                {savingProfile ? dict.loadingLabel : dict.saveShopProfileButton}
              </button>
            </div>
          )}
        </form>
      </section>

      {canSeeStaff && (
        <section
          className="rounded-2xl border p-6"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <h2 className="text-lg font-bold">{dict.staffTitle}</h2>

          {canEdit && (
            <form onSubmit={handleInviteStaff} className="mt-4 flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-sm font-medium">
                Role
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as InvitableRole)}
                  className="min-h-11 rounded-xl border px-3 py-2"
                  style={{ borderColor: colors.border }}
                >
                  {INVITABLE_ROLES.filter((r) => canInviteRole(membership.role, r)).map((r) => (
                    <option key={r} value={r}>
                      {dict.roles[r]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex min-w-52 flex-1 flex-col gap-1 text-sm font-medium">
                Staff Email (optional lock)
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="optional@email.com"
                  className="min-h-11 rounded-xl border px-3 py-2"
                  style={{ borderColor: colors.border }}
                />
              </label>

              <button
                type="submit"
                disabled={inviting}
                className="min-h-11 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60"
                style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
              >
                {inviting ? dict.loadingLabel : dict.inviteStaffButton}
              </button>
            </form>
          )}

          {generatedCode && (
            <div
              className="mt-4 rounded-xl border p-4"
              style={{ backgroundColor: colors.brandSoft, borderColor: colors.brandPrimary }}
            >
              <p className="text-sm font-medium">{dict.staffInviteCreated}</p>
              <p
                className="mt-1 font-mono text-xl font-bold tracking-widest"
                style={{ color: colors.brandPrimary }}
              >
                {generatedCode}
              </p>
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2">
            {staffMembers.map((member) => (
              <div
                key={member.uid}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
                style={{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border }}
              >
                <div>
                  <p className="font-semibold">{member.displayName}</p>
                  <p className="text-xs" style={{ color: colors.textSecondary }}>
                    {member.email ?? member.uid} · {dict.roles[member.role]}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {canEdit &&
                    member.role !== 'business_owner' &&
                    canChangeMemberRole(membership.role, member.role, 'cashier') && (
                      <select
                        aria-label={`Change role for ${member.displayName}`}
                        value={member.role}
                        onChange={(e) =>
                          void handleRoleChange(member.uid, e.target.value as InvitableRole)
                        }
                        className="min-h-10 rounded-lg border px-2 text-xs"
                        style={{ borderColor: colors.border }}
                      >
                        {INVITABLE_ROLES.filter((r) => canInviteRole(membership.role, r)).map(
                          (r) => (
                            <option key={r} value={r}>
                              {dict.roles[r]}
                            </option>
                          ),
                        )}
                      </select>
                    )}

                  {canRevokeMember(membership.uid, membership.role, member.uid, member.role) && (
                    <button
                      type="button"
                      onClick={() => void handleRevoke(member.uid)}
                      className="min-h-10 rounded-lg border px-3 text-xs font-semibold"
                      style={{ borderColor: colors.danger, color: colors.danger }}
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {pendingInvites.length > 0 && (
            <div className="mt-5">
              <p
                className="text-xs font-semibold uppercase"
                style={{ color: colors.textSecondary }}
              >
                Pending Invites
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {pendingInvites.map((inv) => (
                  <span
                    key={inv.id}
                    className="rounded-lg border px-3 py-1.5 font-mono text-xs"
                    style={{ borderColor: colors.border }}
                  >
                    {inv.inviteCode} ({dict.roles[inv.role]})
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
