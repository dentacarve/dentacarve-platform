import { Pressable, StyleSheet, View } from 'react-native';
import { Gradient } from './ui/Gradient';
import { color, gradient, radius, spacing } from '../theme';
import { Text } from './ui';
import { useI18n } from '../i18n';

/** FDI permanent dentition, patient's right on the viewer's left (standard chart). */
export const UPPER_ROW_RIGHT = [18, 17, 16, 15, 14, 13, 12, 11];
export const UPPER_ROW_LEFT = [21, 22, 23, 24, 25, 26, 27, 28];
export const LOWER_ROW_RIGHT = [48, 47, 46, 45, 44, 43, 42, 41];
export const LOWER_ROW_LEFT = [31, 32, 33, 34, 35, 36, 37, 38];

function Tooth({
  fdi,
  selected,
  onPress,
}: {
  fdi: number;
  selected: boolean;
  onPress: () => void;
}) {
  const { t } = useI18n();
  const molar = fdi % 10 >= 6;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={t('order.tooth.a11y', { fdi })}
      style={({ pressed }) => [styles.toothWrap, { opacity: pressed ? 0.8 : 1 }]}
      hitSlop={2}
    >
      {selected ? (
        <Gradient {...gradient.button} style={[styles.tooth, molar && styles.molar]}>
          <Text variant="small" weight="700" color={color.onAccent} tabular>
            {fdi}
          </Text>
        </Gradient>
      ) : (
        <View style={[styles.tooth, styles.toothOff, molar && styles.molar]}>
          <Text variant="small" weight="600" color={color.inkMuted} tabular>
            {fdi}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function Row({
  teeth,
  selected,
  onToggle,
}: {
  teeth: number[];
  selected: Set<number>;
  onToggle: (n: number) => void;
}) {
  return (
    <View style={styles.row}>
      {teeth.map((t) => (
        <Tooth key={t} fdi={t} selected={selected.has(t)} onPress={() => onToggle(t)} />
      ))}
    </View>
  );
}

export function ToothChart({
  selected,
  onToggle,
}: {
  selected: number[];
  onToggle: (fdi: number) => void;
}) {
  const { t } = useI18n();
  const set = new Set(selected);
  return (
    <View style={styles.chart}>
      <View style={styles.archHead}>
        <Text variant="label" color={color.inkMuted}>
          {t('order.tooth.upperRight')}
        </Text>
        <Text variant="label" color={color.inkMuted}>
          {t('order.tooth.left')}
        </Text>
      </View>
      <Row teeth={UPPER_ROW_RIGHT} selected={set} onToggle={onToggle} />
      <Row teeth={UPPER_ROW_LEFT} selected={set} onToggle={onToggle} />
      <View style={styles.midline} />
      <Row teeth={LOWER_ROW_RIGHT} selected={set} onToggle={onToggle} />
      <Row teeth={LOWER_ROW_LEFT} selected={set} onToggle={onToggle} />
      <View style={styles.archHead}>
        <Text variant="label" color={color.inkMuted}>
          {t('order.tooth.lowerRight')}
        </Text>
        <Text variant="label" color={color.inkMuted}>
          {t('order.tooth.left')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Anatomical chart (patient's right on the viewer's left): never mirrored in RTL.
  chart: {
    direction: 'ltr',
    gap: spacing[2],
    padding: spacing[3],
    borderRadius: radius.cardLg,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
  },
  archHead: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 },
  row: { flexDirection: 'row', gap: 4 },
  toothWrap: { flex: 1, minHeight: 46 },
  tooth: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toothOff: { backgroundColor: color.surfaceRaised, borderWidth: 1, borderColor: color.border },
  molar: { borderRadius: radius.sm + 2 },
  midline: {
    height: 2,
    backgroundColor: color.border,
    marginVertical: spacing[1],
    borderRadius: 1,
  },
});
