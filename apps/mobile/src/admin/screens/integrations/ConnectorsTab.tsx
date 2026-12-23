import { type ReactNode, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import type { AdminIntegrationsOverview, ConnectorInfo, UpdateConnectorRequest } from '@dd/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Chip } from '../../../components/ui';
import { spacing, type Tone } from '../../../theme';
import { useCan } from '../../AdminAuthProvider';
import { num } from '../../format';
import { Actions, AdminPage, Loaded, Note, Section, Stats, SwitchRow, useAction } from '../../kit';
import { adminApi } from '../../session';
import { CodeSelect, NumberField, rangeError } from '../formparts/fields';
import { useCaseTypeCatalog, useTierCatalog } from '../formparts/queries';
import { OVERVIEW_KEY, useIntegrations } from './query';

const AVAIL: Record<ConnectorInfo['availability'], { label: string; tone: Tone }> = {
  AVAILABLE: { label: 'Available', tone: 'success' },
  PARTNER_REQUIRED: { label: 'Partner agreement needed', tone: 'warning' },
  DEV_ONLY: { label: 'Dev / test only', tone: 'neutral' },
};

export function ConnectorsTab({ pills }: { pills: ReactNode }) {
  const qc = useQueryClient();
  const q = useIntegrations();
  const canEdit = useCan('config.edit');
  const { run, busy } = useAction();
  const locked = !canEdit || !!busy;
  const save = (body: UpdateConnectorRequest) =>
    run(
      'save',
      async () => qc.setQueryData(OVERVIEW_KEY, await adminApi().admin.updateIntegrations(body)),
      { success: 'Saved' },
    );
  return (
    <AdminPage title="Scanner integrations" below={pills} onRefresh={() => q.refetch()}>
      <Loaded query={q}>
        {(d) => (
          <>
            <Stats
              items={[
                { label: 'Active connections', value: num(d.totals.connections) },
                { label: 'Scans imported (7 days)', value: num(d.totals.importsLast7d) },
                {
                  label: 'Failed syncs (24 h)',
                  value: num(d.totals.failedSyncsLast24h),
                  warn: d.totals.failedSyncsLast24h > 0,
                },
              ]}
            />
            <Note>
              Partner clouds stay off for customers until their credentials are set on the server.
            </Note>
            {d.connectors.map((c) => (
              <Section key={c.code}>
                <SwitchRow
                  label={c.name}
                  hint={c.vendor}
                  value={c.enabled}
                  disabled={locked}
                  onChange={(enabled) => void save({ connector: c.code, enabled })}
                />
                <Note>{c.description}</Note>
                <View style={styles.chips}>
                  <Chip {...AVAIL[c.availability]} />
                  <Chip
                    label={c.configured ? 'Credentials set' : 'No credentials'}
                    tone={c.configured ? 'success' : 'neutral'}
                  />
                  <Chip
                    label={
                      c.auth === 'NONE' ? 'No login' : c.auth === 'OAUTH2' ? 'OAuth2' : 'API key'
                    }
                  />
                  {c.supportsWebhooks ? <Chip label="Webhooks" /> : null}
                  {c.supportsPushBack ? <Chip label="Push back" /> : null}
                </View>
                {c.docsUrl ? (
                  <Actions>
                    <Button
                      label="Docs"
                      size="md"
                      variant="ghost"
                      onPress={() => void Linking.openURL(c.docsUrl ?? '').catch(() => undefined)}
                    />
                  </Actions>
                ) : null}
              </Section>
            ))}
            <Section title="Sync options">
              <SwitchRow
                label="Hourly polling"
                hint="Checks every connected account once an hour, never more often."
                value={d.settings.pollEnabled}
                disabled={locked}
                onChange={(pollEnabled) => void save({ pollEnabled })}
              />
              <SwitchRow
                label="Create draft orders automatically"
                hint={`New imports become ${d.settings.defaultCaseTypeCode.toLowerCase()} / ${d.settings.defaultTierCode.toLowerCase()} drafts (when the scanner sent the teeth).`}
                value={d.settings.autoCreateDraft}
                disabled={locked}
                onChange={(autoCreateDraft) => void save({ autoCreateDraft })}
              />
              <ImportDefaults
                key={JSON.stringify(d.settings)}
                settings={d.settings}
                canEdit={canEdit}
                busy={!!busy}
                onSave={save}
              />
            </Section>
          </>
        )}
      </Loaded>
    </AdminPage>
  );
}

/** Case type and turnaround for drafts made from imports, and the most scans per sync. */
function ImportDefaults({
  settings,
  canEdit,
  busy,
  onSave,
}: {
  settings: AdminIntegrationsOverview['settings'];
  canEdit: boolean;
  busy: boolean;
  onSave: (b: UpdateConnectorRequest) => Promise<unknown>;
}) {
  const saved = {
    defaultCaseTypeCode: settings.defaultCaseTypeCode,
    defaultTierCode: settings.defaultTierCode,
    maxPerSync: settings.maxPerSync,
  };
  const [v, setV] = useState(saved);
  const canList = useCan(['price.edit', 'price.view', 'config.view']);
  const caseTypes = useCaseTypeCatalog(canList);
  const tiers = useTierCatalog(canList);
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  const badMax = rangeError(v.maxPerSync, 1, 200);
  return (
    <>
      <CodeSelect
        label="Draft case type"
        value={v.defaultCaseTypeCode}
        rows={caseTypes.data}
        disabled={!canEdit}
        onChange={(defaultCaseTypeCode) => setV({ ...v, defaultCaseTypeCode })}
      />
      <CodeSelect
        label="Draft turnaround"
        value={v.defaultTierCode}
        rows={tiers.data}
        disabled={!canEdit}
        onChange={(defaultTierCode) => setV({ ...v, defaultTierCode })}
      />
      <NumberField
        label="Max scans per sync"
        value={v.maxPerSync}
        error={badMax}
        editable={canEdit}
        onChange={(n) => setV({ ...v, maxPerSync: n ?? NaN })}
      />
      {canEdit ? (
        <Button
          label="Save defaults"
          size="md"
          disabled={busy || !dirty || !!badMax}
          onPress={() => void onSave(v)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
});
