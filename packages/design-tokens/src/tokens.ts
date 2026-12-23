/**
 * DentaCarve design tokens — the ONE source of truth for colour, type, radii,
 * spacing and shadows. Web (CSS variables / Tailwind), React Native and
 * reports/PDF/email are all generated from this file.
 *
 * Source: design/project/brand/StyleGuide.dc.html and design/project/Piece-3lcv.dc.html
 * (brand style board v0.1). Palette rule from the board: dark forest bands mixed
 * with soft mint surfaces; lime is for action and speed (rush). Never pure white
 * (#FFFFFF) or pure black (#000000); never white text on lime.
 */

/** Raw palette, named exactly as on the style board. */
export const palette = {
  forest950: '#04221C',
  forest900: '#062E26',
  forest800: '#0A3D32',
  forest700: '#0F5240',
  forest600: '#17684F',
  emerald500: '#1F8A5E',
  lime500: '#8FD14F', // button gradient end stop
  lime400: '#B8E655',
  lime300: '#D4F08A',
  lime200: '#E9F8C4',
  /** "Page ground" */
  ground: '#E8EFEA',
  /** "Card" */
  card: '#F4F8F3',
  /** "Raised card" */
  raisedCard: '#FBFDF9',
  /** "Border" */
  border: '#D3DFD6',
  /** "Ink" */
  ink: '#0B1F1A',
  /** "Muted on light" */
  mutedOnLight: '#3E5A51',
  /** "Muted on dark" (on solid forest) */
  mutedOnDark: '#B9D3C7',
  /** Muted text on the dark-card gradient */
  mutedOnGradient: '#D5E8DE',
  /** "Text on dark" */
  textOnDark: '#EAF5EE',
  // Status pairs
  successText: '#17684F',
  successBg: '#DDF2E6',
  successIcon: '#1F8A5E',
  warningText: '#9A4507',
  warningBg: '#FEF0D7',
  warningIcon: '#B45309',
  dangerText: '#B42318',
  dangerBg: '#FDE5E2',
} as const;

export type PaletteName = keyof typeof palette;

/** Semantic roles. Apps use these, not the raw palette. */
export const color = {
  bg: palette.ground,
  ground: palette.ground,
  surface: palette.card,
  surfaceRaised: palette.raisedCard,
  surfaceDark: palette.forest800,
  surfaceDarkDeep: palette.forest950,
  border: palette.border,
  ink: palette.ink,
  inkMuted: palette.mutedOnLight,
  onDark: palette.textOnDark,
  onDarkMuted: palette.mutedOnDark,
  onDarkMutedGradient: palette.mutedOnGradient,
  link: palette.forest700,
  linkHover: palette.forest950,
  /** Primary brand colour (forest) — secondary buttons, headings on light. */
  primary: palette.forest800,
  onPrimary: palette.textOnDark,
  /** Accent = lime = speed / rush / the one primary action per view. Ink text only. */
  accent: palette.lime400,
  accentStrong: palette.lime500,
  accentSoft: palette.lime200,
  onAccent: palette.ink,
  focusBorder: palette.emerald500,
  focusRing: 'rgba(184, 230, 85, 0.55)',
  success: palette.successText,
  successBg: palette.successBg,
  successIcon: palette.successIcon,
  warning: palette.warningText,
  warningBg: palette.warningBg,
  warningIcon: palette.warningIcon,
  danger: palette.dangerText,
  dangerBg: palette.dangerBg,
  rush: palette.ink,
  rushBg: palette.lime400,
} as const;

export type ColorRole = keyof typeof color;

export interface GradientStop {
  color: string;
  /** 0..1 */
  position: number;
}
export interface Gradient {
  angleDeg: number;
  stops: readonly GradientStop[];
}

export const gradient = {
  hero: {
    angleDeg: 135,
    stops: [
      { color: palette.forest950, position: 0 },
      { color: palette.forest700, position: 0.45 },
      { color: palette.emerald500, position: 0.7 },
      { color: palette.lime400, position: 1 },
    ],
  },
  button: {
    angleDeg: 90,
    stops: [
      { color: palette.lime400, position: 0 },
      { color: palette.lime500, position: 1 },
    ],
  },
  darkCard: {
    angleDeg: 160,
    stops: [
      { color: palette.forest800, position: 0 },
      { color: palette.forest600, position: 1 },
    ],
  },
} as const satisfies Record<string, Gradient>;

/** Radii in px. Cards 20–32, pills/capsules 999. */
export const radius = {
  none: 0,
  sm: 8,
  md: 14,
  card: 20,
  cardLg: 26,
  sheet: 32,
  pill: 999,
} as const;

/** 4-pt spacing scale, px. */
export const spacing = {
  0: 0,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
  20: 80,
} as const;

