import { z } from 'zod';
import { BUSINESS_TYPES, INVITABLE_ROLES, TAX_MODES } from '@dukaan-niti/domain';
import { IdempotencyKeySchema, LanguageSchema, PhoneE164Schema } from './primitives.js';

export const BusinessTypeSchema = z.enum(BUSINESS_TYPES);
export const TaxModeSchema = z.enum(TAX_MODES);
export const InvitableRoleSchema = z.enum(INVITABLE_ROLES);

export const BusinessIdSchema = z
  .string()
  .trim()
  .min(4)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, 'Invalid businessId format');

export const GstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format');

export const InviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6,12}$/, 'Invite code must be 6-12 alphanumeric characters');

export const UpsertUserProfileInputSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  preferredLanguage: LanguageSchema,
  phoneE164: PhoneE164Schema.optional(),
  activeBusinessId: BusinessIdSchema.optional(),
});
export type UpsertUserProfileInput = z.infer<typeof UpsertUserProfileInputSchema>;

export const CreateBusinessInputSchema = z.object({
  name: z.string().trim().min(2).max(100),
  businessType: BusinessTypeSchema,
  address: z.string().trim().min(4).max(240),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Pincode must be 6 digits')
    .optional(),
  phone: PhoneE164Schema.optional(),
  openingHours: z.string().trim().min(2).max(80).optional(),
  defaultLanguage: LanguageSchema,
  taxMode: TaxModeSchema.default('none'),
  gstin: GstinSchema.optional(),
  idempotencyKey: IdempotencyKeySchema,
});
export type CreateBusinessInput = z.infer<typeof CreateBusinessInputSchema>;

export const BootstrapDemoBusinessInputSchema = z.object({
  preferredLanguage: LanguageSchema.default('mr'),
  idempotencyKey: IdempotencyKeySchema,
});
export type BootstrapDemoBusinessInput = z.infer<typeof BootstrapDemoBusinessInputSchema>;

export const UpdateShopProfileInputSchema = z.object({
  businessId: BusinessIdSchema,
  name: z.string().trim().min(2).max(100),
  businessType: BusinessTypeSchema,
  address: z.string().trim().min(4).max(240),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Pincode must be 6 digits')
    .optional(),
  phone: PhoneE164Schema.optional(),
  openingHours: z.string().trim().min(2).max(80).optional(),
  defaultLanguage: LanguageSchema,
  taxMode: TaxModeSchema,
  gstin: GstinSchema.optional(),
});
export type UpdateShopProfileInput = z.infer<typeof UpdateShopProfileInputSchema>;

export const InviteStaffInputSchema = z.object({
  businessId: BusinessIdSchema,
  role: InvitableRoleSchema,
  targetEmail: z.string().trim().email().toLowerCase().optional(),
  targetPhoneE164: PhoneE164Schema.optional(),
  expiresInHours: z.number().int().min(1).max(168).default(72),
});
export type InviteStaffInput = z.infer<typeof InviteStaffInputSchema>;

export const AcceptStaffInviteInputSchema = z.object({
  inviteCode: InviteCodeSchema,
});
export type AcceptStaffInviteInput = z.infer<typeof AcceptStaffInviteInputSchema>;

export const UpdateMemberRoleInputSchema = z.object({
  businessId: BusinessIdSchema,
  targetUid: z.string().trim().min(3).max(128),
  nextRole: InvitableRoleSchema,
});
export type UpdateMemberRoleInput = z.infer<typeof UpdateMemberRoleInputSchema>;

export const RevokeMemberInputSchema = z.object({
  businessId: BusinessIdSchema,
  targetUid: z.string().trim().min(3).max(128),
});
export type RevokeMemberInput = z.infer<typeof RevokeMemberInputSchema>;

export const GetBusinessContextInputSchema = z.object({
  businessId: BusinessIdSchema.optional(),
});
export type GetBusinessContextInput = z.infer<typeof GetBusinessContextInputSchema>;
