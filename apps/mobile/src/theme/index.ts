/**
 * App theme = @dd/design-tokens native export, nothing else. Every colour,
 * font, radius, spacing and shadow in the app comes from here. The only
 * "derived" values are translucent variants (alpha()) of token colours.
 */
import { Platform } from 'react-native';
import { nativeTheme } from '@dd/design-tokens/native';

export const theme = nativeTheme;
export const { color, palette, radius, spacing, text, shadow, gradient, font } = nativeTheme;

/** Hind sits high in its line box on iOS: nudge for text centred in a button, chip or pill. */
export const CENTER_NUDGE =
  Platform.OS === 'ios' ? { transform: [{ translateY: 1.5 }] } : undefined;

/** '#RRGGBB' token colour → 'rgba(r,g,b,a)'. */
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** Semantic chip tones (status pairs from the style board). */
export const tones = {
  success: { fg: color.success, bg: color.successBg, border: color.successBg },
  warning: { fg: color.warning, bg: color.warningBg, border: color.warningBg },
  danger: { fg: color.danger, bg: color.dangerBg, border: color.dangerBg },
  review: { fg: palette.teal700, bg: color.accentSoft, border: color.accentSoft },
  neutral: { fg: color.inkMuted, bg: color.ground, border: color.border },
  rush: { fg: color.rush, bg: color.rushBg, border: color.rushBg },
} as const;
export type { Tone } from './tones';

/** Minimum touch target (Apple HIG 44 pt). */
export const HIT = 44;
