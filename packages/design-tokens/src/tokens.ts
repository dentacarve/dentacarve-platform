/**
 * DentaCarve design tokens — the ONE source of truth for colour, type, radii,
 * spacing and shadows. Web (CSS variables / Tailwind), React Native and
 * reports/PDF/email are all generated from this file.
 *
 * Style: white pages, mint surfaces, one teal for action, deep teal for the
 * navigation and commit steps, and a little mustard for warmth (rush, totals).
 * White text on teal; dark text only on mustard and cream.
 */

/** Raw palette. */
export const palette = {
  teal950: '#0C3331',
  teal900: '#0F3D3A',
  /** "Deep teal": headings, navigation, commit buttons */
  teal800: '#134744',
  /** Small teal text and links (4.5:1 on mint) */
  teal700: '#11655F',
  /** "Teal": the main action */
  teal600: '#157F7B',
  /** Accent on deep teal */
  aqua400: '#8CC7C2',
  /** Accent text on deep teal */
  aqua300: '#B5DEDA',
  /** "Mint": header bands, selected rows, soft chips */
  mint200: '#DDF0EE',
  /** "Mustard": the warm second action */
  mustard500: '#E8B04B',
  /** "Cream": rush chips, totals */
  cream200: '#FBEBC8',
  /** Text on mustard and cream */
  creamInk: '#3A2A06',
  /** Page */
  ground: '#FFFFFF',
  /** Card */
  card: '#EDF4F3',
  /** Fields and panels on a card */
  raisedCard: '#FFFFFF',
  border: '#CFE2DF',
  ink: '#1E2A2C',
  mutedOnLight: '#4E6866',
  mutedOnDark: '#BFDAD7',
  /** Muted text on the dark card */
  mutedOnGradient: '#D6EDEA',
  textOnDark: '#FFFFFF',
  // Status pairs
  successText: '#134744',
  successBg: '#DDF0EE',
  successIcon: '#157F7B',
  warningText: '#6B4A16',
  warningBg: '#F3E3C8',
  warningIcon: '#A8650F',
  dangerText: '#A63D2A',
  dangerBg: '#F6E1DA',
  rushText: '#6B4A0E',
} as const;

export type PaletteName = keyof typeof palette;

/** Semantic roles. Apps use these, not the raw palette. */
export const color = {
  bg: palette.ground,
  ground: palette.ground,
  surface: palette.card,
  surfaceRaised: palette.raisedCard,
  surfaceDark: palette.teal800,
  surfaceDarkDeep: palette.teal800,
  border: palette.border,
  ink: palette.ink,
  inkMuted: palette.mutedOnLight,
  onDark: palette.textOnDark,
  onDarkMuted: palette.mutedOnDark,
  onDarkMutedGradient: palette.mutedOnGradient,
  /** Header band and the text on it. */
  hero: palette.mint200,
  onHero: palette.teal800,
  onHeroMuted: palette.mutedOnLight,
  link: palette.teal700,
  linkHover: palette.teal950,
  /** Deep teal: secondary buttons, headings. */
  primary: palette.teal800,
  onPrimary: palette.textOnDark,
  /** Teal: the one main action per view. White text. */
  accent: palette.teal600,
  accentStrong: palette.teal700,
  accentSoft: palette.mint200,
  onAccent: palette.textOnDark,
  /** Mustard: a warm second action. Dark text only. */
  warm: palette.mustard500,
  warmSoft: palette.cream200,
  onWarm: palette.creamInk,
  focusBorder: palette.teal600,
  focusRing: 'rgba(21, 127, 123, 0.35)',
  success: palette.successText,
  successBg: palette.successBg,
  successIcon: palette.successIcon,
  warning: palette.warningText,
  warningBg: palette.warningBg,
  warningIcon: palette.warningIcon,
  danger: palette.dangerText,
  dangerBg: palette.dangerBg,
  rush: palette.rushText,
  rushBg: palette.cream200,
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

/** Flat fills in this style; kept as gradients so every surface has one source. */
export const gradient = {
  hero: {
    angleDeg: 135,
    stops: [
      { color: palette.mint200, position: 0 },
      { color: palette.mint200, position: 1 },
    ],
  },
  button: {
    angleDeg: 90,
    stops: [
      { color: palette.teal600, position: 0 },
      { color: palette.teal600, position: 1 },
    ],
  },
  darkCard: {
    angleDeg: 160,
    stops: [
      { color: palette.teal800, position: 0 },
      { color: palette.teal800, position: 1 },
    ],
  },
} as const satisfies Record<string, Gradient>;

/** Radii in px. Cards 20–28, buttons 16, fields 14, chips 999. */
export const radius = {
  none: 0,
  sm: 8,
  md: 14,
  button: 16,
  card: 20,
  cardLg: 24,
  sheet: 28,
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
  heading: ['Hind', 'Inter', 'system-ui', 'sans-serif'],
  body: ['Hind', 'Inter', 'system-ui', 'sans-serif'],
} as const;

/** React Native font family names (as registered from the font files). */
export const nativeFontFamily = {
  heading500: 'Hind-Medium',
  heading600: 'Hind-SemiBold',
  heading700: 'Hind-Bold',
  body400: 'Hind-Regular',
  body500: 'Hind-Medium',
  body600: 'Hind-SemiBold',
  body700: 'Hind-Bold',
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
  display: { family: 'heading', weight: 600, size: 64, lineHeight: 74, letterSpacingEm: -0.01 },
  h1: { family: 'heading', weight: 600, size: 40, lineHeight: 48 },
  h2: { family: 'heading', weight: 600, size: 28, lineHeight: 36 },
  h3: { family: 'heading', weight: 600, size: 20, lineHeight: 28 },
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
  card: { x: 0, y: 20, blur: 40, spread: 0, color: 'rgba(19, 71, 68, 0.12)', elevation: 8 },
  cardSoft: { x: 0, y: 20, blur: 40, spread: 0, color: 'rgba(19, 71, 68, 0.05)', elevation: 4 },
  raised: { x: 0, y: 12, blur: 24, spread: 0, color: 'rgba(19, 71, 68, 0.14)', elevation: 6 },
  focus: { x: 0, y: 0, blur: 0, spread: 4, color: 'rgba(21, 127, 123, 0.35)', elevation: 0 },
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
  { name: 'onDark on teal800', fg: color.onDark, bg: palette.teal800 },
  { name: 'onDark on teal950', fg: color.onDark, bg: palette.teal950 },
  { name: 'onDarkMuted on teal800', fg: color.onDarkMuted, bg: palette.teal800 },
  { name: 'onDarkMuted on teal950', fg: color.onDarkMuted, bg: palette.teal950 },
  {
    name: 'onDarkMutedGradient on teal800',
    fg: color.onDarkMutedGradient,
    bg: palette.teal800,
  },
  { name: 'onHero on hero', fg: color.onHero, bg: color.hero },
  { name: 'onHeroMuted on hero', fg: color.onHeroMuted, bg: color.hero },
  { name: 'link on surface', fg: color.link, bg: color.surface },
  { name: 'link on accentSoft', fg: color.link, bg: color.accentSoft },
  { name: 'danger on surface', fg: color.danger, bg: color.surface },
  { name: 'onWarm on warm', fg: color.onWarm, bg: color.warm },
  { name: 'onWarm on warmSoft', fg: color.onWarm, bg: color.warmSoft },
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
