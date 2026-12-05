'use client';

import { useState, type FormEvent } from 'react';
import { createIdempotencyKey, formatUserFriendlyError } from '@dukaan-niti/api-client';
import {
  BUSINESS_TYPES,
  TAX_MODES,
  type BusinessType,
  type SupportedLanguage,
  type TaxMode,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

interface OnboardingViewProps {
  language: SupportedLanguage;
  onCompleted: (businessId: string) => Promise<void>;
  onCancel?: () => void;
  onSignOut?: () => Promise<void>;
}

export function OnboardingView({
  language,
  onCompleted,
  onCancel,
  onSignOut,
}: OnboardingViewProps) {
  const dict = getDictionary(language);
  const [tab, setTab] = useState<'create' | 'join' | 'demo'>('create');
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('kirana');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Pune');
  const [stateName, setStateName] = useState('Maharashtra');
  const [pincode, setPincode] = useState('');
  const [taxMode, setTaxMode] = useState<TaxMode>('none');
  const [gstin, setGstin] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreateShop(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { api } = getWebFirebase();
      const res = await api.createBusiness({
        name: name.trim(),
        businessType,
        address: address.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim() || undefined,
        defaultLanguage: language,
        taxMode,
        gstin: gstin.trim() || undefined,
        idempotencyKey: createIdempotencyKey('web_create'),
      });
      await onCompleted(res.business.id);
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoinShop(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { api } = getWebFirebase();
      const res = await api.acceptStaffInvite({ inviteCode: inviteCode.trim().toUpperCase() });
      await onCompleted(res.businessId);
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLaunchDemo() {
    setError(null);
    setSubmitting(true);
    try {
      const { api } = getWebFirebase();
      const res = await api.bootstrapDemoBusiness({
        preferredLanguage: language,
        idempotencyKey: createIdempotencyKey('web_demo'),
      });
      await onCompleted(res.business.id);
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-5 px-4 py-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: colors.brandPrimary }}>
            {dict.onboardingTitle}
          </h1>
          <p className="text-sm" style={{ color: colors.textSecondary }}>
            {dict.onboardingSubtitle}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-11 rounded-xl border px-4 text-sm font-semibold"
              style={{ borderColor: colors.border, backgroundColor: colors.surface }}
            >
              Back
            </button>
          )}
          {onSignOut && (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="min-h-11 rounded-xl border px-4 text-sm font-semibold"
              style={{ borderColor: colors.border, backgroundColor: colors.surface }}
            >
              {dict.signOutButton}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['create', dict.createShopTab],
            ['join', dict.joinShopTab],
            ['demo', dict.demoShopTab],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setError(null);
              setTab(id);
            }}
            className="min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold"
            style={{
              backgroundColor: tab === id ? colors.brandPrimary : colors.surface,
              color: tab === id ? colors.textOnBrand : colors.textPrimary,
              borderColor: tab === id ? colors.brandPrimary : colors.border,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl px-4 py-3 text-sm font-medium"
          style={{ backgroundColor: colors.dangerSoft, color: colors.danger }}
        >
          {error}
        </p>
      )}

      {tab === 'create' && (
        <form
          onSubmit={handleCreateShop}
          className="grid gap-4 rounded-2xl border p-6 sm:grid-cols-2"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
            {dict.shopNameLabel}
            <input
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Shree Ganesh Kirana & General Stores"
              className="min-h-11 rounded-xl border px-3"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            {dict.shopCategoryLabel}
            <select
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value as BusinessType)}
              className="min-h-11 rounded-xl border px-3"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            >
              {BUSINESS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {dict.businessTypes[t]}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            GST / Tax Mode
            <select
              value={taxMode}
              onChange={(e) => setTaxMode(e.target.value as TaxMode)}
              className="min-h-11 rounded-xl border px-3"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            >
              {TAX_MODES.map((m) => (
                <option key={m} value={m}>
                  {dict.taxModes[m]}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
            {dict.shopAddressLabel}
            <input
              required
              minLength={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Shop 4, Paud Road, Kothrud"
              className="min-h-11 rounded-xl border px-3"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            {dict.shopCityLabel}
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="min-h-11 rounded-xl border px-3"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            {dict.shopStateLabel}
            <input
              required
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="min-h-11 rounded-xl border px-3"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium">
            {dict.shopPincodeLabel}
            <input
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              placeholder="411038"
              pattern="\d{6}"
              className="min-h-11 rounded-xl border px-3"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            />
          </label>

          {taxMode !== 'none' && (
            <label className="flex flex-col gap-1 text-sm font-medium">
              GSTIN (15 characters)
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="27AABCU9603R1ZM"
                className="min-h-11 rounded-xl border px-3"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              />
            </label>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-11 rounded-xl px-4 text-base font-semibold sm:col-span-2"
            style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
          >
            {submitting ? dict.loadingLabel : dict.createShopButton}
          </button>
        </form>
      )}

      {tab === 'join' && (
        <form
          onSubmit={handleJoinShop}
          className="flex flex-col gap-4 rounded-2xl border p-6"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <label className="flex flex-col gap-1 text-sm font-medium">
            {dict.inviteCodeLabel}
            <input
              required
              minLength={6}
              maxLength={16}
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="AB12CD34"
              className="min-h-11 rounded-xl border px-3 font-mono text-base uppercase tracking-wider"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-11 rounded-xl px-4 text-base font-semibold"
            style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
          >
            {submitting ? dict.loadingLabel : dict.joinShopButton}
          </button>
        </form>
      )}

      {tab === 'demo' && (
        <div
          className="flex flex-col gap-4 rounded-2xl border p-6"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <p className="text-sm font-semibold">{dict.demoBannerTitle}</p>
          <p className="text-sm leading-6" style={{ color: colors.textSecondary }}>
            {dict.demoBannerBody}
          </p>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleLaunchDemo()}
            className="min-h-11 rounded-xl px-4 text-base font-semibold"
            style={{ backgroundColor: colors.brandAccent, color: colors.textOnBrand }}
          >
            {submitting ? dict.loadingLabel : dict.launchDemoButton}
          </button>
        </div>
      )}
    </main>
  );
}
