import { type ReactNode, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  ANALYTICS_EVENT_NAMES,
  type AnalyticsCategory,
  AnalyticsCategorySchema,
  type AnalyticsEventRow,
  type AnalyticsEventsQuery,
  type AnalyticsSource,
  AnalyticsSourceSchema,
} from '@dd/shared';
import { Button, Text, TextField } from '../../../components/ui';
import { color } from '../../../theme';
import { dateTime, titleCase } from '../../format';
import {
  Actions,
  AdminListPage,
  KV,
  RowCard,
  Section,
  SelectField,
  shareApiFile,
  Sheet,
  useAction,
} from '../../kit';
import { adminApi } from '../../session';
import { CONSENT_NOTE, propertyLines, type Range } from './helpers';

const PAGE = 50;

interface Filters {
  name: string;
  category: AnalyticsCategory | '';
  source: AnalyticsSource | '';
  userId: string;
  orgId: string;
  sessionId: string;
  path: string;
}
const EMPTY: Filters = {
  name: '',
  category: '',
  source: '',
  userId: '',
  orgId: '',
  sessionId: '',
  path: '',
};

function toQuery(range: Range, f: Filters): AnalyticsEventsQuery {
  return {
    ...range,
    name: f.name || undefined,
    category: f.category || undefined,
    source: f.source || undefined,
    userId: f.userId.trim() || undefined,
    orgId: f.orgId.trim() || undefined,
    sessionId: f.sessionId.trim() || undefined,
    path: f.path.trim() || undefined,
  };
}

export function EventsExplorer({
  title,
  below,
  range,
  period,
}: {
  title: string;
  below: ReactNode;
  range: Range;
  period: ReactNode;
}) {
  const { run, busy } = useAction();
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [applied, setApplied] = useState<Filters>(EMPTY);
  const [filtering, setFiltering] = useState(false);
  const [open, setOpen] = useState<AnalyticsEventRow | null>(null);
  const query = toQuery(range, applied);
  const count = Object.values(applied).filter((v) => v.trim()).length;
  const set = (p: Partial<Filters>) => setDraft((d) => ({ ...d, ...p }));

  const q = useInfiniteQuery({
    queryKey: ['admin', 'analytics', 'events', query],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const p = await adminApi().analytics.events({ ...query, limit: PAGE, cursor: pageParam });
      return { items: p.rows, nextCursor: p.nextCursor };
    },
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });

  const exportCsv = () =>
    void run('csv', () =>
      shareApiFile(
        '/v1/admin/analytics/events/export',
        `events-${range.from}-${range.to}.csv`,
        'text/csv',
        { ...query },
      ),
    );

  return (
    <>
      <AdminListPage
        title={title}
        below={below}
        query={q}
        keyOf={(r) => r.id}
        empty={count ? 'No events match these filters' : 'No events in this period'}
        emptyBody={count ? 'Try a wider period or fewer filters.' : CONSENT_NOTE}
        top={
          <>
            {period}
            <Section
              title="Events explorer"
              description="Newest first, for the period above. Properties are ids and codes only, never personal data."
            >
              <Actions>
                <Button
                  label={count ? `Filters (${count})` : 'Filters'}
                  size="md"
                  variant="ghost"
                  onPress={() => {
                    setDraft(applied);
                    setFiltering(true);
                  }}
                />
                {count ? (
                  <Button
                    label="Clear"
                    size="md"
                    variant="ghost"
                    onPress={() => setApplied(EMPTY)}
                  />
                ) : null}
                <Button
                  label="Export CSV"
                  size="md"
                  variant="ghost"
                  loading={busy === 'csv'}
                  onPress={exportCsv}
                />
              </Actions>
            </Section>
          </>
        }
        renderItem={(r) => {
          const props = propertyLines(r.properties);
          return (
            <RowCard
              title={r.name}
              subtitle={r.path}
              meta={`${titleCase(r.category)} · ${dateTime(r.occurredAt)}`}
              chip={{ label: r.source, tone: r.source === 'server' ? 'review' : 'neutral' }}
              onPress={() => setOpen(r)}
            >
              {props.length ? (
                <Text variant="caption" color={color.inkMuted} numberOfLines={3}>
                  {props.map((p) => `${p.key}=${p.value}`).join(' · ')}
                </Text>
              ) : null}
            </RowCard>
          );
        }}
      />

      <Sheet
        open={filtering}
        onClose={() => setFiltering(false)}
        title="Filter events"
        footer={
          <Button
            label="Apply"
            onPress={() => {
              setApplied(draft);
              setFiltering(false);
            }}
          />
        }
      >
        <SelectField
          label="Event"
          value={draft.name}
          onChange={(name) => set({ name })}
          options={[
            { value: '', label: 'Any event' },
            ...ANALYTICS_EVENT_NAMES.map((n) => ({ value: n as string, label: n as string })),
          ]}
        />
        <SelectField<AnalyticsCategory | ''>
          label="Category"
          value={draft.category}
          onChange={(category) => set({ category })}
          options={[
            { value: '', label: 'Any category' },
            ...AnalyticsCategorySchema.options.map((c) => ({ value: c, label: titleCase(c) })),
          ]}
        />
        <SelectField<AnalyticsSource | ''>
          label="Source"
          value={draft.source}
          onChange={(source) => set({ source })}
          options={[
            { value: '', label: 'Any source' },
            ...AnalyticsSourceSchema.options.map((s) => ({ value: s, label: s })),
          ]}
        />
        <TextField
          label="Path starts with"
          value={draft.path}
          onChangeText={(path) => set({ path })}
          placeholder="/pricing"
          maxLength={300}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {(
          [
            ['userId', 'User id'],
            ['orgId', 'Org id'],
            ['sessionId', 'Session id'],
          ] as const
        ).map(([key, label]) => (
          <TextField
            key={key}
            label={label}
            value={draft[key]}
            onChangeText={(v) => set({ [key]: v })}
            maxLength={40}
            autoCapitalize="none"
            autoCorrect={false}
          />
        ))}
      </Sheet>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name ?? 'Event'}>
        {open ? (
          <>
            <KV label="When" value={dateTime(open.occurredAt)} />
            <KV label="Category" value={titleCase(open.category)} />
            <KV label="Source" value={open.source} />
            <KV label="Path" value={open.path ?? '—'} />
            <KV label="User" value={open.userId ?? '—'} />
            <KV label="Org" value={open.orgId ?? '—'} />
            <KV label="Session" value={open.sessionId ?? '—'} />
            {propertyLines(open.properties).map((p) => (
              <KV key={p.key} label={p.key} value={p.value} />
            ))}
          </>
        ) : null}
      </Sheet>
    </>
  );
}
