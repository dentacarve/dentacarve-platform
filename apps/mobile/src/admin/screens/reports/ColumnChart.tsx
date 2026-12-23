import { StyleSheet, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { Text } from '../../../components/ui';
import { color, spacing } from '../../../theme';
import { SERIES } from '../../kit';

const W = 320;
const H = 150;

/** Upright bars per period. Values can go below zero (refunds larger than payments). */
export function ColumnChart({
  labels,
  series,
  format,
}: {
  labels: string[];
  series: { name: string; values: number[] }[];
  format: (n: number) => string;
}) {
  const all = series.flatMap((s) => s.values);
  const max = Math.max(0, ...all);
  const min = Math.min(0, ...all);
  const span = max - min || 1;
  const y = (v: number) => ((max - v) / span) * H;
  const slot = W / Math.max(1, labels.length);
  const bar = (slot * 0.7) / series.length;
  return (
    <View
      style={{ gap: spacing[2] }}
      accessible
      accessibilityLabel={`Chart. ${series
        .map((s) => `${s.name}: highest ${format(Math.max(...s.values))}`)
        .join('. ')}`}
    >
      <Text variant="caption" color={color.inkMuted}>
        {format(max)}
      </Text>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {series.map((s, k) =>
          s.values.map((v, i) => (
            <Rect
              key={`${k}-${i}`}
              x={i * slot + slot * 0.15 + k * bar}
              y={y(Math.max(v, 0))}
              width={bar}
              height={(Math.abs(v) / span) * H}
              fill={SERIES[k % SERIES.length]}
            />
          )),
        )}
        <Line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke={color.border} />
      </Svg>
      {min < 0 ? (
        <Text variant="caption" color={color.inkMuted}>
          {format(min)}
        </Text>
      ) : null}
      <View style={styles.between}>
        <Text variant="caption" color={color.inkMuted}>
          {labels[0] ?? ''}
        </Text>
        <Text variant="caption" color={color.inkMuted}>
          {labels.length > 1 ? labels[labels.length - 1] : ''}
        </Text>
      </View>
      {series.length > 1 ? (
        <View style={styles.legend}>
          {series.map((s, k) => (
            <View key={s.name} style={styles.key}>
              <View style={[styles.dot, { backgroundColor: SERIES[k % SERIES.length] }]} />
              <Text variant="caption">{s.name}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing[2] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
