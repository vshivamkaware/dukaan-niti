import { describe, expect, it } from 'vitest';
import { getDictionary } from '@dukaan-niti/localization';

describe('merchant-web foundation', () => {
  it('resolves Marathi and English merchant titles', () => {
    expect(getDictionary('en').appName).toBe('Dukaan-Niti');
    expect(getDictionary('mr').appName).toBe('दुकान-नीती');
  });
});
