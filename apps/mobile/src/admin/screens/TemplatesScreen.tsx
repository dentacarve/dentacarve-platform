import { useMemo, useState } from 'react';
import {
  APP_LOCALE_NAMES,
  APP_LOCALES,
  type AppLocale,
  type NotificationTemplateDto,
} from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import type { Tone } from '../../theme';
import { useCan } from '../AdminAuthProvider';
import { AdminPage, Empty, Loaded, Note, Pills, Row, SearchField, Section } from '../kit';
import { adminApi } from '../session';
import { channelName, plainName, TEMPLATES_KEY, TemplateSheet } from './templates/TemplateSheet';

function stateOf(t: NotificationTemplateDto): { label: string; tone: Tone } {
  if (!t.override) return { label: 'Default', tone: 'neutral' };
  return t.override.active
    ? { label: 'Customised', tone: 'success' }
    : { label: 'Off', tone: 'warning' };
}

/** Text of every notification, per event, channel and language. */
export function TemplatesScreen() {
  const canEdit = useCan('notification.template.edit');
  const q = useQuery({
    queryKey: TEMPLATES_KEY,
    queryFn: () => adminApi().admin.notificationTemplates(),
  });
  const [locale, setLocale] = useState<AppLocale>('en');
  const [search, setSearch] = useState('');
  const [sel, setSel] = useState<{ t: NotificationTemplateDto; n: number } | null>(null);
  const [open, setOpen] = useState(false);
  const events = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const m = new Map<string, NotificationTemplateDto[]>();
    for (const t of q.data ?? []) {
      if ((t.locale || 'en') !== locale) continue;
      const text = `${plainName(t.eventCode)} ${t.eventCode} ${t.description}`.toLowerCase();
      if (needle && !text.includes(needle)) continue;
      m.set(t.eventCode, [...(m.get(t.eventCode) ?? []), t]);
    }
    return [...m.entries()];
  }, [q.data, locale, search]);

  return (
    <AdminPage
      title="Notification templates"
      onRefresh={() => q.refetch()}
      below={
        <Pills
          value={locale}
          onChange={setLocale}
          options={APP_LOCALES.map((l) => ({ value: l, label: APP_LOCALE_NAMES[l].native }))}
        />
      }
    >
      <Note>
        Each user gets the version in the language they chose in the app; missing ones fall back to
        English.
      </Note>
      <SearchField value={search} onChangeText={setSearch} placeholder="Search templates" />
      <Loaded query={q}>
        {() =>
          events.length ? (
            events.map(([code, rows]) => (
              <Section key={code} title={plainName(code)} description={rows[0]?.description}>
                {rows.map((t) => (
                  <Row
                    key={t.channel}
                    title={channelName(t.channel)}
                    chip={stateOf(t)}
                    onPress={() => {
                      setSel((s) => ({ t, n: (s?.n ?? 0) + 1 }));
                      setOpen(true);
                    }}
                  />
                ))}
              </Section>
            ))
          ) : (
            <Empty title="No templates" />
          )
        }
      </Loaded>
      {sel ? (
        <TemplateSheet
          key={sel.n}
          t={sel.t}
          canEdit={canEdit}
          open={open}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </AdminPage>
  );
}
