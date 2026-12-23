import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { Gradient } from './Gradient';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, headerGradient, palette, spacing } from '../../theme';

/**
 * Forest gradient band with the organic lime/emerald blobs and the wave edge
 * that melts into the mint page ground (design/project/mobile/*.dc.html).
 */
export function GradientHeader({
  children,
  style,
  bottomPad = 52,
  waveColor = color.bg,
  secondBlob = false,
}: PropsWithChildren<{
  style?: ViewStyle;
  bottomPad?: number;
  waveColor?: string;
  secondBlob?: boolean;
}>) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.wrap}>
      <Gradient
        {...headerGradient}
        style={[
          {
            paddingTop: insets.top + spacing[3],
            paddingBottom: bottomPad,
            paddingHorizontal: spacing[5],
          },
          style,
        ]}
      >
        <Svg
          width={210}
          height={210}
          viewBox="0 0 200 200"
          style={styles.blobTop}
          pointerEvents="none"
        >
          <Path
            d="M148 34c22 18 32 50 22 78s-38 52-70 56-62-12-74-40 0-60 22-80 78-32 100-14z"
            fill={palette.lime400}
          />
        </Svg>
        {secondBlob ? (
          <Svg
            width={120}
            height={120}
            viewBox="0 0 200 200"
            style={styles.blobBottom}
            pointerEvents="none"
          >
            <Path
              d="M140 40c20 16 26 46 16 70s-36 44-62 46-50-14-58-38 6-52 28-70 56-24 76-8z"
              fill={palette.emerald500}
            />
          </Svg>
        ) : null}
        {children}
      </Gradient>
      <Svg viewBox="0 0 390 40" preserveAspectRatio="none" style={styles.wave} pointerEvents="none">
        <Path d="M0 26C60 6 130 6 200 20s120 16 190-4V40H0z" fill={waveColor} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative', overflow: 'hidden' },
  blobTop: { position: 'absolute', right: -64, top: -118, opacity: 0.3 },
  blobBottom: { position: 'absolute', left: -40, bottom: 20, opacity: 0.35 },
  wave: { position: 'absolute', left: 0, right: 0, bottom: -1, width: '100%', height: 40 },
});
