import { StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { color, headerGradient } from '../../theme';
import { Gradient } from './Gradient';
import { Text } from './Text';

/** DentaCarve faceted-tooth paths (24×24) — design/brand-dentacarve/mark.svg. */
export const MARK_OUTLINE =
  'M4 7.2 7 3.5 12 4.6 17 3.5 20 7.2 18.6 13 16.6 20.6 13.6 15.6 12 15 10.4 15.6 7.4 20.6 5.4 13Z';
export const MARK_FACETS =
  'M7 3.5 9.2 10 12 4.6 14.8 10 17 3.5M4 7.2 9.2 10 5.4 13M20 7.2 14.8 10 18.6 13M9.2 10H14.8L12 15ZM9.2 10 10.4 15.6M14.8 10 13.6 15.6';
export const MARK_CORE = 'M9.2 10H14.8L12 15Z';

/** The faceted tooth in lime, no background. */
export function MarkGlyph({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Defs>
        <LinearGradient id="dcLime" gradientUnits="userSpaceOnUse" x1="4" y1="3" x2="20" y2="21">
          <Stop offset="0" stopColor="#D4F08A" />
          <Stop offset="0.5" stopColor="#B8E655" />
          <Stop offset="1" stopColor="#8FD14F" />
        </LinearGradient>
      </Defs>
      <G stroke="url(#dcLime)" strokeLinejoin="round" strokeLinecap="round">
        <Path d={MARK_OUTLINE} strokeWidth={1.8} />
        <Path d={MARK_FACETS} strokeWidth={1.3} opacity={0.75} />
      </G>
      <Path d={MARK_CORE} fill="#B8E655" opacity={0.9} />
    </Svg>
  );
}

/** App-icon style mark: faceted lime tooth on a forest tile. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <Gradient
      {...headerGradient}
      style={[styles.mark, { width: size, height: size, borderRadius: size * 0.24 }]}
    >
      <MarkGlyph size={size * 0.7} />
    </Gradient>
  );
}

export function Logo({ size = 36, onDark = true }: { size?: number; onDark?: boolean }) {
  return (
    <View style={styles.row} accessibilityRole="header" accessibilityLabel="DentaCarve">
      <LogoMark size={size} />
      <Text
        variant="h3"
        weight="700"
        color={onDark ? color.onDark : color.ink}
        style={{ fontSize: size * 0.62, lineHeight: size * 0.8 }}
      >
        Denta
        <Text
          variant="h3"
          weight="700"
          color={onDark ? color.accent : color.primary}
          style={{ fontSize: size * 0.62, lineHeight: size * 0.8 }}
        >
          Carve
        </Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
