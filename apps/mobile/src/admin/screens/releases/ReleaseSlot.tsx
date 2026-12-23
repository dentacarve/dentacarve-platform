import { StyleSheet, View } from 'react-native';
import type { OtaReleaseDto } from '@dd/shared';
import { Button, Chip, FilterPill, ProgressBar, Text } from '../../../components/ui';
import { color, spacing, type Tone } from '../../../theme';
import { ago } from '../../format';
import { Actions, Empty, KV, Note, Section } from '../../kit';
import { MoreRows } from '../reports/MoreRows';
import { type PendingRelease, PLATFORM_LABEL, type ReleasePlatform, type SlotRow } from './slots';

const LADDER = [20, 40, 60, 80, 100];
const STATUS: Record<OtaReleaseDto['status'], { label: string; tone: Tone }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  PUBLISHED: { label: 'Published', tone: 'success' },
  ARCHIVED: { label: 'Archived', tone: 'neutral' },
};

export function ReleaseSlot({
  platform,
  rows,
  canEdit,
  onAction,
}: {
  platform: ReleasePlatform;
  rows: SlotRow[];
  canEdit: boolean;
  onAction: (p: PendingRelease) => void;
}) {
  return (
    <Section
      title={`${PLATFORM_LABEL[platform]} updates`}
      description={`${rows.length} release${rows.length === 1 ? '' : 's'}`}
    >
      {rows
        .filter((x) => x.live)
        .map(({ r }) => (
          <KV
            key={r.id}
            label={`Live on runtime ${r.runtimeVersion}`}
            value={`OTA #${r.sequence} · ${r.rolloutPercent ? `${r.rolloutPercent}%` : 'paused'}`}
          />
        ))}
      {rows.length ? (
        <MoreRows
          rows={rows}
          step={6}
          render={(x) => <Release row={x} canEdit={canEdit} onAction={onAction} />}
        />
      ) : (
        <Empty
          title="No releases yet"
          body="Publish from CI (ota-publish workflow) and it appears here."
        />
      )}
    </Section>
  );
}

function Release({
  row: { r, live, blocked, prevSequence },
  canEdit,
  onAction,
}: {
  row: SlotRow;
  canEdit: boolean;
  onAction: (p: PendingRelease) => void;
}) {
  const facts = [
    `Runtime ${r.runtimeVersion}`,
    r.gitCommit?.slice(0, 7),
    `${r.assetCount} assets`,
    r.publishedAt ? `published ${ago(r.publishedAt)}` : `created ${ago(r.createdAt)}`,
  ].filter(Boolean);
  return (
    <View style={styles.release}>
      <View style={styles.head}>
        <Text variant="body" weight="700">
          OTA #{r.sequence}
        </Text>
        {live ? <Chip label="Live" tone="success" /> : <Chip {...STATUS[r.status]} />}
        {r.kind === 'ROLLBACK' ? <Chip label="Rollback to store build" tone="warning" /> : null}
      </View>
      {r.message ? <Text variant="small">{r.message}</Text> : null}
      <Text variant="caption" color={color.inkMuted}>
        {facts.join(' · ')}
      </Text>
      {live ? (
        <>
          <ProgressBar value={r.rolloutPercent / 100} label={`Rollout of #${r.sequence}`} />
          <Text variant="small" weight="600">
            {r.rolloutPercent ? `Now at ${r.rolloutPercent}%` : 'Paused at 0%'}
          </Text>
        </>
      ) : null}
      {r.status !== 'ARCHIVED' && blocked ? <Note tone="warning">{blocked}</Note> : null}
      {canEdit && r.status !== 'ARCHIVED' ? (
        <>
          {blocked ? null : (
            <>
              {live ? null : <Note>Publish at</Note>}
              <View style={styles.ladder}>
                {LADDER.map((pct) => {
                  const current = live && pct === r.rolloutPercent;
                  return (
                    <FilterPill
                      key={pct}
                      label={`${pct}%`}
                      selected={current}
                      onPress={() => {
                        if (!current) onAction({ kind: 'rollout', r, pct });
                      }}
                    />
                  );
                })}
              </View>
            </>
          )}
          <Actions>
            {live ? (
              <>
                <Button
                  label="Pause"
                  size="md"
                  variant="ghost"
                  disabled={r.rolloutPercent === 0}
                  onPress={() => onAction({ kind: 'rollout', r, pct: 0 })}
                />
                <Button
                  label={prevSequence ? `Roll back to #${prevSequence}` : 'Roll back'}
                  size="md"
                  variant="ghost"
                  onPress={() => onAction({ kind: 'rollback', r, prev: prevSequence })}
                />
              </>
            ) : null}
            <Button
              label="Archive"
              size="md"
              variant="ghost"
              onPress={() => onAction({ kind: 'archive', r })}
            />
          </Actions>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  release: {
    gap: spacing[2],
    paddingTop: spacing[3],
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing[2] },
  ladder: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
});
