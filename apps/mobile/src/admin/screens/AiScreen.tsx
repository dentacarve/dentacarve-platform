import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import type { AdminAiOverview, UpdateAiSettingsRequest } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Chip, Text } from '../../components/ui';
import { color, spacing } from '../../theme';
import { useCan } from '../AdminAuthProvider';
import { num } from '../format';
import {
  Actions,
  AdminPage,
  Loaded,
  Note,
  RowCard,
  Section,
  Stats,
  SwitchRow,
  useAction,
} from '../kit';
import { adminApi } from '../session';
import { NumberField, rangeError } from './formparts/fields';

const KEY = ['admin', 'ai'];

/** Scan pre-check, the submit gate, and the AI prep package designers start from. */
export function AiScreen() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => adminApi().admin.ai() });
  const canEdit = useCan('config.edit');
  const { run, busy } = useAction();
  const save = (body: UpdateAiSettingsRequest) =>
    run('save', async () => qc.setQueryData(KEY, await adminApi().admin.updateAi(body)), {
      success: 'Saved',
    });
  const locked = !canEdit || !!busy;
  return (
    <AdminPage title="AI & scan checks" onRefresh={() => q.refetch()}>
      <Loaded query={q}>
        {(d) => (
          <>
            <Stats
              items={[
                { label: 'Scans checked (7 days)', value: num(d.stats.analysesLast7d) },
                { label: 'Average score', value: num(d.stats.averageScore) },
                { label: 'Warned', value: num(d.stats.warned), warn: d.stats.warned > 0 },
                { label: 'Too low', value: num(d.stats.blocked), warn: d.stats.blocked > 0 },
                { label: 'Prep packages ready', value: num(d.stats.draftsReady) },
              ]}
            />
            {!d.workerConfigured ? (
              <Note tone="warning">
                The geometry worker is not set up: scans are checked with the basic built-in STL
                check and prep packages carry notes only.
              </Note>
            ) : null}
            <Quality
              key={JSON.stringify(d.quality)}
              saved={d.quality}
              canEdit={canEdit}
              busy={!!busy}
              onSave={(quality) => void save({ quality })}
            />
            <Section
              title="AI first draft"
              description="What runs after a case is submitted. Designers see the result in their AI pre-check panel."
            >
              <SwitchRow
                label="AI prep package on"
                value={d.draft.enabled}
                disabled={locked}
                onChange={(enabled) => void save({ draft: { ...d.draft, enabled } })}
              />
              <SwitchRow
                label="Start automatically on submit"
                hint="Otherwise designers start it from the workbench."
                value={d.draft.autoOnSubmit}
                disabled={locked}
                onChange={(autoOnSubmit) => void save({ draft: { ...d.draft, autoOnSubmit } })}
              />
              <Text variant="small" weight="600" color={color.inkMuted}>
                Per case type
              </Text>
              {d.caseTypes.map((ct) => (
                <SwitchRow
                  key={ct.code}
                  label={ct.name}
                  value={!!d.draft.caseTypes[ct.code]}
                  disabled={locked || !d.draft.enabled}
                  onChange={(on) =>
                    void save({
                      draft: { ...d.draft, caseTypes: { ...d.draft.caseTypes, [ct.code]: on } },
                    })
                  }
                />
              ))}
            </Section>
            <Text variant="h3" accessibilityRole="header">
              Providers
            </Text>
            <Note>
              Chosen in the server settings. External AI crown design needs a contract and keys.
            </Note>
            {d.providers.map((p) => (
              <RowCard key={p.code} title={p.name} subtitle={p.description}>
                <View style={styles.chips}>
                  {p.active ? <Chip label="Active" tone="review" /> : null}
                  <Chip {...AVAIL[p.availability]} />
                </View>
                {p.docsUrl ? (
                  <Actions>
                    <Button
                      label="Docs"
                      size="md"
                      variant="ghost"
                      onPress={() => void Linking.openURL(p.docsUrl ?? '').catch(() => undefined)}
                    />
                  </Actions>
                ) : null}
              </RowCard>
            ))}
          </>
        )}
      </Loaded>
    </AdminPage>
  );
}

const AVAIL = {
  AVAILABLE: { label: 'Built in', tone: 'success' },
  PARTNER_REQUIRED: { label: 'Contract needed', tone: 'warning' },
  DEV_ONLY: { label: 'Dev only', tone: 'neutral' },
} as const;

type QualitySettings = AdminAiOverview['quality'];

function Quality({
  saved,
  canEdit,
  busy,
  onSave,
}: {
  saved: QualitySettings;
  canEdit: boolean;
  busy: boolean;
  onSave: (q: QualitySettings) => void;
}) {
  const [v, setV] = useState(saved);
  const p = (x: Partial<QualitySettings>) => setV((o) => ({ ...o, ...x }));
  const warnError = rangeError(v.warnBelowScore, 0, 100);
  const blockError =
    rangeError(v.blockBelowScore, 0, 100) ??
    (v.blockBelowScore > v.warnBelowScore ? 'Must be at or below the warn score' : null);
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  return (
    <Section
      title="Scan quality check"
      description="Every uploaded scan gets a 0 to 100 score with plain-English issues (holes, resolution, units, fragments)."
    >
      <SwitchRow
        label="Check scans after upload"
        value={v.analyzeOnUpload}
        disabled={!canEdit}
        onChange={(analyzeOnUpload) => p({ analyzeOnUpload })}
      />
      <NumberField
        label="Warn below score"
        value={v.warnBelowScore}
        error={warnError}
        editable={canEdit}
        onChange={(n) => p({ warnBelowScore: n ?? NaN })}
      />
      <NumberField
        label="Too low below score"
        value={v.blockBelowScore}
        error={blockError}
        editable={canEdit}
        onChange={(n) => p({ blockBelowScore: n ?? NaN })}
      />
      <SwitchRow
        label="Stop submit when quality is too low"
        hint="Off: customers are warned but can still submit."
        value={v.blockSubmit}
        disabled={!canEdit}
        onChange={(blockSubmit) => p({ blockSubmit })}
      />
      <SwitchRow
        label="Serious issues count as too low"
        hint="For example large holes or wrong units, whatever the score."
        value={v.blockOnErrorIssues}
        disabled={!canEdit}
        onChange={(blockOnErrorIssues) => p({ blockOnErrorIssues })}
      />
      {canEdit ? (
        <Button
          label="Save thresholds"
          size="md"
          disabled={busy || !dirty || !!warnError || !!blockError}
          onPress={() => onSave(v)}
        />
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
});
