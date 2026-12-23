/**
 * Voice notes (intake comment + case chat): VoiceNoteRecorder records up to
 * VOICE_NOTE_MAX_SECONDS (record / stop / play / delete) and hands the clip to
 * its parent, which uploads it as a CaseFile of kind VOICE_NOTE.
 * VoiceNotePlayer plays a local or signed remote URL (reused by the chat).
 *
 * expo-audio is resolved lazily (same OTA-safety rule as analyticsCore): a JS
 * bundle that reaches a binary built before the native module was added shows
 * "update the app" instead of crashing the order screen.
 */
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { File } from 'expo-file-system';
import { Mic, Pause, Play, Square, Trash2 } from 'lucide-react-native';
import { VOICE_NOTE_MAX_SECONDS } from '@dd/shared';
// Type-only: erased at build time, so the native module is still loaded lazily below.
import type * as ExpoAudioModule from 'expo-audio';
import { ProgressBar, Text } from './ui';
import { alpha, color, radius, spacing } from '../theme';
import { clipDuration } from '../screens/order/orderLogic';
import { useI18n } from '../i18n';

type ExpoAudio = typeof ExpoAudioModule;
let audioMod: ExpoAudio | null | undefined;
function audio(): ExpoAudio | null {
  if (audioMod !== undefined) return audioMod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    audioMod = require('expo-audio') as ExpoAudio;
  } catch {
    audioMod = null;
  }
  return audioMod;
}

export interface VoiceNoteClip {
  uri: string;
  name: string;
  size: number;
  mimeType: string;
  durationMs: number;
}

export interface VoiceNoteRecorderProps {
  value: VoiceNoteClip | null;
  onChange: (clip: VoiceNoteClip | null) => void;
  /** Upload progress 0..1 of the current clip (parent-owned), or undefined when not uploading. */
  progress?: number;
  error?: string | null;
  disabled?: boolean;
  maxSeconds?: number;
}

function Unavailable() {
  const { t } = useI18n();
  return (
    <View style={styles.box}>
      <Text variant="small" color={color.inkMuted}>
        {t('order.voice.unavailable')}
      </Text>
    </View>
  );
}

export function VoiceNoteRecorder(props: VoiceNoteRecorderProps) {
  const mod = audio();
  if (!mod) return <Unavailable />;
  return <Recorder {...props} mod={mod} />;
}

