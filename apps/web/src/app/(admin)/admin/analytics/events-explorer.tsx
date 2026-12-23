'use client';
/**
 * Events explorer (the earlier app analytics/events/events-client.tsx pattern: filter bar,
 * newest first, "Load more" keyset paging) plus a CSV export of the same
 * filter through the BFF.
 */
import { analyticsPaths } from '@dd/api-client';
import {
  ANALYTICS_EVENT_NAMES,
  type AnalyticsCategory,
  AnalyticsCategorySchema,
  type AnalyticsEventsQuery,
  type AnalyticsSource,
  AnalyticsSourceSchema,
} from '@dd/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { FileSpreadsheet, Search, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { api } from '@/lib/api/client';
import { dateTime, titleCase } from '@/lib/format';
import { CONSENT_NOTE, propertyChips } from './helpers';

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

function toQuery(range: { from: string; to: string }, f: Filters): AnalyticsEventsQuery {
  const q: AnalyticsEventsQuery = { ...range };
  if (f.name) q.name = f.name;
  if (f.category) q.category = f.category;
  if (f.source) q.source = f.source;
  if (f.userId.trim()) q.userId = f.userId.trim();
  if (f.orgId.trim()) q.orgId = f.orgId.trim();
  if (f.sessionId.trim()) q.sessionId = f.sessionId.trim();
  if (f.path.trim()) q.path = f.path.trim();
  return q;
}

function Id({ v }: { v: string | null }) {
  if (!v) return <span className="text-ink-muted">—</span>;
  return (
    <span className="block max-w-32 truncate font-mono text-caption" title={v}>
      {v}
    </span>
  );
}

export function EventsExplorer({ range }: { range: { from: string; to: string } }) {
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [applied, setApplied] = useState<Filters>(EMPTY);
  const query = toQuery(range, applied);

  const q = useInfiniteQuery({
    queryKey: ['analytics', 'events', query],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.analytics.events({ ...query, limit: PAGE, ...(pageParam ? { cursor: pageParam } : {}) }),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const rows = q.data?.pages.flatMap((p) => p.rows) ?? [];
  const filtered = Object.values(applied).some(Boolean);

  const set =
    <K extends keyof Filters>(k: K) =>
    (e: { target: { value: string } }) =>
      setDraft((d) => ({ ...d, [k]: e.target.value as Filters[K] }));
  const apply = (e: FormEvent) => {
    e.preventDefault();
    setApplied(draft);
  };
  const clear = () => {
    setDraft(EMPTY);
    setApplied(EMPTY);
  };
  const exportCsv = () => {
    // Authenticated download through the BFF (cookie → bearer); attachment disposition.
    window.open(`/api/bff${analyticsPaths.eventsCsv(query)}`, '_blank', 'noopener');
  };

  return (
    <Card className="relative">
      <CardHeader
        title="Events explorer"
        description="Newest first, for the period above. Properties are whitelisted ids and codes only — never personal data."
        actions={
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            <FileSpreadsheet className="size-4" aria-hidden /> Export CSV
          </Button>
        }
      />
      <form className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={apply}>
        <Field label="Event" htmlFor="ev-name">
          <Select id="ev-name" value={draft.name} onChange={set('name')}>
            <option value="">Any event</option>
            {ANALYTICS_EVENT_NAMES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Category" htmlFor="ev-cat">
          <Select id="ev-cat" value={draft.category} onChange={set('category')}>
            <option value="">Any category</option>
            {AnalyticsCategorySchema.options.map((c) => (
              <option key={c} value={c}>
                {titleCase(c)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Source" htmlFor="ev-src">
          <Select id="ev-src" value={draft.source} onChange={set('source')}>
            <option value="">Any source</option>
            {AnalyticsSourceSchema.options.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Path starts with" htmlFor="ev-path">
          <Input
            id="ev-path"
            value={draft.path}
            onChange={set('path')}
            placeholder="/pricing"
            maxLength={300}
          />
        </Field>
        <Field label="User id" htmlFor="ev-user">
          <Input id="ev-user" value={draft.userId} onChange={set('userId')} maxLength={40} />
        </Field>
        <Field label="Org id" htmlFor="ev-org">
          <Input id="ev-org" value={draft.orgId} onChange={set('orgId')} maxLength={40} />
        </Field>
        <Field label="Session id" htmlFor="ev-session">
          <Input
            id="ev-session"
            value={draft.sessionId}
            onChange={set('sessionId')}
            maxLength={40}
          />
        </Field>
        <div className="flex flex-wrap items-end gap-2">
          <Button type="submit" loading={q.isFetching && !q.isFetchingNextPage}>
            <Search className="size-4" aria-hidden /> Apply
          </Button>
          <Button variant="ghost" onClick={clear} disabled={!filtered && draft === EMPTY}>
            <X className="size-4" aria-hidden /> Clear
          </Button>
        </div>
      </form>

      {q.isPending ? (
        <LoadingBlock rows={5} label="Loading events" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={filtered ? 'No events match these filters' : 'No events in this period'}>
          {filtered ? 'Try a wider period or fewer filters.' : CONSENT_NOTE}
        </EmptyState>
      ) : (
        <>
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>When</Th>
                  <Th>Event</Th>
                  <Th>Source</Th>
                  <Th>Path</Th>
                  <Th>Properties</Th>
                  <Th>User</Th>
                  <Th>Org</Th>
                  <Th>Session</Th>
                </tr>
              </THead>
              <tbody>
                {rows.map((r) => {
                  const chips = propertyChips(r.properties);
                  return (
                    <Tr key={r.id}>
                      <Td className="text-small whitespace-nowrap tabular-nums">
                        {dateTime(r.occurredAt)}
                      </Td>
                      <Td>
                        <span className="block font-mono text-[12.5px] font-semibold">
                          {r.name}
                        </span>
                        <span className="text-caption text-ink-muted">{titleCase(r.category)}</span>
                      </Td>
                      <Td>
                        <Badge tone={r.source === 'server' ? 'mint' : 'outline'}>{r.source}</Badge>
                      </Td>
                      <Td className="max-w-48">
                        {r.path ? (
                          <span className="block truncate font-mono text-caption" title={r.path}>
                            {r.path}
                          </span>
                        ) : (
                          <span className="text-ink-muted">—</span>
                        )}
                      </Td>
                      <Td className="min-w-56">
                        {chips.length === 0 ? (
                          <span className="text-ink-muted">—</span>
                        ) : (
                          <span className="flex flex-wrap gap-1">
                            {chips.map((c) => (
                              <span
                                key={c.key}
                                title={c.full}
                                className="rounded-pill bg-ground px-2 py-0.5 font-mono text-[11.5px] text-ink"
                              >
                                {c.text}
                              </span>
                            ))}
                          </span>
                        )}
                      </Td>
                      <Td>
                        <Id v={r.userId} />
                      </Td>
                      <Td>
                        <Id v={r.orgId} />
                      </Td>
                      <Td>
                        <Id v={r.sessionId} />
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-caption text-ink-muted">
              Showing {rows.length} event{rows.length === 1 ? '' : 's'}
            </span>
            {q.hasNextPage ? (
              <Button
                variant="secondary"
                loading={q.isFetchingNextPage}
                onClick={() => q.fetchNextPage()}
              >
                Load more
              </Button>
            ) : null}
          </div>
        </>
      )}
    </Card>
  );
}
