import type { BusinessType, PlatformRole, SupportedLanguage } from './index.js';

export type NotificationType = 'low_stock' | 'supplier_alert' | 'overdue_khata' | 'system';

export interface BusinessNotification {
  id: string;
  businessId: string;
  type: NotificationType;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'danger';
  read: boolean;
  createdAt: string;
  ephemeral?: boolean;
}

export interface PushTokenRegistration {
  id: string;
  uid: string;
  platform: 'android' | 'web';
  token: string;
  updatedAt: string;
}

export interface PlatformRoleRecord {
  uid: string;
  role: PlatformRole;
  status: 'active' | 'revoked';
  displayName?: string;
  updatedAt: string;
}

export interface PlatformTenantSummary {
  id: string;
  name: string;
  city: string;
  state: string;
  businessType: BusinessType;
  defaultLanguage: SupportedLanguage;
  isDemo: boolean;
  dailyAiQuota: number;
  suspended: boolean;
  createdAt: string;
}

export interface PlatformAuditRecord {
  id: string;
  actorUid: string;
  actorRole: PlatformRole;
  action: string;
  targetBusinessId?: string;
  metadata?: Record<string, string | number | boolean | null>;
  createdAt: string;
}
