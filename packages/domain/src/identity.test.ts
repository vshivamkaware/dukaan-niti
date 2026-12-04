import { describe, expect, it } from 'vitest';
import {
  canChangeMemberRole,
  canEditShopProfile,
  canInviteRole,
  canRevokeMember,
  slugifyShopName,
} from './identity';

describe('identity & RBAC helpers', () => {
  it('enforces least-privilege role hierarchy for shop settings and invites', () => {
    expect(canEditShopProfile('business_owner')).toBe(true);
    expect(canEditShopProfile('business_admin')).toBe(true);
    expect(canEditShopProfile('manager')).toBe(false);
    expect(canEditShopProfile('cashier')).toBe(false);

    expect(canInviteRole('business_owner', 'business_admin')).toBe(true);
    expect(canInviteRole('business_admin', 'business_admin')).toBe(false);
    expect(canInviteRole('business_admin', 'cashier')).toBe(true);
    expect(canInviteRole('manager', 'cashier')).toBe(false);
  });

  it('prevents demoting or revoking business_owner or self', () => {
    expect(canChangeMemberRole('business_owner', 'business_owner', 'manager')).toBe(false);
    expect(canChangeMemberRole('business_admin', 'cashier', 'business_admin')).toBe(false);
    expect(canChangeMemberRole('business_owner', 'cashier', 'manager')).toBe(true);

    expect(canRevokeMember('u1', 'business_owner', 'u1', 'business_owner')).toBe(false);
    expect(canRevokeMember('u2', 'business_admin', 'u1', 'business_owner')).toBe(false);
    expect(canRevokeMember('u2', 'business_admin', 'u3', 'business_admin')).toBe(false);
    expect(canRevokeMember('u2', 'business_admin', 'u4', 'cashier')).toBe(true);
  });

  it('generates clean URL slugs for shop names', () => {
    expect(slugifyShopName('Shree Ganesh Kirana, Pune!')).toBe('shree-ganesh-kirana-pune');
    expect(slugifyShopName('   ')).toBe('dukaan');
  });
});
