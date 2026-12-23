import { StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { color, palette } from '../../theme';
import { Text } from './Text';

/** DentaCarve faceted-tooth paths (24×24) — design/brand-dentacarve/mark.svg. */
export const MARK_OUTLINE =
  'M4 7.2 7 3.5 12 4.6 17 3.5 20 7.2 18.6 13 16.6 20.6 13.6 15.6 12 15 10.4 15.6 7.4 20.6 5.4 13Z';
export const MARK_FACETS =
  'M7 3.5 9.2 10 12 4.6 14.8 10 17 3.5M4 7.2 9.2 10 5.4 13M20 7.2 14.8 10 18.6 13M9.2 10H14.8L12 15ZM9.2 10 10.4 15.6M14.8 10 13.6 15.6';
export const MARK_CORE = 'M9.2 10H14.8L12 15Z';

/** The faceted tooth. `onDark` for deep teal surfaces, otherwise teal lines for white and mint. */
export function LogoMark({ size = 36, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="2.4 2.4 19.2 19.4" fill="none">
      <Path d={MARK_CORE} fill={palette.aqua400} />
      <G strokeLinejoin="round" strokeLinecap="round">
        <Path d={MARK_FACETS} strokeWidth={1.3} stroke={palette.aqua400} />
        <Path d={MARK_OUTLINE} strokeWidth={1.8} stroke={onDark ? color.onDark : color.accent} />
      </G>
    </Svg>
  );
}

export function Logo({ size = 36, onDark = false }: { size?: number; onDark?: boolean }) {
  const word = { fontSize: size * 0.62, lineHeight: size * 0.8 };
  return (
    <View style={styles.row} accessibilityRole="header" accessibilityLabel="DentaCarve">
      <LogoMark size={size} onDark={onDark} />
      <Text variant="h3" weight="700" color={onDark ? color.onDark : color.primary} style={word}>
        Denta
        <Text
          variant="h3"
          weight="700"
          color={onDark ? palette.aqua400 : color.accent}
          style={word}
        >
          Carve
        </Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
