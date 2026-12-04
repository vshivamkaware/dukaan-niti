'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  SUPPORTED_LANGUAGES,
  canSetCustomerCreditLimit,
  formatInr,
  rupeesToPaise,
  type BusinessMember,
  type Customer,
  type SupportedLanguage,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

interface CustomersViewProps {
  language: SupportedLanguage;
  businessId: string;
  membership: BusinessMember;
}

export function CustomersView({ language, businessId, membership }: CustomersViewProps) {
  const dict = getDictionary(language);
  const canSetCredit = canSetCustomerCreditLimit(membership.role);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [prefLang, setPrefLang] = useState<SupportedLanguage>('mr');
  const [consent, setConsent] = useState(false);
  const [creditLimitInr, setCreditLimitInr] = useState('0');
  const [saving, setSaving] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      const rows = await api.listCustomers({
        businessId,
        search: search.trim() || undefined,
        limit: 50,
      });
      setCustomers(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customers.');
    } finally {
      setLoading(false);
    }
  }, [businessId, search]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) {
        await loadCustomers();
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadCustomers]);

  async function handleSaveCustomer(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      await api.upsertCustomer({
        businessId,
        name: name.trim(),
        phoneE164: phone.trim() || undefined,
        preferredLanguage: prefLang,
        communicationConsent: consent,
        creditLimitMinor: canSetCredit ? rupeesToPaise(Number(creditLimitInr)) : 0,
        status: 'active',
      });
      setName('');
      setPhone('');
      setConsent(false);
      setCreditLimitInr('0');
      setShowForm(false);
      await loadCustomers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save customer.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{dict.customersTitle}</h2>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="min-h-11 rounded-xl px-4 text-sm font-semibold"
          style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
        >
          {dict.addCustomerButton}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: colors.dangerSoft,
            borderColor: colors.danger,
            color: colors.danger,
          }}
        >
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSaveCustomer}
          className="grid gap-3 rounded-2xl border p-5 sm:grid-cols-2"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <input
            required
            placeholder="Customer name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-11 rounded-xl border px-3"
            style={{ borderColor: colors.border }}
          />
          <input
            placeholder="Phone E.164 (e.g. +919822000111)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="min-h-11 rounded-xl border px-3"
            style={{ borderColor: colors.border }}
          />
          <select
            value={prefLang}
            onChange={(e) => setPrefLang(e.target.value as SupportedLanguage)}
            className="min-h-11 rounded-xl border px-3"
            style={{ borderColor: colors.border }}
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {getDictionary(l).languageLabel}
              </option>
            ))}
          </select>
          <label className="flex flex-col gap-1 text-xs font-medium">
            {dict.creditLimitLabel} (INR)
            <input
              type="number"
              min="0"
              disabled={!canSetCredit}
              value={creditLimitInr}
              onChange={(e) => setCreditLimitInr(e.target.value)}
              className="min-h-11 rounded-xl border px-3 text-sm disabled:opacity-60"
              style={{ borderColor: colors.border }}
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            {dict.consentGranted}
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-xl px-5 font-semibold"
              style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
            >
              {saving ? dict.loadingLabel : dict.addCustomerButton}
            </button>
          </div>
        </form>
      )}

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={dict.searchCustomersPlaceholder}
        className="min-h-11 rounded-xl border px-3.5 text-sm"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      />

      {loading ? (
        <p className="text-sm" style={{ color: colors.textSecondary }}>
          {dict.loadingLabel}
        </p>
      ) : customers.length === 0 ? (
        <div
          className="rounded-2xl border p-6 text-center text-sm"
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            color: colors.textSecondary,
          }}
        >
          No customers found yet.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {customers.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
              style={{ backgroundColor: colors.surface, borderColor: colors.border }}
            >
              <div>
                <p className="font-bold">{c.name}</p>
                <p className="text-xs" style={{ color: colors.textSecondary }}>
                  {c.phoneE164 ?? 'No phone'} ·{' '}
                  {c.communicationConsent ? dict.consentGranted : dict.consentNotGranted}
                </p>
              </div>
              <div className="text-right text-xs">
                <p>
                  {dict.balanceLabel}: <strong>{formatInr(c.balanceProjectionMinor)}</strong>
                </p>
                <p style={{ color: colors.textSecondary }}>
                  {dict.creditLimitLabel}: {formatInr(c.creditLimitMinor)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
