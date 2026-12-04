import { z } from 'zod';
import { BusinessIdSchema } from './identity.js';

export const RegisterPushTokenInputSchema = z.object({
  platform: z.enum(['android', 'web']),
  token: z.string().trim().min(16).max(512),
});
export type RegisterPushTokenInput = z.infer<typeof RegisterPushTokenInputSchema>;

export const ListNotificationsInputSchema = z.object({
  businessId: BusinessIdSchema,
  limit: z.number().int().min(1).max(50).default(20),
});
export type ListNotificationsInput = z.infer<typeof ListNotificationsInputSchema>;

export const MarkNotificationReadInputSchema = z.object({
  businessId: BusinessIdSchema,
  notificationId: z.string().trim().min(3).max(80),
});
export type MarkNotificationReadInput = z.infer<typeof MarkNotificationReadInputSchema>;

export const AdminListTenantsInputSchema = z.object({
  limit: z.number().int().min(1).max(100).default(50),
});
export type AdminListTenantsInput = z.infer<typeof AdminListTenantsInputSchema>;

export const AdminUpdateTenantConfigInputSchema = z.object({
  businessId: BusinessIdSchema,
  dailyAiQuota: z.number().int().min(1).max(10_000).optional(),
  suspended: z.boolean().optional(),
  reason: z.string().trim().min(3).max(200),
});
export type AdminUpdateTenantConfigInput = z.infer<typeof AdminUpdateTenantConfigInputSchema>;

export const AdminListAuditLogsInputSchema = z.object({
  limit: z.number().int().min(1).max(100).default(40),
});
export type AdminListAuditLogsInput = z.infer<typeof AdminListAuditLogsInputSchema>;
