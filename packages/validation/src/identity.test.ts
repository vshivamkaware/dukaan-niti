import { describe, expect, it } from 'vitest';
import {
  AcceptStaffInviteInputSchema,
  CreateBusinessInputSchema,
  InviteStaffInputSchema,
} from './identity';

describe('identity validation schemas', () => {
  it('validates create business payload with Indian shop defaults', () => {
    const parsed = CreateBusinessInputSchema.parse({
      name: 'Mahalaxmi Kirana Stores',
      businessType: 'kirana',
      address: 'Shop 4, FC Road, Shivajinagar',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411004',
      phone: '+919822012345',
      defaultLanguage: 'mr',
      taxMode: 'none',
      idempotencyKey: 'create_biz_20261205_001',
    });
    expect(parsed.city).toBe('Pune');
  });

  it('rejects assigning business_owner through staff invite schema', () => {
    expect(() =>
      InviteStaffInputSchema.parse({
        businessId: 'biz_1234',
        role: 'business_owner',
      }),
    ).toThrow();
  });

  it('normalizes invite codes to uppercase alphanumeric', () => {
    const parsed = AcceptStaffInviteInputSchema.parse({ inviteCode: 'ab12cd34' });
    expect(parsed.inviteCode).toBe('AB12CD34');
  });
});
