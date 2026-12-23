import { useState } from 'react';
import { View } from 'react-native';
import { type AdminTierDto, type UpsertTierRequest, UpsertTierRequestSchema } from '@dd/shared';
import { TextField } from '../../../components/ui';
import { spacing } from '../../../theme';
import { SelectField, useAction } from '../../kit';
import { adminApi } from '../../session';
import { EditSheet, NumField, withDetails } from '../config/shared';
import { TranslationsEditor } from '../config/translations';

export const TIERS_KEY = ['admin', 'tiers'];

export const CALENDARS: { value: UpsertTierRequest['calendar']; label: string }[] = [
  { value: '24x7', label: '24×7' },
  { value: 'BUSINESS_HOURS', label: 'Business hours' },
  { value: 'STAFFED_HOURS', label: 'Staffed hours' },
];
export const WHEN_FULL: { value: NonNullable<UpsertTierRequest['whenFull']>; label: string }[] = [
  { value: 'SHOW_NEXT_SLOT', label: 'Show next slot' },
  { value: 'WAITLIST', label: 'Waitlist' },
  { value: 'HIDE', label: 'Hide tier' },
];

const blank: UpsertTierRequest = {
  code: '',
  name: '',
  durationMinutes: 1440,
  calendar: '24x7',
  whenFull: 'SHOW_NEXT_SLOT',
  priceMultiplierBps: 10_000,
};

function fromDto(t: AdminTierDto): UpsertTierRequest {
  const { id: _id, ...rest } = t;
  return {
    ...rest,
    calendar: t.calendar as UpsertTierRequest['calendar'],
    whenFull: t.whenFull as UpsertTierRequest['whenFull'],
  };
}

/** Create or edit one tier (`source` null = new). */
export function TierSheet({
  source,
  readOnly,
  onClose,
}: {
  source: AdminTierDto | null;
  readOnly: boolean;
  onClose: () => void;
}) {
  const { run } = useAction();
  const [initial] = useState(() => (source ? fromDto(source) : blank));
  const [d, setD] = useState(initial);
  const patch = (p: Partial<UpsertTierRequest>) => setD((x) => ({ ...x, ...p }));
  return (
    <EditSheet
      title={source ? `${readOnly ? '' : 'Edit '}${source.name}` : 'New tier'}
      description="New SLA times apply to cases submitted after saving."
      dirty={JSON.stringify(d) !== JSON.stringify(initial)}
      readOnly={readOnly}
      check={() => {
        const r = UpsertTierRequestSchema.safeParse(d);
        const found = r.success
          ? []
          : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
        if (!source && !d.code) found.unshift('code: Required');
        return found;
      }}
      confirmTitle={`Save ${d.name || 'tier'}`}
      confirmDescription="New SLA times apply to cases submitted after saving."
      confirmLabel="Save tier"
      onClose={onClose}
      onSave={(reason) =>
        run(
          'save',
          () =>
            withDetails(() => {
              const body = { ...UpsertTierRequestSchema.parse(d), reason };
              return source
                ? adminApi().admin.updateTier(source.code, body)
                : adminApi().admin.createTier(body);
            }),
          { success: 'Tier saved', invalidate: [TIERS_KEY], rethrow: true },
        )
      }
    >
      <View pointerEvents={readOnly ? 'none' : 'auto'} style={{ gap: spacing[3] }}>
        <TextField
          label="Name"
          value={d.name}
          maxLength={80}
          onChangeText={(name) => patch({ name })}
        />
        <TextField
          label="Code"
          value={d.code ?? ''}
          editable={!source}
          autoCapitalize="characters"
          autoCorrect={false}
          onChangeText={(t) => patch({ code: t.toUpperCase().replace(/[^A-Z0-9_]/g, '') })}
        />
        <NumField
          label="Turnaround (hours)"
          min={0.5}
          scale={60}
          value={d.durationMinutes}
          onChange={(v) => patch({ durationMinutes: v ?? NaN })}
        />
        <SelectField
          label="Calendar"
          value={d.calendar}
          options={CALENDARS}
          onChange={(calendar) => patch({ calendar })}
        />
        <NumField
          label="Daily capacity"
          hint="Empty = unlimited"
          min={1}
          value={d.capacityLimit}
          onChange={(capacityLimit) => patch({ capacityLimit })}
        />
        <SelectField
          label="When full"
          value={d.whenFull ?? 'SHOW_NEXT_SLOT'}
          options={WHEN_FULL}
          onChange={(whenFull) => patch({ whenFull })}
        />
        <NumField
          label="Price multiplier"
          hint="1.00 = base price"
          min={0.1}
          scale={10_000}
          value={d.priceMultiplierBps}
          onChange={(v) => patch({ priceMultiplierBps: v ?? NaN })}
        />
        <TextField
          label="Time zone"
          value={d.timeZone ?? 'Asia/Kolkata'}
          maxLength={64}
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(timeZone) => patch({ timeZone })}
        />
      </View>
      <TranslationsEditor
        readOnly={readOnly}
        fields={[{ key: 'name', label: 'Name', english: d.name }]}
        value={d.translations}
        onChange={(translations) => patch({ translations })}
      />
    </EditSheet>
  );
}
