import type { SettingValue } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { Button, TextField } from '../../../components/ui';
import { titleCase } from '../../format';
import { Actions, Empty, Section, SelectField, SwitchRow } from '../../kit';
import { adminApi } from '../../session';
import type { useSettingDraft } from '../formparts/setting';
import { TEMPLATES_KEY } from '../templates/TemplateSheet';

type Info = ReturnType<typeof useSettingDraft<'whatsapp.events'>>;
type Entry = SettingValue<'whatsapp.events'>[string];

export function EventsForm({ info }: { info: Info }) {
  const { value, update, canEdit } = info;
  const templates = useQuery({
    queryKey: TEMPLATES_KEY,
    queryFn: () => adminApi().admin.notificationTemplates(),
    enabled: canEdit,
  });
  const known = [...new Set((templates.data ?? []).map((t) => t.eventCode))]
    .filter((c) => !(c in value))
    .sort();
  const set = (code: string, patch: Partial<Entry>) =>
    update((v) => (v[code] ? { ...v, [code]: { ...v[code], ...patch } } : v));
  const rows = Object.entries(value);
  return (
    <>
      {canEdit ? (
        <SelectField
          value=""
          placeholder="Add an event"
          options={known.map((c) => ({ value: c, label: titleCase(c), hint: c }))}
          onChange={(c) =>
            update((v) => ({
              [c]: { enabled: false, templateName: c.toLowerCase(), language: 'en' },
              ...v,
            }))
          }
        />
      ) : null}
      {rows.length ? (
        rows.map(([code, e]) => (
          <Section key={code}>
            <SwitchRow
              label={titleCase(code)}
              hint={code}
              value={e.enabled}
              disabled={!canEdit}
              onChange={(enabled) => set(code, { enabled })}
            />
            <TextField
              label="Meta template name"
              value={e.templateName}
              editable={canEdit}
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={(t) =>
                set(code, { templateName: t.toLowerCase().replace(/[^a-z0-9_]/g, '_') })
              }
            />
            <TextField
              label="Language code"
              value={e.language}
              editable={canEdit}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={10}
              onChangeText={(language) => set(code, { language })}
            />
            {canEdit ? (
              <Actions>
                <Button
                  label="Remove"
                  size="md"
                  variant="ghost"
                  onPress={() =>
                    update((v) => Object.fromEntries(Object.entries(v).filter(([c]) => c !== code)))
                  }
                />
              </Actions>
            ) : null}
          </Section>
        ))
      ) : (
        <Empty title="No WhatsApp events" />
      )}
    </>
  );
}
