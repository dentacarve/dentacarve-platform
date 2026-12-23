import { useState } from 'react';
import { View } from 'react-native';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { AuditLogDto } from '@dd/shared';
import { FilterPill, Text, TextField } from '../../components/ui';
import { color, spacing } from '../../theme';
import { dateTime } from '../format';
import { Actions, AdminListPage, DateRange, KV, Note, RowCard, Sheet, Two } from '../kit';
import { adminApi } from '../session';
import { useDebounced } from './cases/hooks';

const NONE = { entityType: '', action: '', actorUserId: '' };

export function AuditScreen() {
  const [f, setF] = useState(NONE);
  const [range, setRange] = useState({ from: '', to: '' });
  const [open, setOpen] = useState<AuditLogDto | null>(null);
  const typed = useDebounced(f);
  const set = (k: keyof typeof NONE) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const filtered = [...Object.values(f), range.from, range.to].some(Boolean);

  const q = useInfiniteQuery({
    queryKey: ['admin', 'audit', typed, range],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      adminApi().admin.auditLogs({
        cursor: pageParam,
        limit: 50,
        entityType: typed.entityType.trim() || undefined,
        action: typed.action.trim() || undefined,
        actorUserId: typed.actorUserId.trim() || undefined,
        from: range.from ? new Date(`${range.from}T00:00:00`) : undefined,
        to: range.to ? new Date(`${range.to}T23:59:59.999`) : undefined,
      }),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });

  return (
    <>
      <AdminListPage<AuditLogDto>
        title="Audit log"
        subtitle="Every change, who made it and why"
        query={q}
        keyOf={(r) => r.id}
        empty="No audit entries match"
        top={
          <>
            <Note>Append-only. Before/after values are stored for config changes.</Note>
            <Two>
              <TextField
                label="Entity"
                value={f.entityType}
                onChangeText={set('entityType')}
                placeholder="Setting"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextField
                label="Action"
                value={f.action}
                onChangeText={set('action')}
                placeholder="setting.update"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </Two>
            <TextField
              label="Actor user id"
              value={f.actorUserId}
              onChangeText={set('actorUserId')}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <DateRange from={range.from} to={range.to} onChange={setRange} clearable />
            {filtered ? (
              <Actions>
                <FilterPill
                  label="Clear filters"
                  selected={false}
                  onPress={() => {
                    setF(NONE);
                    setRange({ from: '', to: '' });
                  }}
                />
              </Actions>
            ) : null}
          </>
        }
        renderItem={(r) => (
          <RowCard
            title={r.action}
            subtitle={r.reason}
            meta={`${r.entityType} · ${dateTime(r.createdAt)}`}
            chip={{ label: r.actorType.toLowerCase() }}
            onPress={() => setOpen(r)}
          />
        )}
      />
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.action ?? 'Entry'}>
        {open ? (
          <>
            <View style={{ gap: spacing[2] }}>
              <KV label="When" value={dateTime(open.createdAt)} />
              <KV label="Entity" value={open.entityType} />
              {open.entityId ? <KV label="Entity id" value={open.entityId} /> : null}
              <KV label="Actor" value={open.actorType.toLowerCase()} />
              {open.actorUserId ? <KV label="Actor user id" value={open.actorUserId} /> : null}
              <KV label="Reason" value={open.reason ?? '—'} />
              <KV label="Request" value={open.requestId ?? '—'} />
              <KV label="IP" value={open.ip ?? '—'} />
            </View>
            {open.before != null || open.after != null ? (
              <>
                <Values title="Before" value={open.before} />
                <Values title="After" value={open.after} />
              </>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </>
  );
}

function Values({ title, value }: { title: string; value: unknown }) {
  return (
    <View style={{ gap: spacing[1] }}>
      <Text variant="small" weight="600" color={color.inkMuted}>
        {title}
      </Text>
      <Text variant="small" selectable>
        {value == null ? '—' : JSON.stringify(value, null, 2)}
      </Text>
    </View>
  );
}
