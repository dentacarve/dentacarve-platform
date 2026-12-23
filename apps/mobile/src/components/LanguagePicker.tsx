import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Globe } from 'lucide-react-native';
import { Card, Text } from './ui';
import { alpha, color, HIT, palette, radius, spacing } from '../theme';
import { changeLanguage, LOCALE_META, LOCALES, useI18n, type Locale } from '../i18n';

/** The four languages as radio rows (Account → Language, and the picker sheet). */
function LanguageOptions({ onPicked }: { onPicked?: (l: Locale) => void }) {
  const { locale, t } = useI18n();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('common.language.title')}>
      {LOCALES.map((l) => {
        const selected = l === locale;
        const meta = LOCALE_META[l];
        return (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${meta.nativeName} (${meta.englishName})`}
            onPress={() => {
              onPicked?.(l);
              changeLanguage(l);
            }}
            style={styles.option}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="body" weight={selected ? '700' : '500'}>
                {meta.nativeName}
              </Text>
              {meta.nativeName !== meta.englishName ? (
                <Text variant="caption" color={color.inkMuted}>
                  {meta.englishName}
                </Text>
              ) : null}
            </View>
            {selected ? <Check size={18} color={palette.teal700} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Account screen section: title + the four options in a card. */
export function LanguageSetting() {
  const { t } = useI18n();
  return (
    <>
      <Text variant="label" color={color.inkMuted} style={styles.label}>
        {t('common.language.title')}
      </Text>
      <Card style={{ paddingVertical: spacing[1] }}>
        <LanguageOptions />
      </Card>
    </>
  );
}

/**
 * Compact globe pill for first-run screens (login, sign-in prompt). Opens a
 * bottom sheet with the options. `onHeader` for the mint headers.
 */
export function LanguageChip({ onHeader = false }: { onHeader?: boolean }) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const fg = onHeader ? color.onHero : color.ink;
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t('common.language.title')}: ${LOCALE_META[locale].nativeName}`}
        hitSlop={8}
        style={[styles.chip, { borderColor: onHeader ? alpha(color.onHero, 0.3) : color.border }]}
      >
        <Globe size={14} color={fg} />
        <Text variant="caption" weight="600" color={fg}>
          {LOCALE_META[locale].nativeName}
        </Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable
          style={styles.backdrop}
          onPress={() => setOpen(false)}
          accessibilityRole="button"
          accessibilityLabel={t('common.actions.close')}
        />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing[4]) }]}>
          <Text variant="h3" style={{ marginBottom: spacing[2] }}>
            {t('common.language.subtitle')}
          </Text>
          <LanguageOptions onPicked={() => setOpen(false)} />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  label: { paddingHorizontal: 4, marginTop: spacing[3] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: HIT + 8,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[4],
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing[3],
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: color.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: spacing[4],
  },
});
