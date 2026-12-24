import { memo } from 'react';
import { StyleSheet } from 'react-native';
import { type AdminChatMessage, CHAT_REASON_LABELS, CHAT_REPORT_LABELS } from '@dd/shared';
import { Button, Card, Chip, Text } from '../../../components/ui';
import { color, spacing, tones } from '../../../theme';
import { dateTime, titleCase } from '../../format';
import { ChipRow } from '../cases/ChipRow';
import { Attachment } from './Attachment';

const VERDICT_TONE = { ok: 'success', warn: 'warning', breach: 'danger' } as const;

/** One message as typed, with what the filter and the AI said about it. */
export const Message = memo(function Message({
  m,
  busy,
  onReview,
}: {
  m: AdminChatMessage;
  busy: boolean;
  onReview: (id: string) => void;
}) {
  const flag = m.moderation === 'BREACH' ? 'danger' : m.moderation === 'WARN' ? 'warning' : null;
  const reports = m.reports ?? [];
  const openReport = reports.some((r) => !r.reviewedAt);
  const tone = openReport ? 'danger' : flag;
  const typed = m.originalBody ?? m.body;
  const muted = tone ? color.ink : color.inkMuted;
  return (
    <Card
      style={
        tone
          ? { ...styles.card, backgroundColor: tones[tone].bg, borderColor: tones[tone].fg }
          : styles.card
      }
    >
      <Text variant="small" weight="700">
        {m.authorLabel}
      </Text>
      <Text variant="caption" color={muted}>
        {dateTime(m.createdAt)}
      </Text>
      {flag || m.hiddenAt || m.kind !== 'TEXT' ? (
        <ChipRow>
          {flag ? <Chip label={m.moderation} tone={flag} bordered /> : null}
          {m.hiddenAt ? <Chip label="Hidden from recipient" /> : null}
          {m.kind !== 'TEXT' ? <Chip label={titleCase(m.kind)} /> : null}
        </ChipRow>
      ) : null}
      {typed ? (
        <Text variant="body" selectable>
          {typed}
        </Text>
      ) : null}
      {m.originalBody && m.originalBody !== m.body ? (
        <Text variant="caption" color={muted}>
          {`Recipient saw: ${m.hiddenAt ? '(nothing, hidden)' : m.body}`}
        </Text>
      ) : null}
      {m.attachments.map((a) => (
        <Attachment key={a.fileId} a={a} />
      ))}
      {reports.map((r) => (
        <Text key={r.id} variant="caption" color={muted} selectable>
          <Text variant="caption" weight="700" color={color.danger}>
            {`Reported: ${CHAT_REPORT_LABELS[r.reason]}`}
          </Text>
          {`\n${r.reporterName ?? 'Unknown'} · ${dateTime(r.createdAt)}`}
          {r.note ? `\n“${r.note}”` : ''}
          {r.reviewedAt
            ? `\nReviewed ${dateTime(r.reviewedAt)}${r.reviewedByName ? ` by ${r.reviewedByName}` : ''}`
            : ''}
        </Text>
      ))}
      {m.moderationReasons.length || m.aiVerdict ? (
        <ChipRow>
          {m.moderationReasons.map((r) => (
            <Chip key={r} label={CHAT_REASON_LABELS[r]} />
          ))}
          {m.aiVerdict ? (
            <Chip label={`AI: ${m.aiVerdict.verdict}`} tone={VERDICT_TONE[m.aiVerdict.verdict]} />
          ) : null}
        </ChipRow>
      ) : null}
      {m.aiVerdict?.reasons.length ? (
        <Text variant="caption" color={muted}>
          {`AI reasons: ${m.aiVerdict.reasons.join(', ')}`}
        </Text>
      ) : null}
      {flag && m.reviewedAt ? (
        <Text variant="caption" color={muted}>
          {`Reviewed ${dateTime(m.reviewedAt)}${m.reviewedByName ? ` by ${m.reviewedByName}` : ''}`}
        </Text>
      ) : null}
      {(flag && !m.reviewedAt) || openReport ? (
        <Button
          label="Mark reviewed"
          size="md"
          variant="ghost"
          loading={busy}
          onPress={() => onReview(m.id)}
        />
      ) : null}
    </Card>
  );
});

const styles = StyleSheet.create({
  card: { gap: spacing[2], borderWidth: 1, borderColor: color.border },
});
