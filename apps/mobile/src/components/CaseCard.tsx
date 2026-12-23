import { StyleSheet, View } from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import type { CaseSummary } from '@dd/shared';
import { Card, Chip, Text } from './ui';
import { color, palette, spacing } from '../theme';
import { customerStatusLabel, formatSla, statusTone, teethLabel } from '../lib/format';
import { flipX, tDynamic, useI18n } from '../i18n';

/** Turnaround tier name ("Standard", "Express"…) in the active language. */
export function tierLabel(code: string) {
  return tDynamic(`cases.tier.${code}`) ?? code.charAt(0) + code.slice(1).toLowerCase();
}

/** Case list row (Cases.dc.html). Preview-ready cases get the dark hero card. */
export function CaseCard({
  item,
  typeName,
  now,
  onPress,
  version,
}: {
  item: CaseSummary;
  typeName: string;
  now: Date;
  onPress: () => void;
  version?: number;
}) {
  const { t } = useI18n();
  const review = item.status === 'PREVIEW_READY';
  const sla = formatSla(item.slaDueAt, item.status, now);
  const subtitle = `${typeName} · ${teethLabel(item.teeth)}${version ? ` · v${version}` : ''}`;
  const status = customerStatusLabel(item.status, item.statusLabel);
  const a11y = `${item.reference}, ${subtitle}, ${status}${sla.label ? `, ${sla.label}` : ''}${item.tierCode === 'RUSH' ? `, ${t('cases.card.rushA11y')}` : ''}`;
  return (
    <Card
      dark={review}
      onPress={onPress}
      accessibilityLabel={a11y}
      accessibilityHint={t('cases.card.openHint')}
      style={styles.card}
    >
      <View style={styles.row}>
        <Text variant="body" weight="700" color={review ? color.onDark : color.ink}>
          {item.reference}
        </Text>
        {item.tierCode === 'RUSH' ? (
          <Chip label={t('cases.rush')} tone="rush" />
        ) : (
          <Text variant="caption" color={review ? color.onDarkMuted : color.inkMuted}>
            {tierLabel(item.tierCode)}
          </Text>
        )}
      </View>
      <Text
        variant="small"
        weight="400"
        color={review ? color.onDarkMutedGradient : color.inkMuted}
        numberOfLines={1}
      >
        {subtitle}
        {item.patientReference ? ` · ${item.patientReference}` : ''}
        {item.intakeChannel === 'WHATSAPP' ? ` · ${t('cases.card.viaWhatsApp')}` : ''}
      </Text>
      <View style={styles.row}>
        <Chip label={status} tone={statusTone(item.status)} />
        {review ? (
          <View style={styles.cta}>
            <Text variant="small" weight="700" color={palette.lime300}>
              {t('cases.card.reviewNow')}
            </Text>
            <ArrowRight size={16} color={palette.lime300} strokeWidth={2.4} style={flipX()} />
          </View>
        ) : sla.tone === 'warning' || sla.tone === 'danger' ? (
          <Chip label={sla.label} tone={sla.tone} />
        ) : sla.label ? (
          <Text
            variant="small"
            color={sla.minutesLeft == null ? color.inkMuted : color.ink}
            tabular
          >
            {sla.label}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing[2], paddingHorizontal: 18 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing[2],
  },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
