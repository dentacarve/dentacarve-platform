/**
 * Doctor ↔ design team chat for one case. Polls every 4 s while open, marks
 * the thread read, warns before sending using the same @dd/shared filter the
 * API enforces (contact details are masked or the message is held back),
 * attaches images and voice notes.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import {
  AlertTriangle,
  Flag,
  ImagePlus,
  Mic,
  SendHorizontal,
  ShieldAlert,
  X,
} from 'lucide-react-native';
import {
  type ChatMessageDto,
  type ChatReportReason,
  type ChatThread,
  moderateChatMessage,
} from '@dd/shared';
import { DetailHeader } from '../../components/DetailHeader';
import { VoiceNotePlayer, VoiceNoteRecorder, type VoiceNoteClip } from '../../components/VoiceNote';
import { Button, EmptyState, Screen, Text } from '../../components/ui';
import { api, isApiError, reachableUrl } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { pickImages } from '../../lib/pickImages';
import { color, font, HIT, radius, spacing } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';
import { flipX, t as tr, useI18n } from '../../i18n';
import { ReportSheet } from './ReportSheet';

/** Same rule as @dd/shared chatWarningText, in the active language. */
function chatWarning(level: string): string | null {
  if (level === 'OK') return null;
  return level === 'BREACH' ? tr('chat.warnBreach') : tr('chat.warnHidden');
}

const POLL_MS = 4_000;
const MAX_BYTES = 10 * 1024 * 1024;

interface Picked {
  uri: string;
  name: string;
  size: number;
  mimeType: string;
}

async function uploadAttachment(
  caseId: string,
  kind: 'IMAGE' | 'VOICE',
  f: Picked,
): Promise<string> {
  const t = await api().chat.attachmentUpload(caseId, {
    kind,
    fileName: f.name.slice(-200) || (kind === 'VOICE' ? 'voice.m4a' : 'image.jpg'),
    contentType: f.mimeType,
    sizeBytes: Math.max(1, f.size),
  });
  const task = new File(f.uri).createUploadTask(reachableUrl(t.uploadUrl), {
    httpMethod: 'PUT',
    headers: t.headers,
  } as Parameters<File['createUploadTask']>[1]);
  const res = await task.uploadAsync();
  if (!res || res.status < 200 || res.status >= 300)
    throw new Error(`Upload failed (${res?.status ?? 'network'})`);
  return t.fileId;
}

function AttachmentView({
  fileId,
  kind,
  durationMs,
}: {
  fileId: string;
  kind: 'IMAGE' | 'VOICE';
  durationMs?: number | null;
}) {
  const q = useQuery({
    queryKey: ['chat-attachment', fileId],
    queryFn: () => api().chat.attachmentLink(fileId),
    staleTime: 4 * 60_000,
  });
  const { t } = useI18n();
  if (!q.data) return <View style={styles.attachLoading} />;
  const url = reachableUrl(q.data.url);
  if (kind === 'VOICE') return <VoiceNotePlayer uri={url} durationMs={durationMs ?? undefined} />;
  return (
    <Image
      source={{ uri: url }}
      style={styles.image}
      resizeMode="cover"
      accessibilityLabel={t('chat.attachedImage')}
    />
  );
}

