import { useEffect, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { DEFAULT_WORKFLOW, type QueueItem, type SlaRisk } from '@dd/shared';
import { Chip, FilterPill } from '../../components/ui';
import { useNow } from '../../hooks/useNow';
import { mmkv } from '../../lib/storage';
import { credits } from '../format';
import {
  Actions,
  AdminListPage,
  errorMessage,
  Note,
  RowCard,
  SearchField,
  SelectField,
  Two,
} from '../kit';
import { adminApi } from '../session';
import { useAdminNav } from '../useAdminNav';
import { ChipRow } from './cases/ChipRow';
import { useDebounced, usePoll, usePullOnly } from './cases/hooks';
import { RISK_LABEL, slaChip, statusLabel, tierChip } from './cases/labels';

const STORE = 'admin.caseFilters';
const NONE = { status: '', caseTypeCode: '', tierCode: '', risk: '' as SlaRisk | '' };
type Filters = typeof NONE;

/** Filters stay as they were left, like on the website. */
function saved(): Filters {
  try {
    return { ...NONE, ...(JSON.parse(mmkv.getString(STORE) ?? '{}') as Partial<Filters>) };
  } catch {
    return NONE;
  }
}

const STATUSES = [
  { value: '', label: 'Any status' },
  ...DEFAULT_WORKFLOW.statuses.map((s) => ({ value: s.code, label: s.label })),
];
const RISKS: { value: SlaRisk | ''; label: string }[] = [
  { value: '', label: 'Any' },
  ...(Object.keys(RISK_LABEL) as SlaRisk[]).map((r) => ({ value: r, label: RISK_LABEL[r] })),
];

export function CasesScreen() {
  const nav = useAdminNav();
  const now = useNow(15_000).getTime();
  const [f, setF] = useState<Filters>(saved);
  const [text, setText] = useState('');
  const search = useDebounced(text.trim());
  useEffect(() => mmkv.set(STORE, JSON.stringify(f)), [f]);
  const set = (x: Partial<Filters>) => setF((old) => ({ ...old, ...x }));

  const types = useQuery({
    queryKey: ['admin', 'catalog', 'case-types'],
    queryFn: () => adminApi().catalog.caseTypes(),
    staleTime: 5 * 60_000,
  });
  const tiers = useQuery({
    queryKey: ['admin', 'catalog', 'tiers'],
    queryFn: () => adminApi().catalog.tiers(),
    staleTime: 5 * 60_000,
  });
  const listError = types.error ?? tiers.error;

  const refetchInterval = usePoll(30_000);
  const q = useInfiniteQuery({
    queryKey: ['admin', 'cases', f, search],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      adminApi().designer.queue({
        scope: 'all',
        status: f.status || undefined,
        caseTypeCode: f.caseTypeCode || undefined,
        tierCode: f.tierCode || undefined,
        risk: f.risk || undefined,
        q: search || undefined,
        limit: 50,
        cursor: pageParam,
      }),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
    refetchInterval,
  });

  return (
    <AdminListPage<QueueItem>
      title="Cases"
      below={
        <SearchField
          value={text}
          onChangeText={setText}
          placeholder="Case number, e.g. DC-24790"
          maxLength={100}
          accessibilityLabel="Search by case number"
        />
      }
      top={
        <>
          <Note>
            Cases in progress at every organisation. Search a case number or pick a status to find
            finished ones.
          </Note>
          <Two>
            <SelectField
              label="Status"
              value={f.status}
              options={STATUSES}
              placeholder="Any status"
              onChange={(status) => set({ status })}
            />
            <SelectField<SlaRisk | ''>
              label="SLA"
              value={f.risk}
              options={RISKS}
              placeholder="Any"
              onChange={(risk) => set({ risk })}
            />
          </Two>
          <Two>
            <SelectField
              label="Case type"
              value={f.caseTypeCode}
              placeholder="All types"
              options={[
                { value: '', label: 'All types' },
                ...(types.data ?? []).map((t) => ({ value: t.code, label: t.name })),
              ]}
              onChange={(caseTypeCode) => set({ caseTypeCode })}
            />
            <SelectField
              label="Tier"
              value={f.tierCode}
              placeholder="All tiers"
              options={[
                { value: '', label: 'All tiers' },
                ...(tiers.data ?? []).map((t) => ({ value: t.code, label: t.name })),
              ]}
              onChange={(tierCode) => set({ tierCode })}
            />
          </Two>
          {listError ? (
            <Note tone="danger">
              {`Could not load the case types and tiers. ${errorMessage(listError)}`}
            </Note>
          ) : null}
          {Object.values(f).some(Boolean) ? (
            <Actions>
              <FilterPill label="Clear filters" selected={false} onPress={() => setF(NONE)} />
            </Actions>
          ) : null}
        </>
      }
      query={usePullOnly(q)}
      keyOf={(c) => c.caseId}
      empty="No cases match"
      emptyBody="Clear a filter to see more."
      renderItem={(c) => {
        const tier = tierChip(c.tierCode, c.tierName);
        const sla = slaChip(c.slaDueAt, c.slaRisk, now);
        return (
          <RowCard
            title={c.reference}
            subtitle={`${c.caseTypeName} × ${c.units}`}
            meta={`${c.assignedDesignerName ?? 'Unassigned'} · ${credits(c.creditsCenti)} credits`}
            chip={sla}
            onPress={() => nav.navigate('CaseAdmin', { caseId: c.caseId })}
          >
            <ChipRow>
              <Chip label={statusLabel(c.status)} />
              <Chip label={tier.label} tone={tier.tone} />
            </ChipRow>
          </RowCard>
        );
      }}
    />
  );
}
