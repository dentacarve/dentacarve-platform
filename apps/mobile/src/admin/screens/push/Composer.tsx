import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NetworkError } from '@dd/api-client';
import { type PushAudienceKind, PushBroadcastRequestSchema } from '@dd/shared';
import { Button, TextField } from '../../../components/ui';
import { dateTime } from '../../format';
import {
  Actions,
  AdminPage,
  ConfirmSheet,
  DateField,
  errorMessage,
  MultiSelect,
  Note,
  Pills,
  Section,
  SelectField,
  toast,
  Two,
  useAction,
} from '../../kit';
import { PUSH, pushAdmin, type PushFrame } from './api';
import { DESTINATIONS, type Draft, scheduleOf, toRequest } from './draft';
import { LockScreenPreview } from './LockScreenPreview';
import { TargetPicker } from './TargetPicker';
import { useDebounced } from './useDebounced';

const KINDS: { value: PushAudienceKind; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'customers', label: 'Customers' },
  { value: 'designers', label: 'Designers' },
  { value: 'staff', label: 'Staff' },
  { value: 'org', label: 'One organisation' },
  { value: 'user', label: 'One user' },
];
const FIELD: Record<string, string> = {
  title: 'Title',
  body: 'Message',
  imageUrl: 'Image',
  link: 'Link',
  minAppVersion: 'App version from',
  maxAppVersion: 'App version up to',
  locales: 'Languages',
};

function problems(req: ReturnType<typeof toRequest>): string[] {
  const parsed = PushBroadcastRequestSchema.safeParse(req);
  if (parsed.success) return [];
  return parsed.error.issues.map((i) => {
    const key = String(i.path[0] === 'audience' ? i.path[1] : i.path[0]);
    const label = FIELD[key];
    if (!label) return i.message;
    if (key === 'title' || key === 'body') return `${label} is needed.`;
    if (key === 'imageUrl') return 'Image must be a full https address.';
    if (key === 'locales') return 'Languages must be codes like en or hi, with commas between.';
    return `${label}: ${i.message}`;
  });
}

