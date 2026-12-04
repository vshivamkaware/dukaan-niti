import { z } from 'zod';
import { CAMPAIGN_GOALS } from '@dukaan-niti/domain';
import { IdempotencyKeySchema, LanguageSchema } from './primitives.js';
import { BusinessIdSchema } from './identity.js';

export const CampaignGoalSchema = z.enum(CAMPAIGN_GOALS);

export const CreateCampaignDraftInputSchema = z.object({
  businessId: BusinessIdSchema,
  title: z.string().trim().min(2).max(120),
  goal: CampaignGoalSchema,
  language: LanguageSchema,
  offerHeadline: z.string().trim().min(3).max(200),
  cooldownHours: z.number().int().min(0).max(720).default(48),
  idempotencyKey: IdempotencyKeySchema,
});
export type CreateCampaignDraftInput = z.infer<typeof CreateCampaignDraftInputSchema>;

export const MarkCampaignRecipientSharedInputSchema = z.object({
  businessId: BusinessIdSchema,
  campaignId: z.string().trim().min(3).max(64),
  customerId: z.string().trim().min(3).max(64),
});
export type MarkCampaignRecipientSharedInput = z.infer<
  typeof MarkCampaignRecipientSharedInputSchema
>;

export const ListCampaignDraftsInputSchema = z.object({
  businessId: BusinessIdSchema,
  limit: z.number().int().min(1).max(50).default(20),
});
export type ListCampaignDraftsInput = z.infer<typeof ListCampaignDraftsInputSchema>;
