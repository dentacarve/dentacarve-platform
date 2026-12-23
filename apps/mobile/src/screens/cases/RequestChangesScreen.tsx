import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ImagePlus, X } from 'lucide-react-native';
import { REFERENCE_LIST_SEEDS } from '@dd/shared';
import { Button, IconButton, ProgressBar, Text, TextField } from '../../components/ui';
import { VoiceNoteRecorder, type VoiceNoteClip } from '../../components/VoiceNote';
import { api, isApiError } from '../../lib/api';
import { formatFileSize } from '../../lib/format';
import { type PickedFile, uploadCaseFile } from '../../lib/upload';
import { draftsKey } from './DraftHistoryCard';
import { useQueryClient } from '@tanstack/react-query';
import { useInvalidateCase } from '../../hooks/queries';
import { color, HIT, radius, spacing } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';
import { pickImages } from '../../lib/pickImages';
import { useI18n } from '../../i18n';
import { categoryLabel } from './draftHistoryLogic';

const CATEGORIES = REFERENCE_LIST_SEEDS.QC_FAIL_REASON ?? [];
/** Photos per change request (the API takes up to 10 attachments incl. the voice note). */
const MAX_PHOTOS = 6;
const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

export function RequestChangesScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'RequestChanges'>>();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const invalidate = useInvalidateCase();
  const [cats, setCats] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [photos, setPhotos] = useState<PickedFile[]>([]);
  const [voice, setVoice] = useState<VoiceNoteClip | null>(null);
  const [progress, setProgress] = useState<number | undefined>(undefined);
  const qc = useQueryClient();
  const { t } = useI18n();

  async function addPhotos() {
    const picked = await pickImages(MAX_PHOTOS - photos.length);
    if (!picked) return;
    const ok = picked.filter((a) => a.size <= MAX_PHOTO_BYTES);
    if (ok.length < picked.length)
      Alert.alert(t('cases.request.skippedTitle'), t('cases.request.skippedBody'));
    setPhotos((p) => [...p, ...ok].slice(0, MAX_PHOTOS));
  }

  /** Photos + voice note go up first (kind PHOTO / VOICE_NOTE), then the change request. */
  async function uploadAttachments(): Promise<string[]> {
    const files: { kind: 'PHOTO' | 'VOICE_NOTE'; file: PickedFile }[] = [
      ...photos.map((file) => ({ kind: 'PHOTO' as const, file })),
      ...(voice
        ? [
            {
              kind: 'VOICE_NOTE' as const,
              file: {
                uri: voice.uri,
                name: voice.name,
                size: voice.size,
                mimeType: voice.mimeType,
              },
            },
          ]
        : []),
    ];
    const ids: string[] = [];
    for (const [i, f] of files.entries()) {
      ids.push(
        await uploadCaseFile({
          caseId: params.caseId,
          kind: f.kind,
          file: f.file,
          onProgress: (p) => setProgress((i + p) / files.length),
        }),
      );
    }
    return ids;
  }

  async function send() {
    if (!comment.trim()) return;
    setSending(true);
    try {
      const attachmentFileIds = await uploadAttachments();
      await api().cases.requestChanges(params.caseId, {
        designVersionId: params.designVersionId,
        categories: cats,
        comment: comment.trim(),
        pins: [],
        attachmentFileIds,
      });
      invalidate(params.caseId);
      void qc.invalidateQueries({ queryKey: draftsKey(params.caseId) });
      nav.goBack();
      nav.goBack();
    } catch (e) {
      Alert.alert(t('cases.request.sendError'), isApiError(e) ? e.message : t('cases.pleaseRetry'));
    } finally {
      setSending(false);
      setProgress(undefined);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing[6] }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.head}>
          <Text variant="h2" accessibilityRole="header">
            {t('cases.request.title')}
          </Text>
          <IconButton
            icon={<X size={20} color={color.ink} />}
            label={t('common.actions.close')}
            onPress={() => nav.goBack()}
            onHeader={false}
          />
        </View>
        <Text variant="small" color={color.inkMuted}>
          {t('cases.request.intro')}
        </Text>
        <Text variant="label" color={color.inkMuted}>
          {t('cases.request.whatNeedsWork')}
        </Text>
        <View style={styles.cats}>
          {CATEGORIES.map((c) => {
            const on = cats.includes(c.code);
            return (
              <Pressable
                key={c.code}
                onPress={() => setCats(on ? cats.filter((x) => x !== c.code) : [...cats, c.code])}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={[styles.cat, on && styles.catOn]}
              >
                <Text variant="small" weight="600" color={on ? color.onDark : color.ink}>
                  {categoryLabel(c)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <TextField
          label={t('cases.request.comment')}
          multiline
          value={comment}
          onChangeText={setComment}
          placeholder={t('cases.request.placeholder')}
          maxLength={4000}
          multilineHeight={140}
        />
        <Text variant="label" color={color.inkMuted}>
          {t('cases.request.photos')}
        </Text>
        {photos.map((p, i) => (
          <View key={`${p.uri}-${i}`} style={styles.photo}>
            <Text variant="small" numberOfLines={1} style={{ flex: 1 }}>
              {p.name}
            </Text>
            <Text variant="caption" color={color.inkMuted}>
              {formatFileSize(p.size)}
            </Text>
            <IconButton
              icon={<X size={16} color={color.ink} />}
              label={t('cases.request.removeA11y', { name: p.name })}
              onPress={() => setPhotos((list) => list.filter((_, j) => j !== i))}
              onHeader={false}
            />
          </View>
        ))}
        {photos.length < MAX_PHOTOS ? (
          <Button
            label={t('cases.request.addPhotos')}
            variant="ghost"
            size="md"
            icon={<ImagePlus size={18} color={color.primary} />}
            onPress={() => void addPhotos()}
            disabled={sending}
          />
        ) : null}
        <Text variant="label" color={color.inkMuted}>
          {t('cases.request.voice')}
        </Text>
        <VoiceNoteRecorder value={voice} onChange={setVoice} disabled={sending} />
        {progress !== undefined ? (
          <ProgressBar value={progress} label={t('cases.request.uploading')} />
        ) : null}
        <Button
          label={t('cases.request.send')}
          onPress={send}
          loading={sending}
          disabled={!comment.trim()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  body: { padding: spacing[5], gap: spacing[4] },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  cat: {
    minHeight: HIT,
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    justifyContent: 'center',
  },
  catOn: { backgroundColor: color.primary, borderColor: color.primary },
  photo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingStart: spacing[3],
    borderRadius: radius.md,
    backgroundColor: color.surface,
  },
});
