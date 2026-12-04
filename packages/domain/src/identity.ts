import type { BusinessRole, CurrencyCode, Paise, SupportedLanguage, UserRole } from './index.js';

export const BUSINESS_TYPES = [
  'kirana',
  'general_store',
  'medical',
  'dairy',
  'bakery',
  'hardware',
  'other',
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const TAX_MODES = ['none', 'gst_regular', 'gst_composition'] as const;
export type TaxMode = (typeof TAX_MODES)[number];

export const INVITABLE_ROLES = [
  'business_admin',
  'manager',
  'cashier',
  'inventory_staff',
] as const satisfies readonly Exclude<BusinessRole, 'business_owner'>[];
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  phoneE164?: string;
  preferredLanguage: SupportedLanguage;
  status: 'active' | 'disabled';
  activeBusinessId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserMembershipSummary {
  businessId: string;
  businessName: string;
  businessType: BusinessType;
  role: BusinessRole;
  status: 'active' | 'revoked';
  isDemo: boolean;
  updatedAt: string;
}

export interface Business {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  address: string;
  city: string;
  state: string;
  pincode?: string;
  phone?: string;
  openingHours?: string;
  currency: CurrencyCode;
  timezone: 'Asia/Kolkata';
  defaultLanguage: SupportedLanguage;
  taxMode: TaxMode;
  gstin?: string;
  isDemo: boolean;
  demoLabel?: string;
  status: 'active' | 'suspended';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessMember {
  uid: string;
  businessId: string;
  displayName: string;
  email?: string;
  phoneE164?: string;
  role: BusinessRole;
  status: 'active' | 'revoked';
  invitedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffInvite {
  id: string;
  businessId: string;
  businessName: string;
  inviteCode: string;
  role: InvitableRole;
  targetEmail?: string;
  targetPhoneE164?: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  invitedBy: string;
  acceptedBy?: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummary {
  businessId: string;
  todaySalesMinor: Paise;
  paymentsReceivedMinor: Paise;
  creditGivenMinor: Paise;
  outstandingReceivablesMinor: Paise;
  expensesMinor: Paise;
  estimatedGrossProfitMinor: Paise;
  lowStockCount: number;
  expiryAlertCount: number;
  supplierAlertCount: number;
  isDemo: boolean;
  updatedAt: string;
}

export function canEditShopProfile(role: UserRole): boolean {
  return role === 'business_owner' || role === 'business_admin';
}

export function canViewStaffDirectory(role: UserRole): boolean {
  return role === 'business_owner' || role === 'business_admin' || role === 'manager';
}

export function canInviteRole(actorRole: BusinessRole, targetRole: InvitableRole): boolean {
  if (actorRole === 'business_owner') {
    return true;
  }
  if (actorRole === 'business_admin') {
    return targetRole !== 'business_admin';
  }
  return false;
}

export function canChangeMemberRole(
  actorRole: BusinessRole,
  currentTargetRole: BusinessRole,
  nextTargetRole: InvitableRole,
): boolean {
  if (currentTargetRole === 'business_owner') {
    return false;
  }
  return canInviteRole(actorRole, nextTargetRole);
}

export function canRevokeMember(
  actorUid: string,
  actorRole: BusinessRole,
  targetUid: string,
  targetRole: BusinessRole,
): boolean {
  if (actorUid === targetUid || targetRole === 'business_owner') {
    return false;
  }
  if (actorRole === 'business_owner') {
    return true;
  }
  if (actorRole === 'business_admin') {
    return targetRole !== 'business_admin';
  }
  return false;
}

export function slugifyShopName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'dukaan';
}
