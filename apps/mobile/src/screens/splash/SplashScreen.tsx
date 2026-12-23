import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Gradient } from '../../components/ui/Gradient';
import { LogoMark, Text } from '../../components/ui';
import { env } from '../../config/env';
import { color, gradient, spacing } from '../../theme';
import { useI18n } from '../../i18n';

/**
 * Animated JS splash on every cold start (the earlier app App.tsx pattern). The native
 * launch screen is plain mint, so this takes over invisibly; while it
 * runs the session restores and a pending OTA update may be applied.
 */
export function SplashScreen({ onDone, ready }: { onDone: () => void; ready: boolean }) {
  const { t, locale } = useI18n();
  const fade = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(12)).current;
  const minTimeDone = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(lift, {
        toValue: 0,
        duration: 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
    const t = setTimeout(() => {
      minTimeDone.current = true;
      if (readyRef.current) doneRef.current();
    }, 1300);
    return () => clearTimeout(t);
  }, [fade, lift]);

  const readyRef = useRef(ready);
  readyRef.current = ready;
  useEffect(() => {
    if (ready && minTimeDone.current) doneRef.current();
  }, [ready]);

  return (
    <Gradient {...gradient.hero} style={styles.root}>
      <Animated.View style={[styles.center, { opacity: fade, transform: [{ translateY: lift }] }]}>
        <LogoMark size={84} />
        <Text variant="h1" weight="700" color={color.onHero} style={{ marginTop: spacing[5] }}>
          {env.brandName}
        </Text>
        <Text variant="bodyLg" color={color.onHeroMuted}>
          {locale === 'en' ? env.tagline : t('common.tagline')}
        </Text>
      </Animated.View>
      <View style={styles.foot}>
        <Text variant="label" color={color.onHeroMuted}>
          {t('app.splashFoot')}
        </Text>
      </View>
    </Gradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', gap: spacing[1], paddingHorizontal: spacing[6] },
  foot: { position: 'absolute', bottom: 56 },
});
