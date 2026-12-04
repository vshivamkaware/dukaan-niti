import { describe, expect, it } from 'vitest';
import { BUSINESS_ROLES, SUPPORTED_LANGUAGES } from '@dukaan-niti/domain';
import { getDictionary, t } from './index';

describe('localization', () => {
  it('provides non-empty translations for all keys and roles across mr, hi, hinglish, and en', () => {
    const enDict = getDictionary('en');
    const stringKeys = (Object.keys(enDict) as Array<keyof typeof enDict>).filter(
      (k) => k !== 'roles',
    ) as Array<Exclude<keyof typeof enDict, 'roles'>>;

    for (const lang of SUPPORTED_LANGUAGES) {
      const dict = getDictionary(lang);
      for (const key of stringKeys) {
        expect(dict[key].trim().length).toBeGreaterThan(0);
      }
      for (const role of BUSINESS_ROLES) {
        expect(dict.roles[role].trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('renders Devanagari labels for Marathi and Hindi', () => {
    expect(t('mr', 'navKhata')).toBe('खाते');
    expect(t('hi', 'navInventory')).toBe('स्टॉक');
  });
});