export function Composer({
  title,
  below,
  notice,
  draft: d,
  onChange: set,
  onSent,
}: PushFrame & {
  draft: Draft;
  onChange: (p: Partial<Draft>) => void;
  onSent: () => void;
}) {
  const qc = useQueryClient();
  const { run, busy } = useAction();
  const [confirm, setConfirm] = useState(false);
  const [refine, setRefine] = useState(false);

  const req = useMemo(() => toRequest(d), [d]);
  const needsTarget = (d.kind === 'org' || d.kind === 'user') && !d.target;
  const noPlatform = !d.ios && !d.android;
  const audienceOk = !needsTarget && !noPlatform;
  const issues = needsTarget ? [] : problems(req);
  const schedule = d.when === 'later' ? scheduleOf(d) : null;
  const scheduleProblem = schedule && 'problem' in schedule ? schedule.problem : null;

  const current = JSON.stringify(req.audience);
  const settled = useDebounced(current, 400);
  const reach = useQuery({
    queryKey: [...PUSH, 'preview', settled],
    queryFn: () => pushAdmin.preview(JSON.parse(settled) as typeof req.audience),
    enabled: audienceOk && settled === current,
    retry: false,
  });
  const counting = settled !== current || reach.isFetching;
  const devices = reach.data?.devices ?? 0;
  const canSend = audienceOk && !issues.length && !scheduleProblem && !counting && devices > 0;

  const test = () =>
    void run(
      'test',
      () =>
        pushAdmin.test({
          title: d.title.trim() || undefined,
          body: d.body.trim() || undefined,
          imageUrl: req.imageUrl,
          link: req.link,
        }),
      { success: 'Test sent to your devices', invalidate: [PUSH] },
    );

  const send = async () => {
    // Time has passed since the form was checked. A past time must not turn into "send now".
    const later = d.when === 'later' ? scheduleOf(d) : null;
    if (later && 'problem' in later) throw new Error(later.problem);
    try {
      const { campaign } = await pushAdmin.broadcast({
        ...req,
        ...(later ? { scheduledFor: later.at.toISOString() } : {}),
      });
      if (campaign?.status === 'FAILED')
        toast(`Broadcast failed. ${campaign.error ?? ''}`.trim(), 'error');
      else if (campaign?.status === 'SCHEDULED') toast('Broadcast scheduled');
      else
        toast(
          campaign
            ? `Broadcast sent. ${campaign.succeeded} accepted, ${campaign.failed} failed`
            : 'Broadcast sent',
        );
    } catch (e) {
      // The API has no idempotency key for broadcasts, so a blind retry could send it twice.
      if (e instanceof NetworkError)
        throw new Error(
          'No answer from the server. It may have gone out: check Campaigns before you send again.',
        );
      throw e;
    } finally {
      void qc.invalidateQueries({ queryKey: PUSH });
    }
    onSent();
  };

  return (
    <AdminPage title={title} below={below}>
      {notice}
      <Section
        title="New broadcast"
        description="Goes to every matching device. Users who switched push off in their settings are skipped."
      >
        <TextField
          label={`Title (${d.title.length}/100)`}
          value={d.title}
          onChangeText={(v) => set({ title: v })}
          maxLength={100}
          placeholder="New: 2-hour express crowns"
        />
        <TextField
          label={`Message (${d.body.length}/500)`}
          value={d.body}
          onChangeText={(body) => set({ body })}
          maxLength={500}
          multiline
        />
        <TextField
          label="Image (optional)"
          value={d.imageUrl}
          onChangeText={(imageUrl) => set({ imageUrl })}
          placeholder="https address, 2:1 works best"
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={500}
        />
        <SelectField
          label="When tapped, open"
          value={d.destination}
          onChange={(destination) => set({ destination })}
          options={DESTINATIONS}
        />
        {d.destination === 'custom' ? (
          <>
            <TextField
              label="Custom link"
              value={d.customLink}
              onChangeText={(customLink) => set({ customLink })}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={300}
            />
            <Note>/app/cases/ID, dentacarve://... or an https page</Note>
          </>
        ) : null}
      </Section>

      <Section title="Audience">
        <SelectField<PushAudienceKind>
          label="Send to"
          value={d.kind}
          options={KINDS}
          onChange={(kind) => set({ kind, target: null })}
        />
        {d.kind === 'org' || d.kind === 'user' ? (
          <TargetPicker
            key={d.kind}
            kind={d.kind}
            value={d.target}
            onChange={(target) => set({ target })}
          />
        ) : null}
        <Button
          label={refine ? 'Hide refinements' : 'Refine by platform, version, language, activity'}
          size="md"
          variant="ghost"
          onPress={() => setRefine(!refine)}
        />
        {refine ? (
          <>
            <MultiSelect<'ios' | 'android'>
              label="Platform"
              values={[
                ...(d.ios ? (['ios'] as const) : []),
                ...(d.android ? (['android'] as const) : []),
              ]}
              onChange={(v) => set({ ios: v.includes('ios'), android: v.includes('android') })}
              options={[
                { value: 'ios', label: 'iOS' },
                { value: 'android', label: 'Android' },
              ]}
            />
            <Two>
              <TextField
                label="App version from"
                value={d.minAppVersion}
                onChangeText={(minAppVersion) => set({ minAppVersion })}
                placeholder="1.4"
                keyboardType="numbers-and-punctuation"
              />
              <TextField
                label="App version up to"
                value={d.maxAppVersion}
                onChangeText={(maxAppVersion) => set({ maxAppVersion })}
                placeholder="1.6.2"
                keyboardType="numbers-and-punctuation"
              />
            </Two>
            <TextField
              label="Languages"
              value={d.locales}
              onChangeText={(locales) => set({ locales })}
              placeholder="en, hi"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <SelectField
              label="Active in the app"
              value={d.activeWithinDays}
              onChange={(activeWithinDays) => set({ activeWithinDays })}
              options={[
                { value: '', label: 'Any time' },
                { value: '7', label: 'Last 7 days' },
                { value: '30', label: 'Last 30 days' },
                { value: '90', label: 'Last 90 days' },
              ]}
            />
          </>
        ) : null}
        {needsTarget ? (
          <Note>Choose who to send to.</Note>
        ) : noPlatform ? (
          <Note tone="danger">Pick at least one platform.</Note>
        ) : counting ? (
          <Note>Counting devices...</Note>
        ) : reach.isError ? (
          <Note tone="danger">{errorMessage(reach.error)}</Note>
        ) : reach.data ? (
          <Note tone={devices ? 'muted' : 'warning'}>
            {`Reaches ${devices} device(s) of ${reach.data.users} user(s) · iOS ${reach.data.ios} · Android ${reach.data.android}${
              reach.data.optedOut ? ` · ${reach.data.optedOut} opted out` : ''
            }`}
          </Note>
        ) : null}
      </Section>

      <Section title="When">
        <Pills<Draft['when']>
          value={d.when}
          onChange={(when) => set({ when })}
          options={[
            { value: 'now', label: 'Send now' },
            { value: 'later', label: 'Schedule' },
          ]}
        />
        {d.when === 'later' ? (
          <>
            <Two>
              <DateField
                label="Date"
                value={d.day}
                onChange={(day) => set({ day })}
                placeholder="Choose"
              />
              <TextField
                label="Time (yours)"
                value={d.time}
                onChangeText={(time) => set({ time })}
                placeholder="HH:MM"
                maxLength={5}
                keyboardType="numbers-and-punctuation"
              />
            </Two>
            {scheduleProblem ? (
              <Note tone={d.day && d.time ? 'danger' : 'muted'}>{scheduleProblem}</Note>
            ) : null}
          </>
        ) : null}
      </Section>

      <LockScreenPreview title={d.title} body={d.body} imageUrl={d.imageUrl} />

      {d.title || d.body
        ? issues.map((i) => (
            <Note key={i} tone="danger">
              {i}
            </Note>
          ))
        : null}
      <Button
        label={d.when === 'later' ? 'Schedule' : `Send to ${devices} devices`}
        disabled={!canSend}
        onPress={() => setConfirm(true)}
      />
      <Actions>
        <Button
          label="Send test to me"
          size="md"
          variant="ghost"
          loading={busy === 'test'}
          onPress={test}
        />
      </Actions>

      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        requireReason={false}
        title={d.when === 'later' ? 'Schedule this broadcast?' : 'Send this broadcast now?'}
        description={
          schedule && 'at' in schedule
            ? `It goes out ${dateTime(schedule.at.toISOString())} to whoever matches then (about ${devices} devices today). You can cancel it until then.`
            : schedule
              ? schedule.problem
              : `${devices} devices will get it right away. A push cannot be recalled.`
        }
        confirmLabel={d.when === 'later' ? 'Schedule' : 'Send'}
        onConfirm={send}
      />
    </AdminPage>
  );
}
