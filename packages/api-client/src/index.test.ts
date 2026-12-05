import { describe, expect, it } from 'vitest';
import { formatUserFriendlyError, resolveFirebaseOptions, stripNullishDeep } from './index';

describe('api-client firebase options', () => {
  it('provides safe demo defaults when emulator mode is active', () => {
    const opts = resolveFirebaseOptions({ useEmulator: true, projectId: 'dukan-niti' });
    expect(opts.projectId).toBe('demo-dukaan-niti');
    expect(opts.apiKey).toBe('demo-api-key');
  });

  it('requires explicit config outside emulator mode', () => {
    expect(() => resolveFirebaseOptions({ useEmulator: false })).toThrow(
      /Missing required Firebase client configuration/,
    );
  });

  it('strips null and undefined values recursively while preserving numbers and false', () => {
    const cleaned = stripNullishDeep({
      businessId: 'biz_1',
      search: null,
      conversationId: undefined,
      limit: 0,
      includeInactive: false,
      nested: { a: 1, b: null, c: undefined },
      items: [{ x: 'ok', y: null }, null],
    });
    expect(cleaned).toEqual({
      businessId: 'biz_1',
      limit: 0,
      includeInactive: false,
      nested: { a: 1 },
      items: [{ x: 'ok' }],
    });
  });

  it('formats Zod JSON arrays and Firebase error messages for display', () => {
    const zodMsg = JSON.stringify([
      { code: 'invalid_type', path: ['conversationId'], message: 'Invalid input' },
    ]);
    expect(formatUserFriendlyError(new Error(zodMsg))).toBe('conversationId: Invalid input');
    expect(
      formatUserFriendlyError(
        new Error('FirebaseError: functions/permission-denied: Owner role required'),
      ),
    ).toBe('Owner role required');
  });
});