function Recorder({
  value,
  onChange,
  progress,
  error,
  disabled,
  maxSeconds = VOICE_NOTE_MAX_SECONDS,
  mod,
}: VoiceNoteRecorderProps & { mod: ExpoAudio }) {
  const { t } = useI18n();
  const recorder = mod.useAudioRecorder(mod.RecordingPresets.HIGH_QUALITY);
  const state = mod.useAudioRecorderState(recorder, 250);
  const [starting, setStarting] = useState(false);
  const stopping = useRef(false);

  async function start() {
    if (disabled || starting) return;
    setStarting(true);
    try {
      const perm = await mod.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(t('order.voice.micTitle'), t('order.voice.micBody'));
        return;
      }
      await mod.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: maxSeconds });
    } catch (e) {
      Alert.alert(
        t('order.voice.cantRecord'),
        e instanceof Error ? e.message : t('order.errors.tryAgain'),
      );
    } finally {
      setStarting(false);
    }
  }

  async function stop() {
    if (stopping.current) return;
    stopping.current = true;
    try {
      const durationMs = state.durationMillis;
      await recorder.stop();
      await mod.setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      const uri = recorder.uri;
      if (!uri) return;
      let size = 0;
      try {
        size = new File(uri).size ?? 0;
      } catch {
        size = 0;
      }
      const ext = /\.([a-z0-9]+)$/i.exec(uri)?.[1]?.toLowerCase() ?? 'm4a';
      onChange({
        uri,
        name: `voice-note.${ext}`,
        size,
        mimeType: ext === 'm4a' || ext === 'mp4' ? 'audio/mp4' : `audio/${ext}`,
        durationMs: Math.min(durationMs, maxSeconds * 1000),
      });
    } finally {
      stopping.current = false;
    }
  }

  // Hard stop at the limit (forDuration also stops natively; this keeps the UI in step).
  useEffect(() => {
    if (state.isRecording && state.durationMillis >= maxSeconds * 1000) void stop();
  }, [state.isRecording, state.durationMillis]);

  if (value) {
    return (
      <View style={styles.box}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <VoiceNotePlayer uri={value.uri} durationMs={value.durationMs} />
          </View>
          <Pressable
            onPress={() => onChange(null)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={t('order.voice.delete')}
            hitSlop={12}
            style={styles.iconBtn}
          >
            <Trash2 size={18} color={color.danger} />
          </Pressable>
        </View>
        {progress !== undefined && progress < 1 ? (
          <View style={{ gap: 4 }}>
            <ProgressBar value={progress} label={t('order.voice.uploading')} />
            <Text variant="caption" color={color.inkMuted} tabular>
              {t('order.voice.uploadingPct', { pct: Math.round(progress * 100) })}
            </Text>
          </View>
        ) : null}
        {error ? (
          <Text variant="caption" color={color.danger}>
            {error}
          </Text>
        ) : null}
      </View>
    );
  }

  const recording = state.isRecording;
  return (
    <View style={[styles.box, recording && styles.boxRecording]}>
      <View style={styles.row}>
        <Pressable
          onPress={recording ? stop : start}
          disabled={disabled || starting}
          accessibilityRole="button"
          accessibilityLabel={recording ? t('order.voice.stop') : t('order.voice.record')}
          style={[styles.recBtn, recording && { backgroundColor: color.danger }]}
        >
          {recording ? (
            <Square size={18} color={color.onDark} fill={color.onDark} />
          ) : (
            <Mic size={20} color={color.onAccent} />
          )}
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="body" weight="600">
            {recording ? t('order.voice.recording') : t('order.voice.optional')}
          </Text>
          <Text variant="caption" color={color.inkMuted} tabular>
            {recording
              ? `${clipDuration(state.durationMillis)} / ${clipDuration(maxSeconds * 1000)}`
              : t('order.voice.hint', { min: Math.round(maxSeconds / 60) })}
          </Text>
        </View>
      </View>
      {recording ? (
        <ProgressBar
          value={state.durationMillis / (maxSeconds * 1000)}
          label={t('order.voice.recordingTime')}
        />
      ) : null}
    </View>
  );
}

export interface VoiceNotePlayerProps {
  /** Local file URI or a (signed) remote URL. */
  uri: string;
  /** Known length (shown before the player has loaded the file). */
  durationMs?: number;
  /** Light text for dark bubbles (chat). */
  onDark?: boolean;
}

export function VoiceNotePlayer(props: VoiceNotePlayerProps) {
  const mod = audio();
  if (!mod) return <Unavailable />;
  return <Player {...props} mod={mod} />;
}

function Player({ uri, durationMs, onDark, mod }: VoiceNotePlayerProps & { mod: ExpoAudio }) {
  const { t } = useI18n();
  const player = mod.useAudioPlayer(uri, { updateInterval: 250 });
  const status = mod.useAudioPlayerStatus(player);
  const total = status.duration > 0 ? status.duration * 1000 : (durationMs ?? 0);
  const at = status.currentTime * 1000;

  useEffect(() => {
    if (status.didJustFinish) void player.seekTo(0);
  }, [status.didJustFinish]);

  function toggle() {
    if (status.playing) player.pause();
    else {
      void mod.setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
      player.play();
    }
  }

  const fg = onDark ? color.onDark : color.ink;
  return (
    <View style={styles.row}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? t('order.voice.pause') : t('order.voice.play')}
        style={[styles.playBtn, onDark && { backgroundColor: alpha(color.onDark, 0.15) }]}
      >
        {status.playing ? <Pause size={18} color={fg} /> : <Play size={18} color={fg} />}
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <ProgressBar value={total > 0 ? at / total : 0} label={t('order.voice.position')} />
        <Text variant="caption" color={onDark ? color.onDarkMuted : color.inkMuted} tabular>
          {status.playing || at > 0 ? `${clipDuration(at)} / ` : ''}
          {clipDuration(total)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing[3],
    padding: spacing[4],
    borderRadius: radius.cardLg,
    backgroundColor: color.surfaceRaised,
    borderWidth: 1,
    borderColor: color.border,
  },
  boxRecording: { borderColor: color.danger },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  recBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: color.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: color.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
