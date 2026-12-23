import { Text as RNText, type TextProps, type TextStyle } from 'react-native';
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

const NO_SPACING: TextStyle = { letterSpacing: 0 };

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
  const isHeading = base.fontFamily.startsWith('Sora');
  const fontFamily = weight ? (isHeading ? headingFont : bodyFont)[weight] : base.fontFamily;
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[
        base,
        { fontFamily, color: color ?? c.ink },
        align ? { textAlign: align } : null,
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        // Arabic letters join up: spacing (and caps) from the label style breaks them apart.
        getLocale() === 'ar' ? NO_SPACING : null,
        style,
      ]}
    />
  );
}
