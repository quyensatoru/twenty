// Twenty theme variables only (set up by BdThemeRoot), so the pages follow the
// host's fonts, sizes and light or dark theme.
export const BD_TOKENS = {
  fontFamily: 'var(--t-font-family)',
  textPrimary: 'var(--t-font-color-primary)',
  textSecondary: 'var(--t-font-color-secondary)',
  textTertiary: 'var(--t-font-color-tertiary)',
  textLight: 'var(--t-font-color-light)',
  background: 'var(--t-background-primary)',
  backgroundSecondary: 'var(--t-background-secondary)',
  backgroundTertiary: 'var(--t-background-tertiary)',
  backgroundHover: 'var(--t-background-transparent-light)',
  backgroundSelected: 'var(--t-accent-quaternary)',
  border: 'var(--t-border-color-medium)',
  borderLight: 'var(--t-border-color-light)',
  borderStrong: 'var(--t-border-color-strong)',
  accent: 'var(--t-color-blue)',
  danger: 'var(--t-color-red)',
  shadow: 'var(--t-box-shadow-strong)',
  shadowLight: 'var(--t-box-shadow-light)',
  radius: 'var(--t-border-radius-md)',
  radiusSmall: 'var(--t-border-radius-sm)',
  fontSizeSm: 'var(--t-font-size-sm)',
  fontSizeMd: 'var(--t-font-size-md)',
  fontSizeLg: 'var(--t-font-size-lg)',
  fontSizeXl: 'var(--t-font-size-xl)',
  fontWeightMedium: 'var(--t-font-weight-medium)',
  fontWeightSemiBold: 'var(--t-font-weight-semi-bold)',
} as const;

// Twenty's 4px grid; fractional steps exist in the theme but not as variables.
export const spacing = (units: number) =>
  Number.isInteger(units)
    ? `var(--t-spacing-${units})`
    : `calc(var(--t-spacing-1) * ${units})`;

// Step 3 is Twenty's soft tag background, step 11 its text, step 9 the solid.
export const readColorScale = (color: string) => ({
  soft: `var(--t-color-${color}3)`,
  ink: `var(--t-color-${color}11)`,
  solid: `var(--t-color-${color}9)`,
});

export const THIN_SCROLLBAR_STYLE = {
  scrollbarWidth: 'thin',
  scrollbarColor: 'var(--t-border-color-medium) transparent',
} as const;

export const ELLIPSIS_STYLE = {
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
} as const;
