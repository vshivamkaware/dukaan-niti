import { describe, expect, it } from 'vitest';
import { requireAuthActor } from './auth.js';
import { DomainHttpError, toHttpsError } from './errors.js';

describe('functions auth & error mapping', () => {
  it('throws unauthenticated when auth context is missing', () => {
    expect(() => requireAuthActor(undefined)).toThrow(DomainHttpError);
    const err = toHttpsError(new DomainHttpError('permission-denied', 'Denied'));
    expect(err.code).toBe('permission-denied');
  });

  it('extracts normalized actor email and uid', () => {
    const actor = requireAuthActor({
      uid: 'u_123',
      token: { email: 'Owner@Shop.IN', name: 'Asha' },
    });
    expect(actor).toEqual({
      uid: 'u_123',
      email: 'owner@shop.in',
      phoneE164: undefined,
      displayName: 'Asha',
    });
  });
});
