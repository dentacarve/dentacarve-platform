/**
 * Tailwind preset (v3 `presets: [preset]` style). For Tailwind v4 import
 * `@dd/design-tokens/theme.css` instead, which carries the same values in an
 * `@theme` block.
 */
import { gradientToCss, shadowToCss } from './css';
import { color, fontFamily, gradient, palette, radius, shadow, spacing, typeScale } from './tokens';

const px = (n: number) => `${n}px`;

export const tailwindPreset = {
  theme: {
    extend: {
      colors: {
        forest: {
          950: palette.forest950,
          900: palette.forest900,
          800: palette.forest800,
          700: palette.forest700,
          600: palette.forest600,
        },
        emerald: { 500: palette.emerald500 },
        lime: {
          500: palette.lime500,
          400: palette.lime400,
          300: palette.lime300,
          200: palette.lime200,
        },
        ...color,
      },
      borderRadius: Object.fromEntries(Object.entries(radius).map(([k, v]) => [k, px(v)])),
      spacing: Object.fromEntries(Object.entries(spacing).map(([k, v]) => [k, px(v)])),
      fontFamily: { heading: [...fontFamily.heading], sans: [...fontFamily.body] },
      fontSize: Object.fromEntries(
        Object.entries(typeScale).map(([k, t]) => [
          k,
          [px(t.size), { lineHeight: px(t.lineHeight), fontWeight: String(t.weight) }],
        ]),
      ),
      boxShadow: Object.fromEntries(Object.entries(shadow).map(([k, v]) => [k, shadowToCss(v)])),
      backgroundImage: Object.fromEntries(
        Object.entries(gradient).map(([k, v]) => [k, gradientToCss(v)]),
      ),
    },
  },
} as const;

export default tailwindPreset;
