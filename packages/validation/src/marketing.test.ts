import { describe, expect, it } from 'vitest';
import {
  CreateCampaignDraftInputSchema,
  MarkCampaignRecipientSharedInputSchema,
} from './marketing.js';

describe('marketing validation schemas', () => {
  it('validates campaign draft creation & handoff tracking inputs', () => {
    const ok = CreateCampaignDraftInputSchema.parse({
      businessId: 'biz_1',
      title: 'Diwali Stock Alert',
      goal: 'festival_offer',
      language: 'mr',
      offerHeadline: 'ताजे इंद्रायणी तांदूळ स्टॉकमध्ये उपलब्ध',
      cooldownHours: 48,
      idempotencyKey: 'cmp_2026_12_0001',
    });
    expect(ok.cooldownHours).toBe(48);

    const mark = MarkCampaignRecipientSharedInputSchema.parse({
      businessId: 'biz_1',
      campaignId: 'cmp_1',
      customerId: 'cust_1',
    });
    expect(mark.customerId).toBe('cust_1');
  });
});
