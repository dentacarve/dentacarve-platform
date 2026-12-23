import { I18nManager, type ViewStyle } from 'react-native';

/**
 * Mirror a directional icon (chevrons, back arrows, "send") in RTL. Flex rows,
 * margins/paddings and text alignment flip automatically under forceRTL;
 * glyphs that point somewhere do not.
 */
export function flipX(): ViewStyle | undefined {
  return I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined;
}
