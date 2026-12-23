import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  APP_LOCALE_NAMES,
  type AppLocale,
  type NotificationTemplateDto,
  placeholdersOf,
  type PutNotificationTemplateRequest,
} from '@dd/shared';
import { Button, Text, TextField } from '../../../components/ui';
import { color, radius, spacing } from '../../../theme';
import { ago } from '../../format';
import { Actions, ConfirmSheet, KV, Note, Sheet, SwitchRow, useAction } from '../../kit';
import { adminApi } from '../../session';
import { Hinted } from '../formparts/fields';

export const TEMPLATES_KEY = ['admin', 'templates'];

/** ACCOUNT_DELETION_SCHEDULED → "Account deletion scheduled". */
export const plainName = (code: string) => {
  const w = code.replace(/[._]+/g, ' ').trim().toLowerCase();
  return w.charAt(0).toUpperCase() + w.slice(1);
};
export const channelName = (c: string) => (c === 'IN_APP' ? 'In-app' : plainName(c));

const braces = (names: string[]) => names.map((v) => `{${v}}`).join(' ');

export function TemplateSheet({
  t,
  canEdit,
  open,
  onClose,
}: {
  t: NotificationTemplateDto;
  canEdit: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const { run } = useAction();
  const [subject, setSubject] = useState(t.override?.subject ?? t.defaultSubject ?? '');
  const [body, setBody] = useState(t.override?.body ?? t.defaultBody);
  const [active, setActive] = useState(t.override?.active ?? true);
  const rtl = t.locale === 'ar' ? styles.rtl : undefined;
  const locale = (t.locale || 'en') as AppLocale;
  const isEmail = t.channel !== 'PUSH' && t.channel !== 'IN_APP';

  const preview = t.variables
    .reduce((s, v) => (v === 'productName' ? s : s.replaceAll(`{${v}}`, `‹${v}›`)), body)
    .replaceAll('{productName}', 'DentaCarve');
  const want = placeholdersOf(`${t.defaultSubject ?? ''} ${t.defaultBody}`);
  const have = placeholdersOf(`${subject} ${body}`);
  const missing = want.filter((v) => !have.includes(v));
  const unknown = have.filter(
    (v) => !want.includes(v) && !t.variables.includes(v) && v !== 'productName',
  );

  const title = plainName(t.eventCode);
  const description = `${t.description}\n${channelName(t.channel)} · ${APP_LOCALE_NAMES[locale].english} · code ${t.eventCode}`;
  const status = t.override
    ? `Customised v${t.override.version} · ${ago(t.override.updatedAt)}`
    : 'Using the default text.';
  const previewBox = (
    <View style={styles.preview}>
      <Text variant="caption" weight="600" color={color.inkMuted}>
        Preview
      </Text>
      <Text variant="small" style={rtl}>
        {preview}
      </Text>
    </View>
  );

  if (!canEdit)
    return (
      <Sheet open={open} onClose={onClose} title={title} description={description}>
        <KV label="Sent on this channel" value={active ? 'On' : 'Off'} />
        {subject ? <KV label={isEmail ? 'Subject' : 'Title'} value={subject} /> : null}
        {previewBox}
        <Note>{status}</Note>
      </Sheet>
    );

  return (
    <ConfirmSheet
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      confirmLabel="Save template"
      disabled={!body.trim()}
      onConfirm={(reason) => {
        const put: PutNotificationTemplateRequest = {
          channel: t.channel as PutNotificationTemplateRequest['channel'],
          locale,
          subject: subject || undefined,
          body,
          active,
        };
        return run(
          'save',
          () =>
            adminApi().http.request<NotificationTemplateDto>(
              'PUT',
              `/v1/admin/notification-templates/${encodeURIComponent(t.eventCode)}`,
              { body: { ...put, reason } },
            ),
          { success: 'Template saved', invalidate: [TEMPLATES_KEY], rethrow: true },
        );
      }}
    >
      <SwitchRow label="Send this notification" value={active} onChange={setActive} />
      {isEmail ? (
        <TextField
          label="Subject"
          value={subject}
          onChangeText={setSubject}
          maxLength={200}
          style={rtl}
        />
      ) : null}
      <Hinted hint={`Variables: ${braces(['productName', ...t.variables])}`}>
        <TextField
          label="Body"
          value={body}
          onChangeText={setBody}
          multiline
          multilineHeight={160}
          maxLength={4000}
          style={rtl}
        />
      </Hinted>
      {previewBox}
      {missing.length || unknown.length ? (
        <Note tone="warning">
          {[
            'Placeholders differ from the default text.',
            missing.length ? `Missing: ${braces(missing)}.` : '',
            unknown.length ? `Unknown (will show as typed): ${braces(unknown)}.` : '',
          ]
            .filter(Boolean)
            .join(' ')}
        </Note>
      ) : null}
      <Note>{status}</Note>
      <Actions>
        <Button
          label="Restore default text"
          size="md"
          variant="ghost"
          onPress={() => {
            setSubject(t.defaultSubject ?? '');
            setBody(t.defaultBody);
            setActive(true);
          }}
        />
      </Actions>
      <Note tone={active ? 'muted' : 'warning'}>
        {active
          ? 'Used for every new notification of this kind.'
          : 'This notification will no longer be sent on this channel.'}
      </Note>
    </ConfirmSheet>
  );
}

const styles = StyleSheet.create({
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
  preview: {
    gap: spacing[1],
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: spacing[3],
  },
});
