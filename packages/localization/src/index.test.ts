import { describe, expect, it } from 'vitest';
import { SUPPORTED_LANGUAGES } from '@dukaan-niti/domain';
import { getDictionary, t } from './index';

describe('localization', () => {
  it('provides non-empty translations for all keys across mr, hi, hinglish, and en', () => {
    const baseKeys = Object.keys(getDictionary('en')) as Array<
      keyof ReturnType<typeof getDictionary>
    >;
    for (const lang of SUPPORTED_LANGUAGES) {
      const dict = getDictionary(lang);
      for (const key of baseKeys) {
        expect(dict[key].trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('renders Devanagari labels for Marathi and Hindi', () => {
    expect(t('mr', 'navKhata')).toBe('खाते');
    expect(t('hi', 'navInventory')).toBe('स्टॉक');
  });
});
