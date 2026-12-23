/**
 * App theme = @dd/design-tokens native export, nothing else. Every colour,
 * font, radius, spacing and shadow in the app comes from here. The only
 * "derived" values are translucent variants (alpha()) of token colours and the
 * 150° header gradient used by the mobile mockups (forest 950 → 800 → 600).
 */
import { nativeTheme } from '@dd/design-tokens/native';

export const theme = nativeTheme;
export const { color, palette, radius, spacing, text, shadow, gradient, font } = nativeTheme;

/** '#RRGGBB' token colour → 'rgba(r,g,b,a)'. */
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function angleToPoints(angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const dx = Math.cos(rad) / 2;
  const dy = Math.sin(rad) / 2;
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return { start: { x: r(0.5 - dx), y: r(0.5 - dy) }, end: { x: r(0.5 + dx), y: r(0.5 + dy) } };
}

/** Header band from design/project/mobile/*.dc.html: 150deg forest950 → forest800 → forest600. */
export const headerGradient = {
  colors: [palette.forest950, palette.forest800, palette.forest600],
  locations: [0, 0.5, 1],
  ...angleToPoints(150),
};

/** Semantic chip tones (status pairs from the style board). */
export const tones = {
  success: { fg: color.success, bg: color.successBg, border: color.successBg },
  warning: { fg: color.warning, bg: color.warningBg, border: color.warningBg },
  danger: { fg: color.danger, bg: color.dangerBg, border: color.dangerBg },
  review: { fg: palette.forest700, bg: color.accentSoft, border: color.accentSoft },
  neutral: { fg: color.inkMuted, bg: color.ground, border: color.border },
  rush: { fg: color.rush, bg: color.rushBg, border: color.rushBg },
} as const;
export type { Tone } from './tones';

/** Minimum touch target (Apple HIG 44 pt). */
export const HIT = 44;
