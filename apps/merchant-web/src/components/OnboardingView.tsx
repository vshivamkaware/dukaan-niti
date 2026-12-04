'use client';

import { useState, type FormEvent } from 'react';
import {
  BUSINESS_TYPES,
  TAX_MODES,
  type BusinessType,
  type SupportedLanguage,
  type TaxMode,
} from '@dukaan-niti/domain';
import { createIdempotencyKey } from '@dukaan-niti/api-client';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

interface OnboardingViewProps {
  language: SupportedLanguage;
  onCompleted: (businessId: string) => Promise<void>;
  onCancel?: () => void;
}

export function OnboardingView({ language, onCompleted, onCancel }: OnboardingViewProps) {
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
      setError(err instanceof Error ? err.message : 'Failed to create shop.');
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
      setError(err instanceof Error ? err.message : 'Could not accept invite code.');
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
      setError(err instanceof Error ? err.message : 'Failed to start demo workspace.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <div
        className="rounded-2xl border p-6 shadow-xs"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">{dict.onboardingTitle}</h1>
            <p className="mt-1 text-sm" style={{ color: colors.textSecondary }}>
              {dict.onboardingSubtitle}
            </p>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-11 rounded-xl border px-3.5 text-sm font-medium"
              style={{ borderColor: colors.border }}
            >
              Back
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          {(
            [
              ['create', dict.createShopTab],
              ['join', dict.joinShopTab],
              ['demo', dict.demoShopTab],
            ] as const
          ).map(([key, label]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setError(null);
                  setTab(key);
                }}
                className="min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold"
                style={{
                  backgroundColor: active ? colors.brandPrimary : colors.surfaceSubtle,
                  color: active ? colors.textOnBrand : colors.textPrimary,
                  borderColor: active ? colors.brandPrimary : colors.border,
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border px-4 py-3 text-sm"
            style={{
              backgroundColor: colors.dangerSoft,
              borderColor: colors.danger,
              color: colors.danger,
            }}
          >
            {error}
          </div>
        )}

        {tab === 'create' && (
          <form onSubmit={handleCreateShop} className="mt-5 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {dict.shopNameLabel}
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Shree Ganesh Kirana"
                className="min-h-11 rounded-xl border px-3.5 py-2"
                style={{ borderColor: colors.border }}
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                {dict.shopCategoryLabel}
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                  className="min-h-11 rounded-xl border px-3 py-2"
                  style={{ borderColor: colors.border }}
                >
                  {BUSINESS_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Tax Mode
                <select
                  value={taxMode}
                  onChange={(e) => setTaxMode(e.target.value as TaxMode)}
                  className="min-h-11 rounded-xl border px-3 py-2"
                  style={{ borderColor: colors.border }}
                >
                  {TAX_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {taxMode !== 'none' && (
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                GSTIN (15 characters, optional)
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  className="min-h-11 rounded-xl border px-3.5 py-2 uppercase"
                  style={{ borderColor: colors.border }}
                />
              </label>
            )}

            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {dict.shopAddressLabel}
              <input
                type="text"
                required
                minLength={4}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop no, street, locality"
                className="min-h-11 rounded-xl border px-3.5 py-2"
                style={{ borderColor: colors.border }}
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                {dict.shopCityLabel}
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="min-h-11 rounded-xl border px-3.5 py-2"
                  style={{ borderColor: colors.border }}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                {dict.shopStateLabel}
                <input
                  type="text"
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="min-h-11 rounded-xl border px-3.5 py-2"
                  style={{ borderColor: colors.border }}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                {dict.shopPincodeLabel}
                <input
                  type="text"
                  pattern="\d{6}"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="411004"
                  className="min-h-11 rounded-xl border px-3.5 py-2"
                  style={{ borderColor: colors.border }}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 min-h-12 rounded-xl px-4 py-3 font-semibold disabled:opacity-60"
              style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
            >
              {submitting ? dict.loadingLabel : dict.createShopButton}
            </button>
          </form>
        )}

        {tab === 'join' && (
          <form onSubmit={handleJoinShop} className="mt-5 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {dict.inviteCodeLabel}
              <input
                type="text"
                required
                minLength={6}
                maxLength={12}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="e.g. K7M9P2XQ"
                className="min-h-11 rounded-xl border px-3.5 py-2 font-mono uppercase tracking-widest"
                style={{ borderColor: colors.border }}
              />
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-12 rounded-xl px-4 py-3 font-semibold disabled:opacity-60"
              style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
            >
              {submitting ? dict.loadingLabel : dict.joinShopButton}
            </button>
          </form>
        )}

        {tab === 'demo' && (
          <div className="mt-5 flex flex-col gap-4">
            <div
              className="rounded-xl border p-4"
              style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}
            >
              <p className="text-sm font-bold" style={{ color: colors.warning }}>
                {dict.demoBannerTitle}
              </p>
              <p className="mt-1 text-sm" style={{ color: colors.textPrimary }}>
                {dict.demoBannerBody}
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handleLaunchDemo}
              className="min-h-12 rounded-xl px-4 py-3 font-semibold disabled:opacity-60"
              style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
            >
              {submitting ? dict.loadingLabel : dict.launchDemoButton}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
