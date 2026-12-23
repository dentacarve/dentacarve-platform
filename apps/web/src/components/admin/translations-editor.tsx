'use client';
/**
 * Optional per-language display text for admin-entered catalogue data
 * (case types, Rx forms, tiers, plans). English stays in the normal fields;
 * this edits the `translations` JSON: {"ar": {"name": "…"}, "fr": {…}, "ru": {…}}.
 * Empty strings are dropped, so a blank field falls back to English.
 */
import {
  APP_LOCALE_NAMES,
  TRANSLATED_LOCALES,
  type TranslatedLocale,
  type Translations,
} from '@dd/shared';
import { useState } from 'react';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Segmented } from '@/components/ui/tabs';

export interface TranslationField {
  key: string;
  label: string;
  /** English source text (shown as the placeholder). */
  english: string;
  multiline?: boolean;
}

/** Drop empty strings and empty languages. */
export function cleanTranslations(v: Translations | null | undefined): Translations {
  const out: Translations = {};
  for (const l of TRANSLATED_LOCALES) {
    const m = v?.[l];
    if (!m) continue;
    const kept = Object.fromEntries(Object.entries(m).filter(([, s]) => s.trim() !== ''));
    if (Object.keys(kept).length) out[l] = kept;
  }
  return out;
}

export function TranslationsEditor({
  fields,
  value,
  onChange,
  title = 'Translations (optional)',
  idPrefix = 'tr',
}: {
  fields: TranslationField[];
  value: Translations | null | undefined;
  onChange: (v: Translations) => void;
  title?: string;
  idPrefix?: string;
}) {
  const [locale, setLocale] = useState<TranslatedLocale>('ar');
  const current = value ?? {};
  const filled = (l: TranslatedLocale) =>
    fields.filter((f) => (current[l]?.[f.key] ?? '').trim()).length;
  const set = (key: string, text: string) => {
    const next: Translations = {
      ...current,
      [locale]: { ...(current[locale] ?? {}), [key]: text },
    };
    onChange(cleanTranslations(next));
  };
  const dir = locale === 'ar' ? 'rtl' : 'ltr';

  return (
    <details className="rounded-card border border-border p-3">
      <summary className="cursor-pointer text-small font-semibold">
        {title}{' '}
        <span className="font-normal text-ink-muted">
          ·{' '}
          {TRANSLATED_LOCALES.map((l) => `${l.toUpperCase()} ${filled(l)}/${fields.length}`).join(
            ' · ',
          )}
        </span>
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-caption text-ink-muted">
          Shown to users who chose that language. Leave blank to show the English text.
        </p>
        <Segmented
          label="Language"
          value={locale}
          onChange={setLocale}
          options={TRANSLATED_LOCALES.map((l) => ({ value: l, label: APP_LOCALE_NAMES[l].native }))}
        />
        {fields.map((f) => {
          const id = `${idPrefix}-${locale}-${f.key}`.replace(/[^a-zA-Z0-9_-]/g, '_');
          const v = current[locale]?.[f.key] ?? '';
          return (
            <Field key={f.key} label={f.label} htmlFor={id}>
              {f.multiline ? (
                <Textarea
                  id={id}
                  dir={dir}
                  lang={locale}
                  value={v}
                  placeholder={f.english}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              ) : (
                <Input
                  id={id}
                  dir={dir}
                  lang={locale}
                  value={v}
                  placeholder={f.english}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              )}
            </Field>
          );
        })}
      </div>
    </details>
  );
}
