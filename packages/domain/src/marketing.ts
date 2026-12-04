import { formatInr, type Paise, type SupportedLanguage } from './index.js';
import type { Customer } from './operations.js';

export const CAMPAIGN_GOALS = ['khata_reminder', 'festival_offer', 'new_stock', 'winback'] as const;
export type CampaignGoal = (typeof CAMPAIGN_GOALS)[number];

export interface CampaignRecipientDraft {
  customerId: string;
  customerName: string;
  phoneE164?: string;
  language: SupportedLanguage;
  balanceMinor: Paise;
  messageText: string;
  whatsappUrl?: string;
  sharedAt?: string;
}

export interface MarketingCampaign {
  id: string;
  businessId: string;
  title: string;
  goal: CampaignGoal;
  language: SupportedLanguage;
  offerHeadline: string;
  status: 'draft';
  recipients: CampaignRecipientDraft[];
  eligibleCount: number;
  skippedNoConsentCount: number;
  skippedCooldownCount: number;
  cooldownHours: number;
  createdBy: string;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export function buildWhatsAppShareUrl(
  phoneE164: string | undefined,
  message: string,
): string | undefined {
  if (!phoneE164) return undefined;
  const digits = phoneE164.replace(/\D/g, '');
  if (digits.length < 8) return undefined;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildLocalizedCampaignMessage(input: {
  shopName: string;
  customerName: string;
  language: SupportedLanguage;
  goal: CampaignGoal;
  offerHeadline: string;
  balanceMinor: Paise;
}): string {
  const { shopName, customerName, language, goal, offerHeadline, balanceMinor } = input;
  if (goal === 'khata_reminder') {
    const due = formatInr(balanceMinor);
    if (language === 'mr') {
      return `नमस्कार ${customerName}, ${shopName} तर्फे नम्र विनंती: आपली ${due} उधारी बाकी आहे. सोयीनुसार जमा करावी. धन्यवाद!`;
    }
    if (language === 'hi') {
      return `नमस्ते ${customerName}, ${shopName} से विनम्र निवेदन: आपका ${due} बकाया शेष है। कृपया सुविधा अनुसार जमा करें। धन्यवाद!`;
    }
    if (language === 'hinglish') {
      return `Namaste ${customerName}, ${shopName} se gentle reminder: aapka ${due} khata balance pending hai. Please clear when convenient. Dhanyavaad!`;
    }
    return `Hello ${customerName}, gentle reminder from ${shopName}: your pending khata balance is ${due}. Thank you!`;
  }

  if (language === 'mr') {
    return `नमस्कार ${customerName}, ${shopName} मध्ये स्वागत आहे! ${offerHeadline}. आजच दुकानाला भेट द्या.`;
  }
  if (language === 'hi') {
    return `नमस्ते ${customerName}, ${shopName} में आपका स्वागत है! ${offerHeadline}। आज ही पधारें।`;
  }
  if (language === 'hinglish') {
    return `Namaste ${customerName}, ${shopName} par khas offer: ${offerHeadline}. Aaj hi shop par visit karein!`;
  }
  return `Hello ${customerName}, special update from ${shopName}: ${offerHeadline}. Visit us today!`;
}

export function filterEligibleCampaignRecipients(input: {
  customers: Array<Customer & { lastMarketingDraftAt?: string }>;
  goal: CampaignGoal;
  now: Date;
  cooldownHours: number;
}): {
  eligible: Array<Customer & { lastMarketingDraftAt?: string }>;
  skippedNoConsentCount: number;
  skippedCooldownCount: number;
} {
  const eligible: Array<Customer & { lastMarketingDraftAt?: string }> = [];
  let skippedNoConsentCount = 0;
  let skippedCooldownCount = 0;
  const cooldownMs = Math.max(0, input.cooldownHours) * 3_600_000;
  const nowMs = input.now.getTime();

  for (const c of input.customers) {
    if (c.status !== 'active') continue;
    if (!c.communicationConsent) {
      skippedNoConsentCount += 1;
      continue;
    }
    if (input.goal === 'khata_reminder' && c.balanceProjectionMinor <= 0) {
      continue;
    }
    if (c.lastMarketingDraftAt && cooldownMs > 0) {
      const lastMs = Date.parse(c.lastMarketingDraftAt);
      if (Number.isFinite(lastMs) && nowMs - lastMs < cooldownMs) {
        skippedCooldownCount += 1;
        continue;
      }
    }
    eligible.push(c);
  }

  return { eligible, skippedNoConsentCount, skippedCooldownCount };
}
