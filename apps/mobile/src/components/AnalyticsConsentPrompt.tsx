import { useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChartNoAxesColumn } from 'lucide-react-native';
import { Button, Text } from './ui';
import { hasAnalyticsChoice, setAnalyticsConsent } from '../lib/analytics';
import { alpha, color, palette, radius, spacing } from '../theme';
import { useI18n } from '../i18n';

/**
 * One-time analytics choice after sign-in (DPDP / GDPR: analytics stays off
 * until the user says yes). Shown only when no choice is stored for the
 * current CONSENT_VERSION; both buttons store a choice, so it never nags.
 * Changeable later in Account → Privacy & data.
 */
export function AnalyticsConsentPrompt({ enabled }: { enabled: boolean }) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enabled || hasAnalyticsChoice()) return;
    // Let sign-in land (and any Terms prompt show) before asking.
    const timer = setTimeout(() => setVisible(!hasAnalyticsChoice()), 2_500);
    return () => clearTimeout(timer);
  }, [enabled]);

  function choose(analytics: boolean) {
    setAnalyticsConsent({ analytics });
    setVisible(false);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => choose(false)}>
      <View style={styles.scrim}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing[5] }]}>
          <View style={styles.icon}>
            <ChartNoAxesColumn size={22} color={palette.forest800} />
          </View>
          <Text variant="h3">{t('app.consent.title')}</Text>
          <Text variant="body" color={color.inkMuted}>
            {t('app.consent.body')}
          </Text>
          <View style={{ gap: spacing[2], marginTop: spacing[2] }}>
            <Button
              label={t('app.consent.allow')}
              onPress={() => choose(true)}
              testID="analytics-allow"
            />
            <Button
              label={t('app.consent.notNow')}
              variant="ghost"
              onPress={() => choose(false)}
              testID="analytics-deny"
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: alpha(palette.forest950, 0.45) },
  sheet: {
    backgroundColor: color.bg,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: spacing[5],
    gap: spacing[3],
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
