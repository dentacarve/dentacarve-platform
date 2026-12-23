'use client';
/**
 * Phase 4 (payments-messaging): WhatsApp admin — outbound event → approved
 * Meta template mapping (on/off per event) and the inbound intake options,
 * including the "which clinic?" hold time and how long a pick is remembered.
 * Both save through the audited settings endpoint (whatsapp.events, whatsapp.intake).
 */
import { type SettingValue } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { SettingMeta, SettingSaveBar, useGlobalSetting } from '@/components/admin/global-setting';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin } from '@/lib/api/adapter';
import { titleCase } from '@/lib/format';

type Events = SettingValue<'whatsapp.events'>;
type Intake = SettingValue<'whatsapp.intake'>;

export function WhatsAppSettings() {
  const events = useGlobalSetting('whatsapp.events');
  const intake = useGlobalSetting('whatsapp.intake');
  const channels = useGlobalSetting('notifications.channels');
  return (
    <>
      <PageHeader
        eyebrow="Admin console · Configuration"
        title="WhatsApp"
        description="Template messages we send on case events, and how scans sent to our WhatsApp number become draft orders. Needs a Meta WhatsApp Business account (see docs/PAYMENTS-MESSAGING.md)."
      />
      {events.q.isPending ? (
        <LoadingBlock />
      ) : events.q.isError ? (
        <ErrorState error={events.q.error} onRetry={() => events.q.refetch()} />
      ) : (
        <>
          {!(channels.value as { whatsapp?: boolean }).whatsapp ? (
            <p
              className="mb-6 rounded-card bg-warning-bg p-3 text-small text-warning"
              role="status"
            >
              The WhatsApp notification channel is off (
              <span className="font-mono">notifications.channels.whatsapp</span>), so no template
              messages are sent yet. Switch it on in the{' '}
              <Link href="/admin/config" className="underline">
                Config centre
              </Link>{' '}
              once the Meta templates are approved.
            </p>
          ) : null}
          <EventsCard key={`e-${JSON.stringify(events.value)}`} info={events} />
          <IntakeCard key={`i-${JSON.stringify(intake.value)}`} info={intake} />
        </>
      )}
    </>
  );
}

