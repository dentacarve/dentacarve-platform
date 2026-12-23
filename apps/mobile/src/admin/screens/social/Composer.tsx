import { useRef, useState } from 'react';
import { Image, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NetworkError } from '@dd/api-client';
import { SOCIAL_INFO, SOCIAL_TITLE_MAX } from '@dd/shared';
import { Button, TextField } from '../../../components/ui';
import { radius } from '../../../theme';
import { bytes, dateTime } from '../../format';
import {
  Actions,
  AdminPage,
  ConfirmSheet,
  DateField,
  KV,
  Loaded,
  MultiSelect,
  Note,
  Pills,
  Section,
  toast,
  Two,
  useAction,
} from '../../kit';
import { scheduleOf } from '../push/draft';
import { ACCOUNTS, POSTS, socialAdmin, type SocialFrame, uploadMedia } from './api';
import {
  checks,
  chosen,
  SCHEDULE_MAX_DAYS,
  type SocialDraft,
  type SocialMedia,
  toRequest,
  xPriceNote,
} from './draft';
import { pickMedia } from './pickMedia';

export function Composer({
  title,
  below,
  draft: d,
  onChange: set,
  onSent,
}: SocialFrame & {
  draft: SocialDraft;
  onChange: (p: Partial<SocialDraft>) => void;
  onSent: () => void;
}) {
  const qc = useQueryClient();
  const { run, busy } = useAction();
  const [confirm, setConfirm] = useState(false);
  // A second try after a failed post must not upload the same file again.
  const uploaded = useRef<{ uri: string; key: string } | null>(null);
  const accounts = useQuery({ queryKey: ACCOUNTS, queryFn: socialAdmin.accounts });

  const connected = (accounts.data ?? [])
    .filter((a) => a.status === 'CONNECTED')
    .map((a) => a.platform);
  const missing = (accounts.data ?? [])
    .filter((a) => a.status !== 'CONNECTED')
    .map((a) => SOCIAL_INFO[a.platform].name);
  const platforms = chosen(d, connected);
  const names = platforms.map((p) => SOCIAL_INFO[p].name).join(', ');
  const rows = checks(d, platforms);
  const price = xPriceNote(platforms, d.text);
  const later = d.when === 'later';
  const schedule = later ? scheduleOf(d, Date.now(), SCHEDULE_MAX_DAYS) : null;
  const scheduleProblem = schedule && 'problem' in schedule ? schedule.problem : null;
  const canSend = platforms.length > 0 && rows.every((r) => !r.issue) && !scheduleProblem;

  const pick = (kind: SocialMedia['type']) =>
    void run(`pick-${kind}`, async () => {
      const media = await pickMedia(kind);
      if (media) set({ media });
    });

  const send = async () => {
    // Time has passed since the form was checked. A past time must not turn into "publish now".
    const at = later ? scheduleOf(d, Date.now(), SCHEDULE_MAX_DAYS) : null;
    if (at && 'problem' in at) throw new Error(at.problem);
    let mediaKey: string | null = null;
    if (d.media) {
      if (uploaded.current?.uri !== d.media.uri)
        uploaded.current = { uri: d.media.uri, key: await uploadMedia(d.media) };
      mediaKey = uploaded.current.key;
    }
    try {
      const p = await socialAdmin.create(toRequest(d, platforms, mediaKey, at?.at ?? null));
      if (p.status === 'SCHEDULED') toast('Post scheduled');
      else if (p.status === 'PUBLISHED') toast('Post published');
      else if (p.status === 'PUBLISHING') toast('Publishing. This can take a few minutes.');
      else toast('Some platforms did not take the post. See Posts.', 'error');
    } catch (e) {
      // A blind second try could publish the same post twice.
      if (e instanceof NetworkError)
        throw new Error(
          'No answer from the server. The post may have gone out: check Posts before you send again.',
        );
      throw e;
    } finally {
      void qc.invalidateQueries({ queryKey: POSTS });
    }
    onSent();
  };

  return (
    <AdminPage title={title} below={below} onRefresh={() => accounts.refetch()}>
      <Section title="Post to">
        <Loaded query={accounts}>
          {() => (
            <>
              {connected.length ? (
                <MultiSelect
                  values={platforms}
                  options={connected.map((p) => ({ value: p, label: SOCIAL_INFO[p].name }))}
                  onChange={(v) => set({ platforms: v })}
                />
              ) : (
                <Note tone="warning">No account is connected yet. Open Accounts first.</Note>
              )}
              {connected.length && missing.length ? (
                <Note>{`Not connected: ${missing.join(', ')}`}</Note>
              ) : null}
            </>
          )}
        </Loaded>
      </Section>

      <Section title="Your post">
        {platforms.includes('YOUTUBE') ? (
          <TextField
            label={`YouTube title (${d.title.length}/${SOCIAL_TITLE_MAX})`}
            value={d.title}
            onChangeText={(v) => set({ title: v })}
            maxLength={SOCIAL_TITLE_MAX}
          />
        ) : null}
        <TextField
          label="Text"
          value={d.text}
          onChangeText={(text) => set({ text })}
          maxLength={5000}
          multiline
          multilineHeight={140}
        />
        {d.media ? (
          <>
            {d.media.type === 'IMAGE' ? (
              <Image
                source={{ uri: d.media.uri }}
                style={styles.preview}
                resizeMode="contain"
                accessibilityLabel="Chosen picture"
              />
            ) : null}
            <KV
              label={d.media.type === 'IMAGE' ? 'Picture' : 'Video'}
              value={bytes(d.media.size)}
            />
            <Actions>
              <Button
                label="Remove"
                size="md"
                variant="ghost"
                onPress={() => set({ media: null })}
              />
            </Actions>
          </>
        ) : (
          <>
            <Actions>
              <Button
                label="Add picture"
                size="md"
                variant="ghost"
                loading={busy === 'pick-IMAGE'}
                onPress={() => pick('IMAGE')}
              />
              <Button
                label="Add video"
                size="md"
                variant="ghost"
                loading={busy === 'pick-VIDEO'}
                onPress={() => pick('VIDEO')}
              />
            </Actions>
            <Note>One picture (up to 5 MB) or one video (up to 100 MB).</Note>
          </>
        )}
      </Section>

      <Section title="When">
        <Pills<SocialDraft['when']>
          value={d.when}
          onChange={(when) => set({ when })}
          options={[
            { value: 'now', label: 'Publish now' },
            { value: 'later', label: 'Schedule' },
          ]}
        />
        {later ? (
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

      {rows.length ? (
        <Section title="Check">
          {rows.map((r) => (
            <KV key={r.platform} label={SOCIAL_INFO[r.platform].name} value={r.count} />
          ))}
          {rows.map((r) =>
            r.issue ? (
              <Note key={r.platform} tone="danger">
                {r.issue}
              </Note>
            ) : null,
          )}
          {price ? <Note tone="warning">{price}</Note> : null}
        </Section>
      ) : null}

      <Button
        label={later ? 'Schedule' : 'Publish'}
        disabled={!canSend}
        onPress={() => setConfirm(true)}
      />

      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        requireReason={false}
        title={later ? 'Schedule this post?' : 'Publish this post now?'}
        description={
          schedule && 'at' in schedule
            ? `It goes out ${dateTime(schedule.at.toISOString())} on: ${names}. You can cancel it until then.`
            : schedule
              ? schedule.problem
              : `Everyone can see it right away on: ${names}. To take it down, delete it on each platform.`
        }
        confirmLabel={later ? 'Schedule' : 'Publish'}
        onConfirm={send}
      >
        {price ? <Note tone="warning">{price}</Note> : null}
      </ConfirmSheet>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  preview: { width: '100%', height: 200, borderRadius: radius.md },
});
