/**
 * Dukaan-Niti semantic design tokens aligned with docs/UI_UX_SPEC.md.
 * Default light theme; admin theme adds a distinct accent header/surface cue.
 */
export const colors = {
  brandPrimary: '#4C2BD9',
  brandAccent: '#6338E8',
  brandSoft: '#EEE9FF',
  surface: '#FFFFFF',
  surfaceSubtle: '#F7F6FC',
  textPrimary: '#17152B',
  textSecondary: '#68657A',
  textOnBrand: '#FFFFFF',
  border: '#E7E4F0',
  success: '#168A50',
  successSoft: '#E7F6EE',
  warning: '#B96A00',
  warningSoft: '#FFF4E2',
  danger: '#C83232',
  dangerSoft: '#FCEAEA',
  adminHeader: '#17152B',
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const touchTargets = {
  minimumDp: 48,
  compactDp: 44,
} as const;

export const typography = {
  displaySize: 26,
  headingSize: 20,
  titleSize: 17,
  bodySize: 15,
  captionSize: 13,
  microSize: 12,
  lineHeightMultiplier: 1.4,
} as const;

export const themeTokens = {
  colors,
  spacing,
  radii,
  touchTargets,
  typography,
} as const;

export type ThemeTokens = typeof themeTokens;