export const fontFamily = {
  heading: ['Sora', 'Inter', 'system-ui', 'sans-serif'],
  body: ['Inter', 'system-ui', 'sans-serif'],
} as const;

/** React Native font family names (as registered from the font files). */
export const nativeFontFamily = {
  heading500: 'Sora-Medium',
  heading600: 'Sora-SemiBold',
  heading700: 'Sora-Bold',
  body400: 'Inter-Regular',
  body500: 'Inter-Medium',
  body600: 'Inter-SemiBold',
  body700: 'Inter-Bold',
} as const;

export interface TypeStyle {
  family: 'heading' | 'body';
  weight: 400 | 500 | 600 | 700;
  size: number;
  lineHeight: number;
  letterSpacingEm?: number;
  uppercase?: boolean;
}

/** Type scale from the style board (size / line-height in px). */
export const typeScale = {
  display: { family: 'heading', weight: 700, size: 64, lineHeight: 68, letterSpacingEm: -0.02 },
  h1: { family: 'heading', weight: 700, size: 40, lineHeight: 44, letterSpacingEm: -0.01 },
  h2: { family: 'heading', weight: 600, size: 28, lineHeight: 34 },
  h3: { family: 'heading', weight: 600, size: 20, lineHeight: 26 },
  bodyLg: { family: 'body', weight: 400, size: 18, lineHeight: 26 },
  body: { family: 'body', weight: 400, size: 16, lineHeight: 24 },
  small: { family: 'body', weight: 500, size: 14, lineHeight: 20 },
  caption: { family: 'body', weight: 500, size: 13, lineHeight: 18 },
  label: {
    family: 'body',
    weight: 600,
    size: 12,
    lineHeight: 16,
    letterSpacingEm: 0.08,
    uppercase: true,
  },
  chip: { family: 'body', weight: 700, size: 12, lineHeight: 16 },
} as const satisfies Record<string, TypeStyle>;

export interface ShadowToken {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  /** Android elevation equivalent */
  elevation: number;
}

export const shadow = {
  card: { x: 0, y: 20, blur: 40, spread: 0, color: 'rgba(4, 34, 28, 0.15)', elevation: 8 },
  cardSoft: { x: 0, y: 20, blur: 40, spread: 0, color: 'rgba(4, 34, 28, 0.08)', elevation: 4 },
  raised: { x: 0, y: 12, blur: 24, spread: 0, color: 'rgba(4, 34, 28, 0.18)', elevation: 6 },
  focus: { x: 0, y: 0, blur: 0, spread: 4, color: 'rgba(184, 230, 85, 0.55)', elevation: 0 },
} as const satisfies Record<string, ShadowToken>;

/**
 * Documented text/background pairs. Every pair here must meet WCAG AA
 * (4.5:1) for normal text — enforced by test/contrast.test.ts.
 */
export const textPairs = [
  { name: 'ink on ground', fg: color.ink, bg: color.ground },
  { name: 'ink on surface', fg: color.ink, bg: color.surface },
  { name: 'ink on surfaceRaised', fg: color.ink, bg: color.surfaceRaised },
  { name: 'inkMuted on ground', fg: color.inkMuted, bg: color.ground },
  { name: 'inkMuted on surface', fg: color.inkMuted, bg: color.surface },
  { name: 'inkMuted on surfaceRaised', fg: color.inkMuted, bg: color.surfaceRaised },
  { name: 'link on surfaceRaised', fg: color.link, bg: color.surfaceRaised },
  { name: 'onDark on forest800', fg: color.onDark, bg: palette.forest800 },
  { name: 'onDark on forest950', fg: color.onDark, bg: palette.forest950 },
  { name: 'onDarkMuted on forest800', fg: color.onDarkMuted, bg: palette.forest800 },
  { name: 'onDarkMuted on forest950', fg: color.onDarkMuted, bg: palette.forest950 },
  {
    name: 'onDarkMutedGradient on forest600',
    fg: color.onDarkMutedGradient,
    bg: palette.forest600,
  },
  { name: 'onPrimary on primary', fg: color.onPrimary, bg: color.primary },
  { name: 'onAccent on accent', fg: color.onAccent, bg: color.accent },
  { name: 'onAccent on accentStrong', fg: color.onAccent, bg: color.accentStrong },
  { name: 'success on successBg', fg: color.success, bg: color.successBg },
  { name: 'warning on warningBg', fg: color.warning, bg: color.warningBg },
  { name: 'danger on dangerBg', fg: color.danger, bg: color.dangerBg },
  { name: 'rush on rushBg', fg: color.rush, bg: color.rushBg },
] as const;

export const tokens = {
  palette,
  color,
  gradient,
  radius,
  spacing,
  fontFamily,
  nativeFontFamily,
  typeScale,
  shadow,
} as const;

export type Tokens = typeof tokens;
