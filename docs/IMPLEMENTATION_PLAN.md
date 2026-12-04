# Implementation Plan — Phase 7: Merchant Growth (Marketing Studio)

## Goal
Implement a strictly draft-only, consent-aware Marketing Studio across `@dukaan-niti/domain`, `@dukaan-niti/validation`, Cloud Functions (`marketingService`), Firestore rules, Merchant Web (`MarketingStudioView`), and Merchant Mobile (`app/marketing.tsx`), featuring customer segmentation, Marathi/Hindi/Hinglish/English message copy generation, explicit opt-out filtering, frequency-cap cooldown enforcement, `wa.me` prefilled draft handoff URLs, and full audit logging.

## Included scope
1. **Domain & Validation (`@dukaan-niti/domain`, `@dukaan-niti/validation`):**
   - `CampaignGoal`, `MarketingCampaign`, `CampaignRecipientDraft`.
   - `filterEligibleCampaignRecipients(...)`: strictly excludes customers without `communicationConsent === true` and customers within the frequency-cap cooldown window.
   - `buildLocalizedCampaignMessage(...)` in Marathi, Hindi, Hinglish, and English + `buildWhatsAppShareUrl(phoneE164, text)`.
   - Zod schemas for `createCampaignDraft`, `markRecipientShared`, `listCampaignDrafts`.
2. **Cloud Functions (`functions/src/marketing/marketingService.ts`):**
   - `createCampaignDraft`, `markRecipientShared`, `listCampaignDrafts` guarded to `business_owner|business_admin|manager`.
   - Re-validates customer opt-in consent & frequency cap at handoff time and writes immutable `auditLogs` (never sends external WhatsApp/SMS automatically).
3. **Firestore Rules & UI:**
   - `marketingCampaigns/{campaignId}` read-only for `owner|admin|manager`; direct client writes denied.
   - Web `MarketingStudioView` & Mobile `app/marketing.tsx` with copy-to-clipboard / manual WhatsApp draft open buttons.

## Acceptance criteria (Verified 2026-12-05)
- [x] Unconsented (`communicationConsent === false`) customers are excluded from every campaign segment and rejected if explicitly targeted.
- [x] Frequency cap blocks repeated campaign handoff to the same customer inside the cooldown window.
- [x] Campaigns are strictly draft-only (never auto-sent) with localized Marathi/Hindi/Hinglish/English drafts and `wa.me` links.
- [x] `cashier` role is rejected with 403 on `createCampaignDraft` and blocked from reading `marketingCampaigns`.
- [x] Direct client writes to `marketingCampaigns` are denied by Firestore rules.
