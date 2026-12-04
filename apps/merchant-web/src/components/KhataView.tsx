'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BookOpen, CheckCircle2, Plus, Search } from 'lucide-react';
import { createIdempotencyKey, formatUserFriendlyError } from '@dukaan-niti/api-client';
import {
  buildPaymentReminderDraft,
  formatInr,
  rupeesToPaise,
  type Customer,
  type LedgerEvent,
  type SupportedLanguage,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

interface KhataViewProps {
  language: SupportedLanguage;
  businessId: string;
  shopName: string;
  onPaymentRecorded: () => Promise<void>;
}

export function KhataView({ language, businessId, shopName, onPaymentRecorded }: KhataViewProps) {
  const dict = getDictionary(language);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [payAmountInr, setPayAmountInr] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi' | 'card'>('upi');

  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [showAddCust, setShowAddCust] = useState(false);

  const [draftText, setDraftText] = useState<string | null>(null);
  const [reconcileInfo, setReconcileInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadKhata = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      const [custs, evs] = await Promise.all([
        api.listCustomers({ businessId, limit: 50 }),
        api.listLedgerEvents({
          businessId,
          customerId: selectedCustomer?.id,
          limit: 30,
        }),
      ]);
      setCustomers(custs);
      setEvents(evs);
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [businessId, selectedCustomer]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) await loadKhata();
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadKhata]);

  async function handleAddCustomer(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const { api } = getWebFirebase();
      const created = await api.upsertCustomer({
        businessId,
        name: newCustName.trim(),
        phoneE164: newCustPhone.trim(),
        preferredLanguage: language,
        communicationConsent: true,
        creditLimitMinor: 1000000,
        status: 'active',
      });
      setNewCustName('');
      setNewCustPhone('');
      setShowAddCust(false);
      setSelectedCustomer(created);
      setFeedback(`Added Khata account for ${created.name}.`);
      await loadKhata();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  }

  async function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
    if (!selectedCustomer) return;
    setError(null);
    setFeedback(null);
    try {
      const { api } = getWebFirebase();
      const res = await api.recordCustomerPayment({
        businessId,
        customerId: selectedCustomer.id,
        amountMinor: rupeesToPaise(Number(payAmountInr)),
        method: payMethod,
        idempotencyKey: createIdempotencyKey('web_pay'),
      });
      setPayAmountInr('');
      setFeedback(`Payment recorded. Updated balance: ${formatInr(res.updatedBalanceMinor)}`);
      await loadKhata();
      await onPaymentRecorded();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  }

  async function handleReconcile(customerId: string) {
    setReconcileInfo(null);
    try {
      const { api } = getWebFirebase();
      const res = await api.reconcileCustomerBalance({ businessId, customerId });
      setReconcileInfo(
        `Authoritative ledger: ${formatInr(res.authoritativeMinor)} · Synced: ${res.inSync ? 'YES' : 'NO'}`,
      );
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  }

  const filteredCustomers = customers.filter(
    (c) =>
      !searchTerm.trim() ||
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.phoneE164 ?? '').includes(searchTerm.trim()),
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">{dict.khataDueListTitle}</h2>
          <p className="text-xs" style={{ color: colors.textSecondary }}>
            Append-only customer credit ledger with reconciliation & polite reminder drafts
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddCust((v) => !v)}
          className="flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-bold"
          style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
        >
          <Plus className="h-4 w-4" />
          Add Customer
        </button>
      </div>

      {showAddCust && (
        <form
          onSubmit={handleAddCustomer}
          className="grid gap-3 rounded-2xl border p-4 sm:grid-cols-3"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <input
            required
            minLength={2}
            value={newCustName}
            onChange={(e) => setNewCustName(e.target.value)}
            placeholder="Customer full name"
            className="min-h-10 rounded-xl border px-3 text-sm"
            style={{ borderColor: colors.border }}
          />
          <input
            required
            value={newCustPhone}
            onChange={(e) => setNewCustPhone(e.target.value)}
            placeholder="+9198XXXXXXXX"
            className="min-h-10 rounded-xl border px-3 text-sm"
            style={{ borderColor: colors.border }}
          />
          <button
            type="submit"
            className="min-h-10 rounded-xl px-4 text-xs font-bold"
            style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
          >
            Save Customer
          </button>
        </form>
      )}

      {feedback && (
        <div
          className="rounded-xl border px-4 py-3 text-sm font-medium"
          style={{
            backgroundColor: colors.successSoft,
            borderColor: colors.success,
            color: colors.success,
          }}
        >
          {feedback}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border px-4 py-3 text-sm font-medium"
          style={{
            backgroundColor: colors.dangerSoft,
            borderColor: colors.danger,
            color: colors.danger,
          }}
        >
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section
          className="flex flex-col gap-3 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-bold">
              <BookOpen className="h-4 w-4" style={{ color: colors.brandPrimary }} />
              Customer Balances
            </h3>
            <span className="text-xs font-semibold" style={{ color: colors.textSecondary }}>
              {filteredCustomers.length} account(s)
            </span>
          </div>

          <label className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4"
              style={{ color: colors.textSecondary }}
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search customer name or phone..."
              className="min-h-10 w-full rounded-xl border pl-9 pr-3 text-xs"
              style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
            />
          </label>

          {loading ? (
            <p className="py-4 text-sm" style={{ color: colors.textSecondary }}>
              {dict.loadingLabel}
            </p>
          ) : filteredCustomers.length === 0 ? (
            <p className="py-4 text-sm" style={{ color: colors.textSecondary }}>
              No Khata customers found. Click &quot;Add Customer&quot; to open an account.
            </p>
          ) : (
            filteredCustomers.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"
                style={{
                  backgroundColor:
                    selectedCustomer?.id === c.id ? colors.brandSoft : colors.surfaceSubtle,
                  borderColor: selectedCustomer?.id === c.id ? colors.brandPrimary : colors.border,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCustomer(c);
                    setDraftText(null);
                    setReconcileInfo(null);
                  }}
                  className="text-left"
                >
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-xs" style={{ color: colors.textSecondary }}>
                    {dict.balanceLabel}: <strong>{formatInr(c.balanceProjectionMinor)}</strong>
                  </p>
                </button>
                {c.balanceProjectionMinor > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraftText(
                        buildPaymentReminderDraft({
                          shopName,
                          customerName: c.name,
                          balanceMinor: c.balanceProjectionMinor,
                          language: c.preferredLanguage,
                        }),
                      )
                    }
                    className="min-h-9 rounded-lg border px-3 text-xs font-semibold"
                    style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                  >
                    {dict.reminderDraftButton}
                  </button>
                )}
              </div>
            ))
          )}
        </section>

        <section
          className="flex flex-col gap-4 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          {selectedCustomer ? (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold">{selectedCustomer.name}</h3>
                  <p className="text-xs" style={{ color: colors.textSecondary }}>
                    Due: {formatInr(selectedCustomer.balanceProjectionMinor)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleReconcile(selectedCustomer.id)}
                  className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
                  style={{ borderColor: colors.border, color: colors.brandPrimary }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verify Ledger
                </button>
              </div>
              {reconcileInfo && (
                <p
                  className="rounded-lg px-3 py-1.5 text-xs font-medium"
                  style={{ backgroundColor: colors.successSoft, color: colors.success }}
                >
                  {reconcileInfo}
                </p>
              )}

              <form onSubmit={handleRecordPayment} className="flex flex-wrap gap-2">
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={payAmountInr}
                  onChange={(e) => setPayAmountInr(e.target.value)}
                  placeholder="Amount (₹)"
                  className="min-h-10 min-w-28 flex-1 rounded-xl border px-3 text-sm"
                  style={{ borderColor: colors.border }}
                />
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as 'cash' | 'upi' | 'card')}
                  className="min-h-10 rounded-xl border px-3 text-sm"
                  style={{ borderColor: colors.border }}
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                </select>
                <button
                  type="submit"
                  className="min-h-10 rounded-xl px-4 text-xs font-bold"
                  style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
                >
                  {dict.recordPaymentButton}
                </button>
              </form>
            </>
          ) : (
            <p className="text-sm" style={{ color: colors.textSecondary }}>
              Select a customer on the left to record a payment or verify ledger balance.
            </p>
          )}

          {draftText && (
            <div
              className="rounded-xl border p-3 text-xs"
              style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}
            >
              <p className="font-bold">Reminder Draft (Preview Only — Not Auto-Sent):</p>
              <p className="mt-1 whitespace-pre-wrap">{draftText}</p>
            </div>
          )}

          <div>
            <h4 className="text-sm font-bold">Immutable Ledger Events</h4>
            {events.length === 0 ? (
              <p className="mt-2 text-xs" style={{ color: colors.textSecondary }}>
                No Khata transactions recorded yet.
              </p>
            ) : (
              <ul className="mt-2 flex flex-col gap-1.5 text-xs">
                {events.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex justify-between rounded-xl border px-3 py-2"
                    style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
                  >
                    <div>
                      <span className="font-semibold uppercase">
                        {ev.eventType.replace(/_/g, ' ')}
                      </span>
                      {ev.reason && (
                        <p className="text-[11px]" style={{ color: colors.textSecondary }}>
                          {ev.reason}
                        </p>
                      )}
                    </div>
                    <span
                      className="font-bold"
                      style={{
                        color: ev.direction === 'credit' ? colors.success : colors.danger,
                      }}
                    >
                      {ev.direction === 'debit'
                        ? `+${formatInr(ev.amountMinor)}`
                        : `-${formatInr(ev.amountMinor)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
