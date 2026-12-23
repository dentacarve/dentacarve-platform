/**
 * Optional display text per language for case types, Rx forms and tiers.
 * English stays in the normal fields; empty text is dropped, so it falls back to English.
 */
import { useState } from 'react';
import {
  APP_LOCALE_NAMES,
  TRANSLATED_LOCALES,
  type TranslatedLocale,
  type Translations,
} from '@dd/shared';
import { TextField } from '../../../components/ui';
import { Note, Pills } from '../../kit';
import { Fold } from './shared';

export interface TranslationField {
  key: string;
  label: string;
  english: string;
}

function clean(v: Translations): Translations {
  const out: Translations = {};
  for (const l of TRANSLATED_LOCALES) {
    const kept = Object.entries(v[l] ?? {}).filter(([, s]) => s.trim() !== '');
    if (kept.length) out[l] = Object.fromEntries(kept);
  }
  return out;
}

export function TranslationsEditor({
  title = 'Translations (optional)',
  fields,
  value,
  onChange,
  readOnly,
}: {
  title?: string;
  fields: TranslationField[];
  value: Translations | null | undefined;
  onChange: (v: Translations) => void;
  readOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [locale, setLocale] = useState<TranslatedLocale>('ar');
  const current = value ?? {};
  const filled = (l: TranslatedLocale) =>
    fields.filter((f) => (current[l]?.[f.key] ?? '').trim()).length;
  const rtl = locale === 'ar';
  return (
    <Fold
      title={title}
      subtitle={TRANSLATED_LOCALES.map(
        (l) => `${l.toUpperCase()} ${filled(l)}/${fields.length}`,
      ).join(' · ')}
      open={open}
      onToggle={() => setOpen(!open)}
    >
      <Note>Shown to users who chose that language. Leave blank to show the English text.</Note>
      <Pills<TranslatedLocale>
        value={locale}
        onChange={setLocale}
        options={TRANSLATED_LOCALES.map((l) => ({ value: l, label: APP_LOCALE_NAMES[l].native }))}
      />
      {fields.map((f) => (
        <TextField
          key={`${locale}:${f.key}`}
          label={f.label}
          value={current[locale]?.[f.key] ?? ''}
          placeholder={f.english}
          editable={!readOnly}
          style={{ writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' }}
          onChangeText={(text) =>
            onChange(clean({ ...current, [locale]: { ...current[locale], [f.key]: text } }))
          }
        />
      ))}
    </Fold>
  );
}