function Bubble({ m, onReport }: { m: ChatMessageDto; onReport?: (id: string) => void }) {
  const { t } = useI18n();
  if (m.authorRole === 'SYSTEM')
    return (
      <Text variant="caption" color={color.inkMuted} align="center" style={styles.system}>
        {m.body}
      </Text>
    );
  return (
    <View style={[styles.bubbleRow, m.mine ? styles.right : styles.left]}>
      <View
        style={[styles.bubble, m.mine ? styles.mine : styles.theirs, m.blocked && styles.blocked]}
      >
        {!m.mine ? (
          <Text variant="caption" weight="600" color={color.primary}>
            {m.authorLabel}
          </Text>
        ) : null}
        {m.body ? <Text variant="body">{m.body}</Text> : null}
        {m.attachments.map((a) => (
          <AttachmentView
            key={a.fileId}
            fileId={a.fileId}
            kind={a.kind}
            durationMs={a.durationMs}
          />
        ))}
      </View>
      <View style={styles.meta}>
        <Text variant="caption" color={color.inkMuted}>
          {formatDateTime(m.createdAt)}
        </Text>
        {m.blocked ? (
          <View style={styles.inline}>
            <ShieldAlert size={12} color={color.danger} />
            <Text variant="caption" color={color.danger} weight="600">
              {t('chat.blocked')}
            </Text>
          </View>
        ) : m.moderation === 'WARN' ? (
          <Text variant="caption" color={color.warning} weight="600">
            {t('chat.someHidden')}
          </Text>
        ) : null}
        {m.mine || !onReport ? null : m.reported ? (
          <View style={styles.inline}>
            <Flag size={12} color={color.inkMuted} />
            <Text variant="caption" color={color.inkMuted} weight="600">
              {t('chat.reported')}
            </Text>
          </View>
        ) : (
          <Pressable
            onPress={() => onReport(m.id)}
            hitSlop={14}
            style={styles.inline}
            accessibilityRole="button"
            accessibilityLabel={t('chat.reportTitle')}
          >
            <Flag size={12} color={color.inkMuted} />
            <Text variant="caption" color={color.inkMuted}>
              {t('chat.report')}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function CaseChatScreen({ route }: NativeStackScreenProps<RootStackParamList, 'CaseChat'>) {
  const { caseId, reference } = route.params;
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const list = useRef<FlatList<ChatMessageDto>>(null);
  const [text, setText] = useState('');
  const [images, setImages] = useState<Picked[]>([]);
  const [voice, setVoice] = useState<VoiceNoteClip | null>(null);
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const { t: tx } = useI18n();
  const [reportId, setReportId] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ['chat', caseId],
    queryFn: () => api().chat.thread(caseId),
    refetchInterval: POLL_MS,
  });
  const check = useMemo(() => moderateChatMessage(text), [text]);
  const warning = chatWarning(check.level);
  const unread = q.data?.unread ?? 0;
  const count = q.data?.messages.length ?? 0;

  useEffect(() => {
    if (unread > 0)
      void api()
        .chat.markRead(caseId)
        .then(() => qc.invalidateQueries({ queryKey: ['chat-unread'] }))
        .catch(() => undefined);
  }, [unread, caseId, qc]);

  useEffect(() => {
    if (count) setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
  }, [count]);

  async function pickImage() {
    const picked = await pickImages(4 - images.length);
    if (!picked) return;
    const ok = picked.filter((a) => a.size <= MAX_BYTES);
    if (ok.length < picked.length) Alert.alert(tx('chat.tooLargeTitle'), tx('chat.tooLargeBody'));
    setImages((x) => [...x, ...ok].slice(0, 4));
  }

  async function send() {
    const body = text.trim();
    if (!body && images.length === 0 && !voice) return;
    setSending(true);
    try {
      const ids: string[] = [];
      for (const img of images) ids.push(await uploadAttachment(caseId, 'IMAGE', img));
      if (voice)
        ids.push(
          await uploadAttachment(caseId, 'VOICE', {
            uri: voice.uri,
            name: voice.name,
            size: voice.size,
            mimeType: voice.mimeType,
          }),
        );
      const r = await api().chat.send(caseId, {
        body,
        kind: voice ? 'VOICE' : 'TEXT',
        attachmentFileIds: ids,
        durationMs: voice?.durationMs,
      });
      if (r.warning)
        Alert.alert(
          r.message.blocked ? tx('chat.notDelivered') : tx('chat.someHidden'),
          r.message.blocked ? tx('chat.warnBreach') : tx('chat.warnHidden'),
        );
      setText('');
      setImages([]);
      setVoice(null);
      setRecording(false);
      qc.setQueryData<ChatThread>(['chat', caseId], (t) =>
        t ? { ...t, messages: [...t.messages, r.message] } : t,
      );
      void qc.invalidateQueries({ queryKey: ['chat', caseId] });
    } catch (e) {
      Alert.alert(tx('chat.sendError'), isApiError(e) ? e.message : tx('chat.pleaseRetry'));
    } finally {
      setSending(false);
    }
  }

  function openReport(id: string) {
    setReportError(null);
    setReportId(id);
  }

  async function sendReport(reason: ChatReportReason, note: string) {
    if (!reportId) return;
    setReportBusy(true);
    setReportError(null);
    try {
      await api().chat.report(caseId, reportId, { reason, note: note || undefined });
      qc.setQueryData<ChatThread>(['chat', caseId], (x) =>
        x
          ? {
              ...x,
              messages: x.messages.map((m) => (m.id === reportId ? { ...m, reported: true } : m)),
            }
          : x,
      );
      void qc.invalidateQueries({ queryKey: ['chat', caseId] });
      setReportId(null);
      // iOS drops an alert shown while the sheet is still closing.
      setTimeout(() => Alert.alert(tx('chat.reported'), tx('chat.reportDone')), 400);
    } catch (e) {
      setReportError(isApiError(e) ? e.message : tx('chat.pleaseRetry'));
    } finally {
      setReportBusy(false);
    }
  }

  function confirmSend() {
    if (check.level === 'BREACH')
      Alert.alert(tx('chat.contactTitle'), warning ?? '', [
        { text: tx('chat.edit'), style: 'cancel' },
        { text: tx('chat.sendAnyway'), style: 'destructive', onPress: () => void send() },
      ]);
    else void send();
  }

  const t = q.data;
  const canCompose = t?.canSend ?? false;
  const hasContent = text.trim().length > 0 || images.length > 0 || !!voice;

  return (
    <Screen>
      <DetailHeader
        title={tx('chat.title')}
        subtitle={tx('chat.subtitle', {
          ref: t?.reference ?? reference ?? tx('chat.caseFallback'),
        })}
        bottomPad={spacing[8]}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {q.isPending ? (
          <View style={styles.center}>
            <ActivityIndicator color={color.primary} />
          </View>
        ) : q.isError ? (
          <View style={styles.center}>
            <EmptyState
              title={tx('chat.unavailable')}
              body={isApiError(q.error) ? q.error.message : tx('chat.checkConnection')}
            />
            <Button label={tx('chat.retry')} variant="ghost" onPress={() => void q.refetch()} />
          </View>
        ) : (
          <FlatList
            ref={list}
            data={t!.messages}
            keyExtractor={(m) => m.id}
            renderItem={({ item }) => (
              <Bubble m={item} onReport={t!.viewer === 'admin' ? undefined : openReport} />
            )}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <Text
                variant="small"
                color={color.inkMuted}
                align="center"
                style={{ marginTop: spacing[10] }}
              >
                {t!.counterpartPresent ? tx('chat.emptyPresent') : tx('chat.emptyWaiting')}
              </Text>
            }
          />
        )}

        {canCompose ? (
          <View style={[styles.composer, { paddingBottom: insets.bottom + spacing[2] }]}>
            {warning ? (
              <View
                style={[styles.warn, check.level === 'BREACH' ? styles.warnRed : styles.warnAmber]}
              >
                <AlertTriangle
                  size={14}
                  color={check.level === 'BREACH' ? color.danger : color.warning}
                />
                <Text
                  variant="caption"
                  color={check.level === 'BREACH' ? color.danger : color.warning}
                  style={{ flex: 1 }}
                >
                  {warning}
                </Text>
              </View>
            ) : null}
            {images.length ? (
              <View style={styles.chips}>
                {images.map((img, i) => (
                  <Pressable
                    key={`${img.uri}-${i}`}
                    onPress={() => setImages((x) => x.filter((_, j) => j !== i))}
                    style={styles.chip}
                    accessibilityRole="button"
                    accessibilityLabel={tx('chat.removeA11y', { name: img.name })}
                  >
                    <Image source={{ uri: img.uri }} style={styles.thumb} />
                    <X size={14} color={color.ink} />
                  </Pressable>
                ))}
              </View>
            ) : null}
            {recording || voice ? (
              <VoiceNoteRecorder value={voice} onChange={setVoice} disabled={sending} />
            ) : null}
            <View style={styles.row}>
              <Pressable
                onPress={() => void pickImage()}
                style={styles.tool}
                accessibilityRole="button"
                accessibilityLabel={tx('chat.attachImage')}
                disabled={sending}
              >
                <ImagePlus size={20} color={color.primary} />
              </Pressable>
              <Pressable
                onPress={() => setRecording((r) => !r)}
                style={[styles.tool, (recording || voice) && styles.toolOn]}
                accessibilityRole="button"
                accessibilityLabel={tx('chat.voiceNote')}
                disabled={sending}
              >
                <Mic size={20} color={color.primary} />
              </Pressable>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={tx('chat.placeholder')}
                placeholderTextColor={color.inkMuted}
                style={styles.input}
                multiline
                maxLength={4000}
                accessibilityLabel={tx('chat.message')}
              />
              <Pressable
                onPress={confirmSend}
                disabled={!hasContent || sending}
                style={[
                  styles.send,
                  { backgroundColor: check.level === 'BREACH' ? color.danger : color.accent },
                  (!hasContent || sending) && { opacity: 0.5 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={tx('chat.send')}
              >
                {sending ? (
                  <ActivityIndicator color={color.onAccent} />
                ) : (
                  <SendHorizontal
                    style={flipX()}
                    size={20}
                    color={check.level === 'BREACH' ? color.onDark : color.onAccent}
                  />
                )}
              </Pressable>
            </View>
          </View>
        ) : t ? (
          <Text
            variant="caption"
            color={color.inkMuted}
            align="center"
            style={{ padding: spacing[4] }}
          >
            {tx('chat.closed')}
          </Text>
        ) : null}
      </KeyboardAvoidingView>
      <ReportSheet
        open={reportId !== null}
        busy={reportBusy}
        error={reportError}
        onClose={() => setReportId(null)}
        onSubmit={(reason, note) => void sendReport(reason, note)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[3],
    padding: spacing[6],
  },
  list: { padding: spacing[4], gap: spacing[3], flexGrow: 1 },
  system: { alignSelf: 'center', paddingHorizontal: spacing[3] },
  bubbleRow: { maxWidth: '85%', gap: 2 },
  left: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubble: {
    borderRadius: radius.md,
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    gap: spacing[1],
  },
  mine: { backgroundColor: color.accentSoft, borderBottomEndRadius: 4 },
  theirs: {
    backgroundColor: color.surfaceRaised,
    borderWidth: 1,
    borderColor: color.border,
    borderBottomStartRadius: 4,
  },
  blocked: { backgroundColor: color.dangerBg, borderWidth: 1, borderColor: color.danger },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: 4,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  image: { width: 200, height: 150, borderRadius: radius.sm, marginTop: spacing[1] },
  attachLoading: { width: 200, height: 48, borderRadius: radius.sm, backgroundColor: color.ground },
  composer: {
    borderTopWidth: 1,
    borderTopColor: color.border,
    backgroundColor: color.surface,
    paddingHorizontal: spacing[3],
    paddingTop: spacing[2],
    gap: spacing[2],
  },
  warn: {
    flexDirection: 'row',
    gap: spacing[2],
    borderRadius: radius.sm,
    padding: spacing[2],
    alignItems: 'flex-start',
  },
  warnRed: { backgroundColor: color.dangerBg },
  warnAmber: { backgroundColor: color.warningBg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  thumb: { width: 44, height: 44, borderRadius: radius.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing[2] },
  tool: {
    width: HIT,
    height: HIT,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surfaceRaised,
    borderWidth: 1,
    borderColor: color.border,
  },
  toolOn: { backgroundColor: color.accentSoft },
  input: {
    flex: 1,
    minHeight: HIT,
    maxHeight: 120,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    paddingHorizontal: spacing[3],
    paddingTop: 11,
    paddingBottom: 11,
    fontFamily: font.body400,
    fontSize: 15,
    color: color.ink,
  },
  send: {
    width: HIT,
    height: HIT,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
