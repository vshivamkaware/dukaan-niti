import { describe, expect, it } from 'vitest';
import { PLATFORM_ROLES } from '@dukaan-niti/domain';

describe('platform-admin foundation', () => {
  it('defines strict platform roles separate from merchant roles', () => {
    expect(PLATFORM_ROLES).toEqual(['platform_owner', 'platform_admin', 'support_agent']);
  });
});
