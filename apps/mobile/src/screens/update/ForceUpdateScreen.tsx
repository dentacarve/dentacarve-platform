import { Linking, StyleSheet, View } from 'react-native';
import { ShieldAlert } from 'lucide-react-native';
import { Button, GradientHeader, Text } from '../../components/ui';
import { LogoMark } from '../../components/ui/Logo';
import { color, palette, radius, spacing } from '../../theme';
import { env } from '../../config/env';
import { useI18n } from '../../i18n';

/** Hard version gate (the earlier app src/screens/update/ForceUpdateScreen.tsx). */
export function ForceUpdateScreen({
  storeUrl,
  message,
  version,
  onContinueDev,
}: {
  storeUrl: string;
  message: string | null;
  version?: string;
  /** Dev builds only: skip the gate so a developer isn't locked out of their own build. */
  onContinueDev?: () => void;
}) {
  const { t } = useI18n();
  return (
    <View style={styles.root}>
      <GradientHeader bottomPad={spacing[8]} style={{ gap: spacing[3] }}>
        <LogoMark size={40} />
        <Text variant="h2" weight="700" color={color.onHero} accessibilityRole="header">
          {t('app.update.requiredTitle')}
        </Text>
        <Text variant="body" color={color.onHeroMuted}>
          {message?.trim() || t('app.update.requiredBody', { brand: env.brandName })}
        </Text>
      </GradientHeader>
      <View style={styles.body}>
        <View style={styles.note}>
          <ShieldAlert size={20} color={palette.teal700} />
          <Text variant="small" style={{ flex: 1 }}>
            {version ? t('app.update.safeVersion', { version }) : t('app.update.safe')}
          </Text>
        </View>
        <Button
          label={t('app.update.updateNow')}
          disabled={!storeUrl}
          onPress={() => void Linking.openURL(storeUrl).catch(() => undefined)}
        />
        {onContinueDev ? (
          <Button
            label={t('app.update.continueDev')}
            variant="ghost"
            size="md"
            onPress={onContinueDev}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  body: { padding: spacing[6], marginTop: 'auto', gap: spacing[3] },
  note: {
    flexDirection: 'row',
    gap: spacing[3],
    alignItems: 'center',
    padding: spacing[4],
    borderRadius: radius.card,
    backgroundColor: color.accentSoft,
  },
});
