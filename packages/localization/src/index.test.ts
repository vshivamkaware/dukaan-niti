import { describe, expect, it } from 'vitest';
import { BUSINESS_ROLES, SUPPORTED_LANGUAGES } from '@dukaan-niti/domain';
import { getDictionary, t } from './index';

describe('localization', () => {
  it('provides non-empty translations for all keys, categories, business types, tax modes, and roles across mr, hi, hinglish, and en', () => {
    const enDict = getDictionary('en');
    const nestedKeys = new Set(['roles', 'categories', 'businessTypes', 'taxModes']);
    const stringKeys = (Object.keys(enDict) as Array<keyof typeof enDict>).filter(
      (k) => !nestedKeys.has(k),
    ) as Array<Exclude<keyof typeof enDict, 'roles' | 'categories' | 'businessTypes' | 'taxModes'>>;

    for (const lang of SUPPORTED_LANGUAGES) {
      const dict = getDictionary(lang);
      for (const key of stringKeys) {
        expect(dict[key].trim().length).toBeGreaterThan(0);
      }
      for (const role of BUSINESS_ROLES) {
        expect(dict.roles[role].trim().length).toBeGreaterThan(0);
      }
      for (const val of Object.values(dict.categories)) {
        expect(val.trim().length).toBeGreaterThan(0);
      }
      for (const val of Object.values(dict.businessTypes)) {
        expect(val.trim().length).toBeGreaterThan(0);
      }
      for (const val of Object.values(dict.taxModes)) {
        expect(val.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('renders Devanagari labels for Marathi and Hindi', () => {
    expect(t('mr', 'navKhata')).toBe('खाते');
    expect(t('hi', 'navInventory')).toBe('स्टॉक');
  });
});
