/**
 * React-Native-friendly theme: unitless numbers, RN shadow props + Android
 * elevation, font family names as registered from the font files, and
 * gradients in the shape expo-linear-gradient expects.
 */
import {
  color,
  gradient,
  nativeFontFamily,
  palette,
  radius,
  shadow,
  spacing,
  type TypeStyle,
  typeScale,
} from './tokens';

function parseRgba(c: string): { color: string; opacity: number } {
  const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(c.replace(/\s+/g, ' ').trim());
  if (!m) return { color: c, opacity: 1 };
  const hex = [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
  return { color: `#${hex.toUpperCase()}`, opacity: Number(m[4]) };
}

function nativeFont(t: TypeStyle): string {
  if (t.family === 'heading') {
    return t.weight >= 700
      ? nativeFontFamily.heading700
      : t.weight >= 600
        ? nativeFontFamily.heading600
        : nativeFontFamily.heading500;
  }
  return t.weight >= 700
    ? nativeFontFamily.body700
    : t.weight >= 600
      ? nativeFontFamily.body600
      : t.weight >= 500
        ? nativeFontFamily.body500
        : nativeFontFamily.body400;
}

type NativeText = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
  textTransform?: 'uppercase';
};

const text = Object.fromEntries(
  Object.entries(typeScale).map(([k, t]) => {
    const style: NativeText = {
      fontFamily: nativeFont(t),
      fontSize: t.size,
      lineHeight: t.lineHeight,
    };
    const ls = (t as TypeStyle).letterSpacingEm;
    if (ls) style.letterSpacing = Math.round(ls * t.size * 100) / 100;
    if ((t as TypeStyle).uppercase) style.textTransform = 'uppercase';
    return [k, style];
  }),
) as Record<keyof typeof typeScale, NativeText>;

const shadows = Object.fromEntries(
  Object.entries(shadow).map(([k, s]) => {
    const { color: c, opacity } = parseRgba(s.color);
    return [
      k,
      {
        shadowColor: c,
        shadowOpacity: opacity,
        shadowRadius: s.blur / 2,
        shadowOffset: { width: s.x, height: s.y / 2 },
        elevation: s.elevation,
      },
    ];
  }),
) as Record<
  keyof typeof shadow,
  {
    shadowColor: string;
    shadowOpacity: number;
    shadowRadius: number;
    shadowOffset: { width: number; height: number };
    elevation: number;
  }
>;

/** expo-linear-gradient props: colors + locations + start/end from the CSS angle. */
function linear(g: { angleDeg: number; stops: readonly { color: string; position: number }[] }) {
  const rad = ((g.angleDeg - 90) * Math.PI) / 180;
  const dx = Math.cos(rad) / 2;
  const dy = Math.sin(rad) / 2;
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return {
    colors: g.stops.map((s) => s.color),
    locations: g.stops.map((s) => s.position),
    start: { x: r(0.5 - dx), y: r(0.5 - dy) },
    end: { x: r(0.5 + dx), y: r(0.5 + dy) },
  };
}

export const nativeTheme = {
  palette,
  color,
  radius,
  spacing,
  text,
  shadow: shadows,
  gradient: {
    hero: linear(gradient.hero),
    button: linear(gradient.button),
    darkCard: linear(gradient.darkCard),
  },
  font: nativeFontFamily,
} as const;

export type NativeTheme = typeof nativeTheme;
export default nativeTheme;
