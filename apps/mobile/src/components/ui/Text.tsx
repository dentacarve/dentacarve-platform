import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { getLocale } from '../../i18n/core';
import { color as c, font, text } from '../../theme';

type Variant = keyof typeof text;
type Weight = '400' | '500' | '600' | '700';

export interface AppTextProps extends TextProps {
  variant?: Variant;
  color?: string;
  weight?: Weight;
  align?: TextStyle['textAlign'];
  tabular?: boolean;
}

const bodyFont: Record<Weight, string> = {
  '400': font.body400,
  '500': font.body500,
  '600': font.body600,
  '700': font.body700,
};
const headingFont: Record<Weight, string> = {
  '400': font.heading500,
  '500': font.heading500,
  '600': font.heading600,
  '700': font.heading700,
};

/** Hind has no Cyrillic: Russian uses Inter throughout. */
const cyrillicFont: Record<Weight, string> = {
  '400': 'Inter-Regular',
  '500': 'Inter-Medium',
  '600': 'Inter-SemiBold',
  '700': 'Inter-Bold',
};
const HEADINGS: ReadonlySet<Variant> = new Set<Variant>(['display', 'h1', 'h2', 'h3']);

const BASE_WEIGHT: Partial<Record<Variant, Weight>> = {
  display: '600',
  h1: '600',
  h2: '600',
  h3: '600',
  small: '500',
  caption: '500',
  label: '600',
  chip: '700',
};
const NO_SPACING: TextStyle = { letterSpacing: 0 };

/** Hind is tall: below about 1.4 lines the tops of capitals and digits are cut off. */
const MIN_LEADING = 1.4;

/** Typography from the token type scale. Dynamic Type is on (capped at 1.6×). */
export function Text({
  variant = 'body',
  color,
  weight,
  align,
  tabular,
  style,
  ...rest
}: AppTextProps) {
  const base = text[variant];
  const isHeading = HEADINGS.has(variant);
  const w = weight ?? BASE_WEIGHT[variant] ?? '400';
  const fontFamily =
    getLocale() === 'ru' ? cyrillicFont[w] : (isHeading ? headingFont : bodyFont)[w];
  const { fontSize, lineHeight } = StyleSheet.flatten<TextStyle>([base, style]);
  const minLine = Math.ceil((fontSize ?? 16) * MIN_LEADING);
  const leading = (lineHeight ?? minLine) < minLine ? { lineHeight: minLine } : null;
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[
        base,
        { fontFamily, color: color ?? (isHeading ? c.primary : c.ink) },
        align ? { textAlign: align } : null,
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        // Arabic letters join up: spacing (and caps) from the label style breaks them apart.
        getLocale() === 'ar' ? NO_SPACING : null,
        style,
        leading,
      ]}
    />
  );
}
