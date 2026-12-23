import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Text } from '../../components/ui';
import { color, palette, radius, spacing } from '../../theme';

export const SERIES = [palette.teal600, palette.mustard500, palette.teal800, palette.aqua400];

/** Horizontal bars with the value at the end. */
export function Bars({
  data,
  format = String,
  hue = SERIES[0],
}: {
  data: { label: string; value: number; note?: string }[];
  format?: (n: number) => string;
  hue?: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={{ gap: spacing[3] }}>
      {data.map((d) => (
        <View key={d.label} style={{ gap: 4 }}>
          <View style={styles.between}>
            <Text variant="small" style={styles.flex}>
              {d.label}
            </Text>
            <Text variant="small" weight="600" tabular>
              {format(d.value)}
              {d.note ? ` · ${d.note}` : ''}
            </Text>
          </View>
          <View style={styles.track}>
            <View
              style={[styles.fill, { width: `${(d.value / max) * 100}%`, backgroundColor: hue }]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const W = 320;
const H = 150;

/** Lines over time. Every series has one value per x label. */
export function LineChart({
  labels,
  series,
  format = String,
}: {
  labels: string[];
  series: { name: string; values: number[]; hue?: string }[];
  format?: (n: number) => string;
}) {
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const x = (i: number) => (labels.length < 2 ? W / 2 : 4 + (i * (W - 8)) / (labels.length - 1));
  const y = (v: number) => H - 6 - (v / max) * (H - 14);
  return (
    <View
      style={{ gap: spacing[2] }}
      accessible
      accessibilityLabel={`Chart. ${series
        .map((s) => `${s.name}: highest ${format(Math.max(0, ...s.values))}`)
        .join('. ')}`}
    >
      <Text variant="caption" color={color.inkMuted}>
        {format(max)}
      </Text>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {[0, 0.5, 1].map((g) => (
          <Line key={g} x1={0} x2={W} y1={y(max * g)} y2={y(max * g)} stroke={color.border} />
        ))}
        {series.map((s, k) => {
          const hue = s.hue ?? SERIES[k % SERIES.length];
          return s.values.length === 1 ? (
            <Circle key={s.name} cx={x(0)} cy={y(s.values[0]!)} r={4} fill={hue} />
          ) : (
            <Path
              key={s.name}
              d={s.values
                .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
                .join(' ')}
              stroke={hue}
              strokeWidth={2.5}
              strokeLinejoin="round"
              fill="none"
            />
          );
        })}
      </Svg>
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
              <View style={[styles.dot, { backgroundColor: s.hue ?? SERIES[k % SERIES.length] }]} />
              <Text variant="caption">{s.name}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing[2] },
  track: {
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: color.border,
    overflow: 'hidden',
  },
  fill: { height: 10, borderRadius: radius.pill, minWidth: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
