import { describe, expect, it } from 'vitest';
import {
  buildLocalizedCampaignMessage,
  buildWhatsAppShareUrl,
  filterEligibleCampaignRecipients,
} from './marketing.js';
import type { Customer } from './operations.js';

describe('marketing domain consent & frequency-cap rules', () => {
  const base: Customer & { lastMarketingDraftAt?: string } = {
    id: 'c1',
    businessId: 'b1',
    name: 'Ramesh',
    normalizedName: 'ramesh',
    phoneE164: '+919822001122',
    preferredLanguage: 'mr',
    communicationConsent: true,
    creditLimitMinor: 100000,
    balanceProjectionMinor: 25000,
    status: 'active',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  it('strictly excludes opted-out customers and customers inside frequency cap cooldown', () => {
    const now = new Date('2026-12-05T12:00:00.000Z');
    const customers = [
      base,
      { ...base, id: 'c2', name: 'Opted Out', communicationConsent: false },
      {
        ...base,
        id: 'c3',
        name: 'Recent Contact',
        lastMarketingDraftAt: '2026-12-05T06:00:00.000Z',
      },
    ];

    const res = filterEligibleCampaignRecipients({
      customers,
      goal: 'khata_reminder',
      now,
      cooldownHours: 48,
    });
    expect(res.eligible.map((c) => c.id)).toEqual(['c1']);
    expect(res.skippedNoConsentCount).toBe(1);
    expect(res.skippedCooldownCount).toBe(1);
  });

  it('builds localized Marathi draft and prefilled WhatsApp share URL', () => {
    const msg = buildLocalizedCampaignMessage({
      shopName: 'Pune Super Kirana',
      customerName: 'Ramesh',
      language: 'mr',
      goal: 'festival_offer',
      offerHeadline: 'दिवाळी साखर ₹42/kg खास ऑफर',
      balanceMinor: 0,
    });
    expect(msg).toContain('दिवाळी साखर');
    const url = buildWhatsAppShareUrl('+919822001122', msg);
    expect(url).toMatch(/^https:\/\/wa\.me\/919822001122\?text=/);
  });
});
