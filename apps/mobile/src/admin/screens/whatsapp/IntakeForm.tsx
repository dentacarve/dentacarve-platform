import type { SettingValue } from '@dd/shared';
import { TextField } from '../../../components/ui';
import { Section, SwitchRow } from '../../kit';
import { CodeSelect, Hinted, NumberField, rangeError } from '../formparts/fields';
import { useCaseTypeCatalog, useTierCatalog } from '../formparts/queries';
import type { useSettingDraft } from '../formparts/setting';

type Info = ReturnType<typeof useSettingDraft<'whatsapp.intake'>>;
type Intake = SettingValue<'whatsapp.intake'>;
type NumberKey = {
  [K in keyof Intake]-?: Intake[K] extends number ? K : never;
}[keyof Intake];

export function IntakeForm({ info }: { info: Info }) {
  const { value: v, update, canEdit } = info;
  const caseTypes = useCaseTypeCatalog();
  const tiers = useTierCatalog();
  const p = (patch: Partial<Intake>) => update((x) => ({ ...x, ...patch }));
  const number = (key: NumberKey, label: string, min: number, max: number, hint?: string) => (
    <NumberField
      label={label}
      hint={hint}
      value={v[key]}
      error={rangeError(v[key], min, max)}
      editable={canEdit}
      onChange={(n) => p({ [key]: n ?? NaN })}
    />
  );
  const link = (key: 'webBaseUrl' | 'signupUrl', label: string, hint: string) => (
    <Hinted hint={hint}>
      <TextField
        label={label}
        value={v[key] ?? ''}
        editable={canEdit}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        onChangeText={(t) => p({ [key]: t.trim() || undefined })}
      />
    </Hinted>
  );
  return (
    <>
      <Section>
        <SwitchRow
          label="Accept scans on WhatsApp"
          hint="Off: inbound messages are ignored (no replies)."
          value={v.enabled}
          disabled={!canEdit}
          onChange={(enabled) => p({ enabled })}
        />
        <CodeSelect
          label="Case type when the note names none"
          value={v.defaultCaseTypeCode}
          rows={caseTypes.data}
          disabled={!canEdit}
          onChange={(defaultCaseTypeCode) => p({ defaultCaseTypeCode })}
        />
        <CodeSelect
          label="Turnaround when the note names none"
          value={v.defaultTierCode}
          rows={tiers.data}
          disabled={!canEdit}
          onChange={(defaultTierCode) => p({ defaultTierCode })}
        />
        {number(
          'mergeWindowMinutes',
          'Join the same draft within (min)',
          1,
          1440,
          'Files and notes sent within this window go into one draft.',
        )}
        {number(
          'maxMessagesPerHour',
          'Messages per sender per hour',
          1,
          1000,
          'Beyond this we stop processing and reply once.',
        )}
        {number('unknownReplyEveryHours', 'Sign-up reply to unknown numbers every (h)', 1, 720)}
      </Section>
      <Section
        title="Dentists in several clinics"
        description="With no clinic pinned we reply with a numbered list and hold their files until they answer “2” (or they start with “clinic 2 crown 36”). One bad answer is asked again; a second, or an answer after the hold time, drops the files with an explanation."
      >
        {number('clinicChoiceMinutes', 'Hold files for (min)', 1, 1440)}
        {number(
          'rememberClinicHours',
          'Remember their pick for (h)',
          0,
          720,
          '0 = ask every time.',
        )}
      </Section>
      <Section title="Links in replies">
        {link('webBaseUrl', 'Web address for case links', 'Blank: the normal website address.')}
        {link('signupUrl', 'Sign-up link for unknown numbers', 'Blank: the website login page.')}
      </Section>
    </>
  );
}
