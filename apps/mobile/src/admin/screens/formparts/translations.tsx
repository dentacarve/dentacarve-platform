import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  APP_LOCALE_NAMES,
  TRANSLATED_LOCALES,
  type TranslatedLocale,
  type Translations,
} from '@dd/shared';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Text, TextField } from '../../../components/ui';
import { color, HIT, radius, spacing } from '../../../theme';
import { Note, Pills } from '../../kit';

export interface TranslationField {
  key: string;
  label: string;
  /** English source text, shown as the placeholder. */
  english: string;
  multiline?: boolean;
}

/** Empty texts are dropped, so a blank field falls back to English. */
function cleanTranslations(v: Translations): Translations {
  const out: Translations = {};
  for (const l of TRANSLATED_LOCALES) {
    const kept = Object.entries(v[l] ?? {}).filter(([, s]) => s.trim() !== '');
    if (kept.length) out[l] = Object.fromEntries(kept);
  }
  return out;
}

export function TranslationsEditor({
  fields,
  value,
  onChange,
}: {
  fields: TranslationField[];
  value: Translations | null | undefined;
  onChange: (v: Translations) => void;
}) {
  const [open, setOpen] = useState(false);
  const [locale, setLocale] = useState<TranslatedLocale>('ar');
  const current = value ?? {};
  const filled = (l: TranslatedLocale) =>
    fields.filter((f) => (current[l]?.[f.key] ?? '').trim()).length;
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <View style={styles.box}>
      <Pressable
        style={styles.head}
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <View style={styles.flex}>
          <Text variant="body" weight="600">
            Translations (optional)
          </Text>
          <Text variant="caption" color={color.inkMuted}>
            {TRANSLATED_LOCALES.map((l) => `${l.toUpperCase()} ${filled(l)}/${fields.length}`).join(
              ' · ',
            )}
          </Text>
        </View>
        <Icon size={18} color={color.inkMuted} />
      </Pressable>
      {open ? (
        <>
          <Note>Shown to users who chose that language. Leave blank to show the English text.</Note>
          <Pills
            value={locale}
            onChange={setLocale}
            options={TRANSLATED_LOCALES.map((l) => ({
              value: l,
              label: APP_LOCALE_NAMES[l].native,
            }))}
          />
          {fields.map((f) => (
            <TextField
              key={`${locale}-${f.key}`}
              label={f.label}
              value={current[locale]?.[f.key] ?? ''}
              placeholder={f.english}
              multiline={f.multiline}
              style={locale === 'ar' ? styles.rtl : undefined}
              onChangeText={(t) =>
                onChange(
                  cleanTranslations({ ...current, [locale]: { ...current[locale], [f.key]: t } }),
                )
              }
            />
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  box: {
    gap: spacing[3],
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    padding: spacing[3],
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: HIT },
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
});
