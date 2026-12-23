import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { File } from 'expo-file-system';
import type { DraftAttachment, DraftEntry } from '@dd/shared';
import {
  Box,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Lock,
  Mic,
  Paperclip,
} from 'lucide-react-native';
import { Card, Chip, Text } from '../../components/ui';
import { VoiceNotePlayer } from '../../components/VoiceNote';
import { api, isApiError, reachableUrl } from '../../lib/api';
import { downloadAndShare } from '../../lib/download';
import { formatDateTime, formatFileSize } from '../../lib/format';
import { color, palette, radius, spacing } from '../../theme';
import {
  attachmentKind,
  attachmentSummary,
  categoryLabel,
  DRAFT_TONE,
  draftHeadline,
  draftLabel,
  draftStatusLabel,
  orderedForPhone,
} from './draftHistoryLogic';
import { fetchDesignHtml, shareDesignHtml } from './designHtml';
import { HtmlPreviewModal } from './HtmlPreviewModal';
import { useI18n } from '../../i18n';

export const draftsKey = (caseId: string) => ['drafts', caseId] as const;

/**
 * Review loop on the case screen: Draft 3, Draft 2, Draft 1… each with the
 * designer's notes and files, the doctor's change request (categories,
 * comment, photos, voice notes), status and times. The HTML 3D file can be
 * opened or saved while the draft awaits approval; STLs stay locked until paid.
 */
export function DraftHistoryCard({
  caseId,
  reference,
  refreshKey,
}: {
  caseId: string;
  reference: string;
  /** Changes when the case changes (status / versions) to refetch. */
  refreshKey?: string;
}) {
  const q = useQuery({
    queryKey: [...draftsKey(caseId), refreshKey],
    queryFn: () => api().cases.drafts(caseId),
    staleTime: 30_000,
  });
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<{ file: File; title: string } | null>(null);
  const entries = orderedForPhone(q.data);

  async function html(e: DraftEntry, mode: 'open' | 'share') {
    setBusy(`${e.versionId}:${mode}`);
    try {
      const file = await fetchDesignHtml(caseId, e.versionId, reference, e.number);
      const title = `${reference} · ${draftLabel(e)}`;
      if (mode === 'open') setOpen({ file, title });
      else await shareDesignHtml(file, title);
    } catch (err) {
      Alert.alert(
        t('cases.drafts.getError'),
        isApiError(err) ? err.message : t('cases.pleaseRetry'),
      );
    } finally {
      setBusy(null);
    }
  }

  if (q.isLoading)
    return (
      <Card>
        <ActivityIndicator color={color.primary} />
      </Card>
    );
  if (!entries.length) return null;

  return (
    <Card style={{ gap: spacing[4] }}>
      <Text variant="h3" accessibilityRole="header">
        {t('cases.drafts.title')}
      </Text>
      {entries.map((e, i) => (
        <View key={e.versionId} style={[styles.entry, i < entries.length - 1 && styles.rule]}>
          <View style={styles.head}>
            <Text variant="body" weight="700" style={{ flex: 1 }}>
              {draftLabel(e)}
            </Text>
            <Chip label={draftStatusLabel(e)} tone={DRAFT_TONE[e.status]} />
          </View>
          <Text variant="small" color={color.inkMuted}>
            {draftHeadline(e)}
            {e.readyAt || e.submittedAt
              ? ` · ${formatDateTime((e.readyAt ?? e.submittedAt)!)}`
              : ''}
          </Text>

          {e.designerNotes ? (
            <View style={styles.note}>
              <Text variant="caption" weight="700" color={color.success}>
                {t('cases.drafts.designer')}
              </Text>
              <Text variant="small">{e.designerNotes}</Text>
            </View>
          ) : null}

          {e.canDownloadHtml ? (
            <View style={styles.actions}>
              <Action
                icon={<Eye size={16} color={palette.ink} />}
                label={t('cases.drafts.view3d')}
                busy={busy === `${e.versionId}:open`}
                onPress={() => void html(e, 'open')}
              />
              <Action
                icon={<Download size={16} color={palette.ink} />}
                label={t('cases.drafts.saveHtml')}
                busy={busy === `${e.versionId}:share`}
                onPress={() => void html(e, 'share')}
              />
            </View>
          ) : null}

          {e.files.length ? (
            <View style={{ gap: 6 }}>
              {e.files.map((f) => (
                <View key={f.id} style={styles.fileRow}>
                  <Box size={16} color={color.inkMuted} />
                  <Text variant="small" numberOfLines={1} style={{ flex: 1 }}>
                    {f.displayName}
                  </Text>
                  {f.locked ? (
                    <View style={styles.lock}>
                      <Lock size={12} color={color.inkMuted} />
                      <Text variant="caption" color={color.inkMuted}>
                        {t('cases.drafts.afterPayment')}
                      </Text>
                    </View>
                  ) : (
                    <Text variant="caption" color={color.inkMuted}>
                      {formatFileSize(f.sizeBytes)}
                    </Text>
                  )}
                </View>
              ))}
            </View>
          ) : null}

          {e.changeRequest ? (
            <View style={[styles.note, styles.request]}>
              <Text variant="caption" weight="700" color={color.warning}>
                {t('cases.drafts.yourRequest', {
                  time: formatDateTime(e.changeRequest.requestedAt),
                })}
              </Text>
              {e.changeRequest.categories.length ? (
                <View style={styles.cats}>
                  {e.changeRequest.categories.map((c) => (
                    <Chip key={c.code} label={categoryLabel(c)} tone="warning" />
                  ))}
                </View>
              ) : null}
              <Text variant="small">{e.changeRequest.comment}</Text>
              {e.changeRequest.pins ? (
                <Text variant="caption" color={color.inkMuted}>
                  {t(
                    e.changeRequest.pins === 1 ? 'cases.drafts.pinsOne' : 'cases.drafts.pinsMany',
                    { count: e.changeRequest.pins },
                  )}
                </Text>
              ) : null}
              {e.changeRequest.attachments.length ? (
                <>
                  <Text variant="caption" color={color.inkMuted}>
                    {attachmentSummary(e.changeRequest.attachments)}
                  </Text>
                  {e.changeRequest.attachments.map((a) => (
                    <AttachmentRow key={a.fileId} a={a} />
                  ))}
                </>
              ) : null}
              {e.changeRequest.resolvedAt ? (
                <Text variant="caption" color={color.success}>
                  {t('cases.drafts.nextDraftSent', {
                    time: formatDateTime(e.changeRequest.resolvedAt),
                  })}
                </Text>
              ) : null}
            </View>
          ) : null}

          {e.approval ? (
            <View style={styles.fileRow}>
              <CheckCircle2 size={16} color={color.success} />
              <Text variant="small" color={color.success}>
                {t('cases.drafts.approvedAt', { time: formatDateTime(e.approval.approvedAt) })}
              </Text>
            </View>
          ) : null}
        </View>
      ))}
      <HtmlPreviewModal
        file={open?.file ?? null}
        title={open?.title ?? ''}
        onClose={() => setOpen(null)}
      />
    </Card>
  );
}

