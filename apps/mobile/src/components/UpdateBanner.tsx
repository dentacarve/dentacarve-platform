import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sparkles, X } from 'lucide-react-native';
import { color, palette, radius, shadow, spacing } from '../theme';
import { Text } from './ui';
import { env } from '../config/env';
import { useI18n } from '../i18n';

/** Soft version gate: a dismissible banner (shown once per session) instead of a blocking alert. */
export function UpdateBanner({
  version,
  message,
  storeUrl,
  onDismiss,
}: {
  version: string;
  message: string | null;
  storeUrl: string;
  onDismiss: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  return (
    <View
      style={[styles.wrap, shadow.raised, { top: insets.top + spacing[2] }]}
      accessibilityRole="alert"
    >
      <View style={styles.icon}>
        <Sparkles size={18} color={palette.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="small" weight="700" color={color.onDark}>
          {version
            ? t('app.update.available', { brand: env.brandName, version })
            : t('app.update.availableGeneric')}
        </Text>
        <Text variant="caption" color={color.onDarkMuted} numberOfLines={2}>
          {message?.trim() || t('app.update.availableBody')}
        </Text>
      </View>
      {storeUrl ? (
        <Pressable
          onPress={() => {
            void Linking.openURL(storeUrl).catch(() => undefined);
            onDismiss();
          }}
          accessibilityRole="button"
          accessibilityLabel={t('app.update.updateNow')}
          style={styles.cta}
        >
          <Text variant="caption" weight="700" color={palette.ink}>
            {t('app.update.update')}
          </Text>
        </Pressable>
      ) : null}
      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel={t('app.update.dismiss')}
        hitSlop={10}
      >
        <X size={18} color={color.onDarkMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    start: spacing[4],
    end: spacing[4],
    flexDirection: 'row',
    gap: spacing[3],
    alignItems: 'center',
    padding: spacing[3],
    borderRadius: radius.card,
    backgroundColor: color.surfaceDarkDeep,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: palette.lime400,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: {
    paddingHorizontal: spacing[3],
    minHeight: 32,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: palette.lime400,
  },
});
