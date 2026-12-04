import { describe, expect, it } from 'vitest';
import { resolveFirebaseOptions } from './index';

describe('api-client firebase options', () => {
  it('provides safe demo defaults when emulator mode is active', () => {
    const opts = resolveFirebaseOptions({ useEmulator: true });
    expect(opts.projectId).toBe('demo-dukaan-niti');
    expect(opts.apiKey).toBe('demo-api-key');
  });

  it('requires explicit config outside emulator mode', () => {
    expect(() => resolveFirebaseOptions({ useEmulator: false })).toThrow(
      /Missing required Firebase client configuration/,
    );
  });
});
