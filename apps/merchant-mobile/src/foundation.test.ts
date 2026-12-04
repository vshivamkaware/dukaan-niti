import { describe, expect, it } from 'vitest';
import { getDictionary } from '@dukaan-niti/localization';

describe('merchant-mobile foundation', () => {
  it('provides localized tab labels in Marathi and Hinglish', () => {
    expect(getDictionary('mr').navInventory).toBe('मालसाठा');
    expect(getDictionary('hinglish').navKhata).toBe('Khata');
  });
});