function EventsCard({ info }: { info: ReturnType<typeof useGlobalSetting<'whatsapp.events'>> }) {
  const [v, setV] = useState<Events>(info.value);
  const [add, setAdd] = useState('');
  // Event codes come from the notification templates (WHATSAPP channel rows mute an event there too).
  const templates = useQuery({ queryKey: ['templates'], queryFn: admin.templates });
  const known = [...new Set((templates.data ?? []).map((t) => t.eventCode))]
    .filter((c) => !(c in v))
    .sort();
  const set = (code: string, patch: Partial<Events[string]>) =>
    setV((x) => ({ ...x, [code]: { ...x[code]!, ...patch } }));
  const rows = Object.entries(v);
  return (
    <Card className="mb-6">
      <CardHeader
        title="Template messages"
        description="Event → approved Meta template name and language. Template body variables must be in the same order as the event's variables. Users must also opt in and have a verified mobile number."
        actions={
          <div className="flex items-center gap-2">
            <Select
              aria-label="Event to add"
              value={add}
              onChange={(e) => setAdd(e.target.value)}
              className="w-56"
            >
              <option value="">Add an event…</option>
              {known.map((c) => (
                <option key={c} value={c}>
                  {titleCase(c)}
                </option>
              ))}
            </Select>
            <Button
              size="sm"
              variant="secondary"
              disabled={!add}
              onClick={() => {
                setV((x) => ({
                  ...x,
                  [add]: { enabled: false, templateName: add.toLowerCase(), language: 'en' },
                }));
                setAdd('');
              }}
            >
              <Plus className="size-4" aria-hidden /> Add
            </Button>
          </div>
        }
      />
      <SettingMeta info={info} />
      {rows.length === 0 ? (
        <EmptyState title="No WhatsApp events" />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <Tr>
                <Th>Event</Th>
                <Th>Meta template name</Th>
                <Th>Language</Th>
                <Th>On</Th>
                <Th />
              </Tr>
            </THead>
            <tbody>
              {rows.map(([code, e]) => (
                <Tr key={code} data-testid={`event-${code}`}>
                  <Td>
                    <p className="font-semibold">{titleCase(code)}</p>
                    <p className="font-mono text-caption text-ink-muted">{code}</p>
                  </Td>
                  <Td>
                    <Input
                      aria-label={`${code} template name`}
                      className="font-mono"
                      value={e.templateName}
                      onChange={(ev) =>
                        set(code, {
                          templateName: ev.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
                        })
                      }
                    />
                  </Td>
                  <Td>
                    <Input
                      aria-label={`${code} language`}
                      className="w-24 font-mono"
                      value={e.language}
                      onChange={(ev) => set(code, { language: ev.target.value })}
                    />
                  </Td>
                  <Td>
                    <Switch
                      label={`Send ${code} on WhatsApp`}
                      checked={e.enabled}
                      onCheckedChange={(x) => set(code, { enabled: x })}
                    />
                  </Td>
                  <Td className="text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${code}`}
                      onClick={() =>
                        setV((x) => {
                          const next = { ...x };
                          delete next[code];
                          return next;
                        })
                      }
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
      <SettingSaveBar
        settingKey="whatsapp.events"
        value={v}
        base={info.value}
        onDiscard={() => setV(info.value)}
        label="Save templates"
      />
    </Card>
  );
}

function NumberField({
  id,
  label,
  hint,
  value,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(Math.trunc(Number(e.target.value)))}
      />
    </Field>
  );
}

function IntakeCard({ info }: { info: ReturnType<typeof useGlobalSetting<'whatsapp.intake'>> }) {
  const [v, setV] = useState<Intake>(info.value);
  const caseTypes = useQuery({ queryKey: ['admin-case-types'], queryFn: admin.caseTypes });
  const tiers = useQuery({ queryKey: ['admin-tiers'], queryFn: admin.tiers });
  const p = (patch: Partial<Intake>) => setV((x) => ({ ...x, ...patch }));
  const optional = (s: string) => (s.trim() ? s.trim() : undefined);
  return (
    <Card>
      <CardHeader
        title="Scan intake"
        description="A dentist with a verified mobile number sends a scan and a note (e.g. “crown 36 rush”) → a draft order with the file attached and a link to finish it."
      />
      <SettingMeta info={info} />
      <label className="mb-5 flex items-center justify-between gap-4 text-small">
        <span>
          <span className="font-semibold">Accept scans on WhatsApp</span>
          <span className="block text-caption text-ink-muted">
            Off: inbound messages are ignored (no replies).
          </span>
        </span>
        <Switch
          label="WhatsApp intake enabled"
          checked={v.enabled}
          onCheckedChange={(x) => p({ enabled: x })}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Case type when the note names none" htmlFor="wi-ct">
          <Select
            id="wi-ct"
            value={v.defaultCaseTypeCode}
            onChange={(e) => p({ defaultCaseTypeCode: e.target.value })}
          >
            {!(caseTypes.data?.data ?? []).some((c) => c.code === v.defaultCaseTypeCode) ? (
              <option value={v.defaultCaseTypeCode}>{v.defaultCaseTypeCode}</option>
            ) : null}
            {(caseTypes.data?.data ?? []).map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Turnaround when the note names none" htmlFor="wi-tier">
          <Select
            id="wi-tier"
            value={v.defaultTierCode}
            onChange={(e) => p({ defaultTierCode: e.target.value })}
          >
            {!(tiers.data?.data ?? []).some((t) => t.code === v.defaultTierCode) ? (
              <option value={v.defaultTierCode}>{v.defaultTierCode}</option>
            ) : null}
            {(tiers.data?.data ?? []).map((t) => (
              <option key={t.code} value={t.code}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
        <NumberField
          id="wi-merge"
          label="Join the same draft within (min)"
          hint="Files and notes sent within this window go into one draft."
          value={v.mergeWindowMinutes}
          min={1}
          max={1440}
          onChange={(n) => p({ mergeWindowMinutes: n })}
        />
        <NumberField
          id="wi-rate"
          label="Messages per sender per hour"
          hint="Beyond this we stop processing and reply once."
          value={v.maxMessagesPerHour}
          min={1}
          max={1000}
          onChange={(n) => p({ maxMessagesPerHour: n })}
        />
        <NumberField
          id="wi-unknown"
          label="Sign-up reply to unknown numbers every (h)"
          value={v.unknownReplyEveryHours}
          min={1}
          max={720}
          onChange={(n) => p({ unknownReplyEveryHours: n })}
        />
      </div>
      <h3 className="mt-6 mb-1 font-semibold">
        Dentists in several clinics <Badge tone="outline">which clinic?</Badge>
      </h3>
      <p className="mb-3 text-caption text-ink-muted">
        With no clinic pinned we reply with a numbered list and hold their files until they answer
        “2” (or they start with “clinic 2 crown 36”). One bad answer is asked again; a second, or an
        answer after the hold time, drops the files with an explanation.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <NumberField
          id="wi-hold"
          label="Hold files for (min)"
          value={v.clinicChoiceMinutes}
          min={1}
          max={1440}
          onChange={(n) => p({ clinicChoiceMinutes: n })}
        />
        <NumberField
          id="wi-remember"
          label="Remember their pick for (h)"
          hint="0 = ask every time."
          value={v.rememberClinicHours}
          min={0}
          max={720}
          onChange={(n) => p({ rememberClinicHours: n })}
        />
      </div>
      <h3 className="mt-6 mb-3 font-semibold">Links in replies</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Web address for case links"
          htmlFor="wi-web"
          hint="Blank: the API's PUBLIC_WEB_URL."
        >
          <Input
            id="wi-web"
            placeholder="https://app.dentacarve.com"
            value={v.webBaseUrl ?? ''}
            onChange={(e) => p({ webBaseUrl: optional(e.target.value) })}
          />
        </Field>
        <Field
          label="Sign-up link for unknown numbers"
          htmlFor="wi-signup"
          hint="Blank: <web address>/login."
        >
          <Input
            id="wi-signup"
            placeholder="https://app.dentacarve.com/login"
            value={v.signupUrl ?? ''}
            onChange={(e) => p({ signupUrl: optional(e.target.value) })}
          />
        </Field>
      </div>
      <SettingSaveBar
        settingKey="whatsapp.intake"
        value={v}
        base={info.value}
        onDiscard={() => setV(info.value)}
        label="Save intake"
      />
    </Card>
  );
}
