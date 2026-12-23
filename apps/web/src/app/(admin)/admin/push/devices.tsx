'use client';
/** Device registry (the earlier app getPushDevices / deletePushDeviceById / pruneStalePushDevices). */
import type { PushDeviceRow } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { Segmented } from '@/components/ui/tabs';
import { ago, date } from '@/lib/format';
import { pushAdmin } from './push-api';

export function Devices() {
  const qc = useQueryClient();
  const [platform, setPlatform] = useState<'' | 'ios' | 'android'>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['push', 'devices', platform, search, page],
    queryFn: () => pushAdmin.devices({ platform, q: search.trim(), page }),
  });
  const [del, setDel] = useState<PushDeviceRow | null>(null);
  const [prune, setPrune] = useState(false);
  const [days, setDays] = useState(90);
  const data = q.data?.data;

  return (
    <Card>
      <CardHeader
        title="Device registry"
        description="One row per signed-in phone. Tokens are shown shortened; dead tokens are removed automatically when Firebase rejects them."
        actions={
          <>
            <StubBadge show={q.data?.source === 'stub'} />
            <Button size="sm" variant="secondary" onClick={() => setPrune(true)}>
              <Trash2 className="size-3.5" aria-hidden /> Prune stale
            </Button>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          label="Platform"
          value={platform}
          onChange={(v) => {
            setPlatform(v);
            setPage(1);
          }}
          options={[
            { value: '', label: 'All' },
            { value: 'ios', label: 'iOS' },
            { value: 'android', label: 'Android' },
          ]}
        />
        <div className="relative w-full max-w-xs">
          <Search className="absolute top-3 left-3.5 size-4 text-ink-muted" aria-hidden />
          <Input
            aria-label="Search devices by user"
            className="pl-9"
            placeholder="Name, e-mail or phone"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        {data ? <span className="text-caption text-ink-muted">{data.total} device(s)</span> : null}
      </div>
      {q.isPending ? (
        <LoadingBlock />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !data?.items.length ? (
        <EmptyState title="No devices">
          Devices appear here once someone signs in to the app and allows notifications.
        </EmptyState>
      ) : (
        <>
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>User</Th>
                  <Th>Platform</Th>
                  <Th>App version</Th>
                  <Th>Token</Th>
                  <Th>Last seen</Th>
                  <Th>Registered</Th>
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </THead>
              <tbody>
                {data.items.map((d) => (
                  <Tr key={d.id}>
                    <Td>
                      <p className="font-semibold">{d.user.name ?? '—'}</p>
                      <p className="text-caption text-ink-muted">{d.user.contact ?? d.user.id}</p>
                    </Td>
                    <Td>
                      <Badge tone="outline">{d.platform === 'ios' ? 'iOS' : d.platform}</Badge>
                      {d.disabled ? <Badge tone="warning">disabled</Badge> : null}
                    </Td>
                    <Td className="tabular-nums">{d.appVersion ?? '—'}</Td>
                    <Td className="font-mono text-caption">{d.tokenPreview}</Td>
                    <Td>{ago(d.lastSeenAt)}</Td>
                    <Td>{date(d.createdAt)}</Td>
                    <Td>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove device of ${d.user.name ?? d.user.id}`}
                        onClick={() => setDel(d)}
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
          {data.totalPages > 1 ? (
            <div className="mt-3 flex items-center justify-end gap-2 text-caption">
              <Button
                size="iconSm"
                variant="secondary"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              Page {data.page} of {data.totalPages}
              <Button
                size="iconSm"
                variant="secondary"
                aria-label="Next page"
                disabled={page >= data.totalPages}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={!!del}
        onOpenChange={(v) => !v && setDel(null)}
        danger
        requireReason={false}
        title="Remove this device?"
        description="It stops getting pushes until the app registers again (next sign-in or launch)."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!del) return;
          await pushAdmin.deleteDevice(del.id);
          toast.success('Device removed');
          await qc.invalidateQueries({ queryKey: ['push'] });
        }}
      />
      <ConfirmDialog
        open={prune}
        onOpenChange={setPrune}
        danger
        requireReason={false}
        title="Prune stale devices"
        description="Deletes registrations that have not checked in for the chosen time (usually uninstalled or signed out elsewhere)."
        confirmLabel="Prune"
        onConfirm={async () => {
          const r = await pushAdmin.prune(days);
          toast.success(`${r.deleted} device(s) removed`);
          await qc.invalidateQueries({ queryKey: ['push'] });
        }}
      >
        <Field label="Not seen for" htmlFor="prune-days">
          <Select id="prune-days" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={30}>30 days</option>
            <option value={60}>60 days</option>
            <option value={90}>90 days</option>
            <option value={180}>180 days</option>
          </Select>
        </Field>
      </ConfirmDialog>
    </Card>
  );
}
