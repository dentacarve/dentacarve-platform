import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { GradientHeader, IconButton, Text } from './ui';
import { color, spacing } from '../theme';
import { flipX, useI18n } from '../i18n';

export function DetailHeader({
  title,
  subtitle,
  right,
  bottomPad = spacing[4],
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  bottomPad?: number;
}) {
  const nav = useNavigation();
  const { t } = useI18n();
  return (
    <GradientHeader bottomPad={bottomPad} style={styles.head}>
      <View style={styles.row}>
        <IconButton
          icon={<ChevronLeft size={22} color={color.onHero} style={flipX()} />}
          onPress={() => nav.goBack()}
          label={t('common.actions.back')}
        />
        <View style={styles.titles}>
          <Text
            variant="h2"
            weight="700"
            color={color.onHero}
            style={{ fontSize: 24, lineHeight: 30 }}
            accessibilityRole="header"
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" color={color.onHeroMuted} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    </GradientHeader>
  );
}

const styles = StyleSheet.create({
  head: { paddingStart: spacing[2], paddingEnd: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  titles: { flex: 1, gap: 2 },
});
