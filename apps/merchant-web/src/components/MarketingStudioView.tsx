'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatUserFriendlyError } from '@dukaan-niti/api-client';
import {
  CAMPAIGN_GOALS,
  formatInr,
  type BusinessMember,
  type CampaignGoal,
  type MarketingCampaign,
  type SupportedLanguage,
} from '@dukaan-niti/domain';
import { getDictionary } from '@dukaan-niti/localization';
import { colors } from '@dukaan-niti/ui-tokens';
import { getWebFirebase } from '../lib/firebase';

const GOAL_LABELS: Record<CampaignGoal, string> = {
  festival_offer: 'Festival & Seasonal Offer',
  khata_reminder: 'Polite Khata Due Reminder',
  new_stock: 'New Stock Arrival',
  winback: 'Customer Winback Offer',
};

export function MarketingStudioView({
  language,
  businessId,
  membership,
}: {
  language: SupportedLanguage;
  businessId: string;
  membership: BusinessMember;
}) {
  const dict = getDictionary(language);
  const canManageMarketing =
    membership.role === 'business_owner' ||
    membership.role === 'business_admin' ||
    membership.role === 'manager';

  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [title, setTitle] = useState('');
  const [goal, setGoal] = useState<CampaignGoal>('khata_reminder');
  const [offerHeadline, setOfferHeadline] = useState('Fresh Indrayani Rice & Festive Specials');
  const [cooldownHours, setCooldownHours] = useState('48');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadCampaigns = useCallback(async () => {
    if (!canManageMarketing) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      const rows = await api.listCampaignDrafts({ businessId, limit: 20 });
      setCampaigns(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load campaign drafts.');
    } finally {
      setLoading(false);
    }
  }, [businessId, canManageMarketing]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) await loadCampaigns();
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadCampaigns]);

  if (!canManageMarketing) {
    return (
      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <p className="text-sm font-semibold" style={{ color: colors.warning }}>
          {dict.permissionDeniedMessage}
        </p>
      </section>
    );
  }

  async function handleCreateDraft() {
    if (!title.trim() || !offerHeadline.trim()) {
      setError('Enter campaign title and offer headline.');
      return;
    }
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const { api } = getWebFirebase();
      const created = await api.createCampaignDraft({
        businessId,
        title: title.trim(),
        goal,
        language,
        offerHeadline: offerHeadline.trim(),
        cooldownHours: Math.max(0, Number(cooldownHours) || 48),
        idempotencyKey: `web_cmp_${Date.now()}`,
      });
      setTitle('');
      setFeedback(
        `Draft created with ${created.eligibleCount} eligible opted-in customer(s). Skipped ${created.skippedNoConsentCount} without consent, ${created.skippedCooldownCount} in cooldown.`,
      );
      await loadCampaigns();
    } catch (err) {
      setError(formatUserFriendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenDraft(campaignId: string, customerId: string, whatsappUrl?: string) {
    setBusy(true);
    setError(null);
    try {
      const { api } = getWebFirebase();
      await api.markCampaignRecipientShared({ businessId, campaignId, customerId });
      if (whatsappUrl) {
        window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
      }
      setFeedback('Manual handoff recorded under audit & frequency cap.');
      await loadCampaigns();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open recipient draft.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <h2 className="text-lg font-bold">{dict.navMarketing} (Consent-Aware Drafts)</h2>
        <p className="text-xs" style={{ color: colors.textSecondary }}>
          Only customers with explicit communication consent are included. Messages are prepared as
          drafts for manual WhatsApp/SMS sharing — never auto-sent.
        </p>

        {error && (
          <p
            className="mt-3 rounded-xl p-3 text-sm"
            style={{ backgroundColor: colors.dangerSoft, color: colors.danger }}
          >
            {error}
          </p>
        )}
        {feedback && (
          <p
            className="mt-3 rounded-xl p-3 text-sm"
            style={{ backgroundColor: colors.successSoft, color: colors.success }}
          >
            {feedback}
          </p>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Campaign Title (e.g. Weekend Khata Reminder)"
            className="min-h-10 rounded-xl border px-3 text-sm"
            style={{ borderColor: colors.border }}
          />
          <select
            value={goal}
            onChange={(e) => setGoal(e.target.value as CampaignGoal)}
            className="min-h-10 rounded-xl border px-3 text-sm"
            style={{ borderColor: colors.border }}
          >
            {CAMPAIGN_GOALS.map((g) => (
              <option key={g} value={g}>
                {GOAL_LABELS[g]}
              </option>
            ))}
          </select>
          <input
            value={offerHeadline}
            onChange={(e) => setOfferHeadline(e.target.value)}
            placeholder="Offer / Message Highlight"
            className="min-h-10 rounded-xl border px-3 text-sm"
            style={{ borderColor: colors.border }}
          />
          <input
            value={cooldownHours}
            onChange={(e) => setCooldownHours(e.target.value)}
            placeholder="Cooldown Hours (default 48)"
            className="min-h-10 rounded-xl border px-3 text-sm"
            style={{ borderColor: colors.border }}
          />
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleCreateDraft()}
          className="mt-4 min-h-11 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
          style={{ backgroundColor: colors.brandPrimary, color: colors.textOnBrand }}
        >
          {busy ? dict.loadingLabel : 'Generate Consent-Filtered Draft'}
        </button>
      </section>

      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <h3 className="text-base font-bold">Saved Draft Campaigns ({campaigns.length})</h3>
        {loading ? (
          <p className="mt-3 text-sm">{dict.loadingLabel}</p>
        ) : campaigns.length === 0 ? (
          <p className="mt-3 text-sm" style={{ color: colors.textSecondary }}>
            No marketing drafts generated yet.
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-4">
            {campaigns.map((cmp) => (
              <div
                key={cmp.id}
                className="rounded-xl border p-4"
                style={{ borderColor: colors.border, backgroundColor: colors.surfaceSubtle }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">
                    {cmp.title} · {cmp.goal.replaceAll('_', ' ').toUpperCase()}
                  </p>
                  <span className="text-xs" style={{ color: colors.textSecondary }}>
                    Eligible: {cmp.eligibleCount} · Skipped (No Consent):{' '}
                    {cmp.skippedNoConsentCount} · Skipped (Cooldown): {cmp.skippedCooldownCount}
                  </span>
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  {cmp.recipients.map((rec) => (
                    <div
                      key={rec.customerId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                      style={{ backgroundColor: colors.surface, borderColor: colors.border }}
                    >
                      <div className="flex-1">
                        <p className="font-semibold">
                          {rec.customerName}{' '}
                          {rec.balanceMinor > 0 ? `(Due: ${formatInr(rec.balanceMinor)})` : ''}
                        </p>
                        <p className="mt-1 text-xs" style={{ color: colors.textSecondary }}>
                          {rec.messageText}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy || Boolean(rec.sharedAt)}
                        onClick={() =>
                          void handleOpenDraft(cmp.id, rec.customerId, rec.whatsappUrl)
                        }
                        className="min-h-9 rounded-lg px-3 text-xs font-semibold disabled:opacity-60"
                        style={{
                          backgroundColor: rec.sharedAt ? colors.successSoft : colors.brandPrimary,
                          color: rec.sharedAt ? colors.success : colors.textOnBrand,
                        }}
                      >
                        {rec.sharedAt ? 'Draft Shared ✓' : 'Open WhatsApp Draft'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