function Action({
  icon,
  label,
  busy,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  busy: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.8 }]}
    >
      {busy ? <ActivityIndicator size="small" color={palette.ink} /> : icon}
      <Text variant="small" weight="600" color={palette.ink}>
        {label}
      </Text>
    </Pressable>
  );
}

function AttachmentRow({ a }: { a: DraftAttachment }) {
  const { t } = useI18n();
  const kind = attachmentKind(a);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (kind === 'voice' && voiceUrl) return <VoiceNotePlayer uri={voiceUrl} />;
  const Icon =
    kind === 'image'
      ? ImageIcon
      : kind === 'voice'
        ? Mic
        : a.kind === 'ATTACHMENT'
          ? Paperclip
          : FileText;
  async function open() {
    setBusy(true);
    try {
      if (kind === 'voice')
        setVoiceUrl(reachableUrl((await api().files.downloadLink(a.fileId)).url));
      else await downloadAndShare(a.fileId, a.displayName);
    } catch (err) {
      Alert.alert(
        t('cases.drafts.openError'),
        isApiError(err) ? err.message : t('cases.pleaseRetry'),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Pressable
      onPress={() => void open()}
      style={styles.fileRow}
      accessibilityRole="button"
      accessibilityLabel={t(kind === 'voice' ? 'cases.drafts.playA11y' : 'cases.drafts.openA11y', {
        name: a.displayName,
      })}
    >
      <Icon size={16} color={color.inkMuted} />
      <Text variant="small" numberOfLines={1} style={{ flex: 1 }}>
        {kind === 'voice' ? t('cases.drafts.voiceNote') : a.displayName}
      </Text>
      {busy ? <ActivityIndicator size="small" color={color.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  entry: { gap: spacing[2], paddingBottom: spacing[3] },
  rule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  note: { gap: 4, padding: spacing[3], borderRadius: radius.md, backgroundColor: color.surface },
  request: { backgroundColor: color.warningBg },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actions: { flexDirection: 'row', gap: spacing[2], flexWrap: 'wrap' },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    backgroundColor: palette.lime400,
  },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 32 },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
