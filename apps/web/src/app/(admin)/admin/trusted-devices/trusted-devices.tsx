'use client';
/** Phones that may open the hidden admin sign-in in the app. */
import type { TrustedDeviceDto } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { api } from '@/lib/api/client';
import { ago, date } from '@/lib/format';

const KEY = ['trusted-devices'];
const PLATFORM = { ios: 'iPhone', android: 'Android' } as const;

export function TrustedDevices() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => api.admin.trustedDevices() });
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ deviceId: '', label: '', platform: '' });
  const [edit, setEdit] = useState<TrustedDeviceDto | null>(null);
  const [name, setName] = useState('');
  const [del, setDel] = useState<TrustedDeviceDto | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });

  return (
    <>
      <PageHeader eyebrow="Admin console · People" title="Admin phones" />
      <Card>
        <CardHeader
          title="Phones that can open admin in the app"
          description="In the app, tap the version 12 times to see the device ID and add it here. After that, 5 taps on the version open the admin sign-in on that phone."
          actions={
            <Button
              size="sm"
              onClick={() => {
                setForm({ deviceId: '', label: '', platform: '' });
                setAdding(true);
              }}
            >
              <Plus className="size-4" aria-hidden /> Add phone
            </Button>
          }
        />
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data.length ? (
          <EmptyState title="No phones yet">
            No phone can open the admin sign-in until you add its device ID here.
          </EmptyState>
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>Phone</Th>
                  <Th>Device ID</Th>
                  <Th>Added</Th>
                  <Th>Last checked</Th>
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </THead>
              <tbody>
                {q.data.map((d) => (
                  <Tr key={d.id}>
                    <Td>
                      <p className="font-semibold">{d.label}</p>
                      {d.platform ? <Badge tone="outline">{PLATFORM[d.platform]}</Badge> : null}
                    </Td>
                    <Td className="font-mono text-caption break-all">{d.deviceId}</Td>
                    <Td>
                      {date(d.createdAt)}
                      {d.addedByName ? (
                        <p className="text-caption text-ink-muted">by {d.addedByName}</p>
                      ) : null}
                    </Td>
                    <Td>{d.lastSeenAt ? ago(d.lastSeenAt) : 'Not yet'}</Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Rename ${d.label}`}
                          onClick={() => {
                            setName(d.label);
                            setEdit(d);
                          }}
                        >
                          <Pencil className="size-3.5" aria-hidden />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Remove ${d.label}`}
                          onClick={() => setDel(d)}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </Button>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Card>

      <ConfirmDialog
        open={adding}
        onOpenChange={setAdding}
        requireReason={false}
        title="Add a phone"
        description="The person still signs in with their own code and sees only what their role allows."
        confirmLabel="Add phone"
        onConfirm={async () => {
          await api.admin.addTrustedDevice({
            deviceId: form.deviceId.trim(),
            label: form.label.trim(),
            platform: (form.platform || null) as 'ios' | 'android' | null,
          });
          toast.success('Phone added');
          await refresh();
        }}
      >
        <div className="grid gap-4">
          <Field label="Device ID" htmlFor="td-id" hint="Tap the version in the app 12 times.">
            <Input
              id="td-id"
              className="font-mono"
              autoComplete="off"
              value={form.deviceId}
              onChange={(e) => setForm((f) => ({ ...f, deviceId: e.target.value }))}
            />
          </Field>
          <Field label="Name" htmlFor="td-name">
            <Input
              id="td-name"
              placeholder="Office iPhone"
              maxLength={120}
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
            />
          </Field>
          <Field label="Type of phone" htmlFor="td-platform">
            <Select
              id="td-platform"
              value={form.platform}
              onChange={(e) => setForm((f) => ({ ...f, platform: e.target.value }))}
            >
              <option value="">Not set</option>
              <option value="ios">iPhone</option>
              <option value="android">Android</option>
            </Select>
          </Field>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        requireReason={false}
        title="Rename phone"
        confirmLabel="Save"
        onConfirm={async () => {
          if (!edit) return;
          await api.admin.renameTrustedDevice(edit.id, { label: name.trim() });
          toast.success('Name saved');
          await refresh();
        }}
      >
        <Field label="Name" htmlFor="td-rename">
          <Input
            id="td-rename"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
      </ConfirmDialog>

      <ConfirmDialog
        open={!!del}
        onOpenChange={(v) => !v && setDel(null)}
        danger
        requireReason={false}
        title={`Remove ${del?.label ?? 'phone'}?`}
        description="The hidden admin sign-in stops opening on this phone, and the app signs out of admin the next time it is opened there. To stop a person at once, suspend them in Users."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!del) return;
          await api.admin.removeTrustedDevice(del.id);
          toast.success('Phone removed');
          await refresh();
        }}
      />
    </>
  );
}
