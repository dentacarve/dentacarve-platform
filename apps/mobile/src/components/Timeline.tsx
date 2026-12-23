import { StyleSheet, View } from 'react-native';
import { caseReasonLabel } from '@dd/shared';
import { Text } from './ui';
import { color, palette, spacing } from '../theme';
import { customerStatusLabel, formatDateTime } from '../lib/format';
import { useI18n } from '../i18n';

export function Timeline({
  events,
}: {
  events: { toStatus: string; at: string; reasonCode: string | null }[];
}) {
  const { t, locale } = useI18n();
  const list = [...events].reverse();
  const reasonOf = (code: string | null) => caseReasonLabel(code, locale);
  return (
    <View accessibilityRole="list">
      {list.map((e, i) => {
        const first = i === 0;
        return (
          <View
            key={`${e.toStatus}-${e.at}`}
            style={styles.row}
            accessibilityLabel={t('cases.timeline.atA11y', {
              status: customerStatusLabel(e.toStatus),
              time: formatDateTime(e.at),
            })}
          >
            <View style={styles.rail}>
              <View style={[styles.dot, first && styles.dotNow]} />
              {i < list.length - 1 ? <View style={styles.line} /> : null}
            </View>
            <View style={styles.text}>
              <Text variant="small" weight={first ? '700' : '600'}>
                {customerStatusLabel(e.toStatus)}
              </Text>
              <Text variant="caption" color={color.inkMuted} tabular>
                {formatDateTime(e.at)}
                {reasonOf(e.reasonCode) ? ` · ${reasonOf(e.reasonCode)}` : ''}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing[3] },
  rail: { width: 16, alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.border, marginTop: 5 },
  dotNow: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: palette.lime400,
    borderWidth: 3,
    borderColor: color.primary,
    marginTop: 3,
  },
  line: { flex: 1, width: 2, backgroundColor: color.border, marginVertical: 2 },
  text: { flex: 1, paddingBottom: spacing[4], gap: 2 },
});
