import { describe, expect, it } from 'vitest';
import { colors, touchTargets } from './index';

describe('ui-tokens', () => {
  it('defines the required Dukaan-Niti semantic palette', () => {
    expect(colors.brandPrimary).toBe('#4C2BD9');
    expect(colors.brandAccent).toBe('#6338E8');
    expect(colors.brandSoft).toBe('#EEE9FF');
    expect(colors.surface).toBe('#FFFFFF');
    expect(colors.surfaceSubtle).toBe('#F7F6FC');
    expect(colors.textPrimary).toBe('#17152B');
    expect(colors.textSecondary).toBe('#68657A');
    expect(colors.border).toBe('#E7E4F0');
    expect(colors.success).toBe('#168A50');
    expect(colors.warning).toBe('#B96A00');
    expect(colors.danger).toBe('#C83232');
  });

  it('enforces accessible touch target minimums (>=44dp)', () => {
    expect(touchTargets.compactDp).toBeGreaterThanOrEqual(44);
    expect(touchTargets.minimumDp).toBeGreaterThanOrEqual(48);
  });
});
