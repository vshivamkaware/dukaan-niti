'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createIdempotencyKey } from '@dukaan-niti/api-client';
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
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [payAmountInr, setPayAmountInr] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi' | 'card'>('upi');
  const [draftText, setDraftText] = useState<string | null>(null);
  const [reconcileInfo, setReconcileInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadKhata = useCallback(async () => {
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
      setError(err instanceof Error ? err.message : 'Unable to load khata.');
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
      setFeedback(`Payment recorded. Remaining balance: ${formatInr(res.updatedBalanceMinor)}`);
      await loadKhata();
      await onPaymentRecorded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
    }
  }

  async function handleReconcile(customerId: string) {
    setReconcileInfo(null);
    try {
      const { api } = getWebFirebase();
      const res = await api.reconcileCustomerBalance({ businessId, customerId });
      setReconcileInfo(
        `Authoritative ledger: ${formatInr(res.authoritativeMinor)} · In sync: ${res.inSync ? 'YES' : 'NO'}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reconciliation failed.');
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <h2 className="text-xl font-bold">{dict.khataDueListTitle}</h2>

      {feedback && (
        <div
          className="rounded-xl border px-4 py-3 text-sm"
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

      <div className="grid gap-5 lg:grid-cols-2">
        <section
          className="flex flex-col gap-3 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          <h3 className="font-bold">Customer Balances</h3>
          {customers.map((c) => (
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
                  className="min-h-10 rounded-lg border px-3 text-xs font-semibold"
                  style={{ borderColor: colors.border, backgroundColor: colors.surface }}
                >
                  {dict.reminderDraftButton}
                </button>
              )}
            </div>
          ))}
        </section>

        <section
          className="flex flex-col gap-4 rounded-2xl border p-5"
          style={{ backgroundColor: colors.surface, borderColor: colors.border }}
        >
          {selectedCustomer ? (
            <>
              <div className="flex items-center justify-between">
                <h3 className="font-bold">{selectedCustomer.name}</h3>
                <button
                  type="button"
                  onClick={() => void handleReconcile(selectedCustomer.id)}
                  className="text-xs font-semibold"
                  style={{ color: colors.brandPrimary }}
                >
                  Verify Ledger
                </button>
              </div>
              {reconcileInfo && <p className="text-xs">{reconcileInfo}</p>}

              <form onSubmit={handleRecordPayment} className="flex flex-wrap gap-2">
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={payAmountInr}
                  onChange={(e) => setPayAmountInr(e.target.value)}
                  placeholder="Amount (INR)"
                  className="min-h-11 flex-1 rounded-xl border px-3 text-sm"
                  style={{ borderColor: colors.border }}
                />
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as 'cash' | 'upi' | 'card')}
                  className="min-h-11 rounded-xl border px-3 text-sm"
                  style={{ borderColor: colors.border }}
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                </select>
                <button
                  type="submit"
                  className="min-h-11 rounded-xl px-4 text-sm font-semibold"
                  style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
                >
                  {dict.recordPaymentButton}
                </button>
              </form>
            </>
          ) : (
            <p className="text-sm" style={{ color: colors.textSecondary }}>
              Select a customer to record payment or view ledger.
            </p>
          )}

          {draftText && (
            <div
              className="rounded-xl border p-3 text-xs"
              style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}
            >
              <p className="font-bold">Reminder Draft (Not Sent):</p>
              <p className="mt-1">{draftText}</p>
            </div>
          )}

          <div>
            <h4 className="text-sm font-bold">Immutable Ledger Events</h4>
            <ul className="mt-2 flex flex-col gap-1.5 text-xs">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="flex justify-between rounded-lg border px-3 py-2"
                  style={{ borderColor: colors.border }}
                >
                  <span>
                    {ev.customerName} · {ev.eventType} ({ev.direction})
                  </span>
                  <strong>{formatInr(ev.amountMinor)}</strong>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
