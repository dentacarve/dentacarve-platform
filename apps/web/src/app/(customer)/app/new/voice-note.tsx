'use client';
/**
 * Web voice note for the upload step: record with MediaRecorder (up to
 * files.intake voiceMaxSeconds) or attach an audio file, play it back, delete it.
 * The clip uploads as a CaseFile of kind VOICE_NOTE (same resumable uploader
 * as the scans, so the percentage is real XHR progress).
 */
import {
  checkVoiceNote,
  DEFAULT_INTAKE_LIMITS,
  type IntakeLimits,
  VOICE_NOTE_EXTENSIONS,
} from '@dd/shared';
import { Mic, Paperclip, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api/client';
import { ResumableUpload } from '@/lib/customer/resumable-upload';
import { fmt, useT } from '@/lib/i18n/client';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function recorderMime(): { mime: string; ext: string } {
  const can = (t: string) =>
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(t);
  if (can('audio/webm;codecs=opus')) return { mime: 'audio/webm', ext: 'webm' };
  if (can('audio/mp4')) return { mime: 'audio/mp4', ext: 'm4a' };
  if (can('audio/ogg;codecs=opus')) return { mime: 'audio/ogg', ext: 'ogg' };
  return { mime: 'audio/webm', ext: 'webm' };
}

export function VoiceNoteField({
  ensureCase,
  onUploaded,
  onBusy,
  limits = DEFAULT_INTAKE_LIMITS,
}: {
  /** Creates the intake draft on first use; resolves its id. */
  ensureCase: () => Promise<string>;
  onUploaded: (fileId: string | null) => void;
  onBusy?: (busy: boolean) => void;
  /** Admin setting files.intake (voice note size / length). */
  limits?: Pick<IntakeLimits, 'voiceMaxMb' | 'voiceMaxSeconds'>;
}) {
  const tAll = useT('account');
  const t = tAll.voice;
  const maxSeconds = limits.voiceMaxSeconds;
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<{ url: string; file: File } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const attach = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  async function upload(file: File) {
    const bad = checkVoiceNote(file.name, file.size, limits);
    if (bad) {
      setError(bad);
      return;
    }
    setError(null);
    setClip({ url: URL.createObjectURL(file), file });
    try {
      const caseId = await ensureCase();
      setProgress(0);
      onBusy?.(true);
      const job = new ResumableUpload({ caseId, file, kind: 'VOICE_NOTE' }, (u) => {
        setProgress(u.state === 'done' ? 100 : u.progress);
        if (u.state === 'error') setError(u.error ?? tAll.common.uploadFailed);
      });
      await job.start();
      if (job.state === 'done' && job.caseFileId) {
        setFileId(job.caseFileId);
        onUploaded(job.caseFileId);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : tAll.common.uploadFailed);
    } finally {
      onBusy?.(false);
    }
  }

  async function start() {
    setError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError(t.cannotRecord);
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(t.micBlocked);
      return;
    }
    const { mime, ext } = recorderMime();
    const r = new MediaRecorder(stream, {
      mimeType: MediaRecorder.isTypeSupported?.(mime) ? mime : undefined,
    });
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: r.mimeType || mime });
      void upload(new File([blob], `voice-note.${ext}`, { type: blob.type }));
    };
    rec.current = r;
    r.start(1000);
    setRecording(true);
    setSeconds(0);
    const began = Date.now();
    timer.current = setInterval(() => {
      const s = (Date.now() - began) / 1000;
      setSeconds(s);
      if (s >= maxSeconds) stop();
    }, 250);
  }

  function stop() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setRecording(false);
    if (rec.current?.state === 'recording') rec.current.stop();
  }

  async function remove() {
    if (fileId) await api.files.remove(fileId).catch(() => undefined);
    if (clip) URL.revokeObjectURL(clip.url);
    setClip(null);
    setFileId(null);
    setProgress(null);
    setError(null);
    onUploaded(null);
  }

  return (
    <div className="flex flex-col gap-2.5" data-testid="voice-note">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-semibold text-ink">
          {t.title}{' '}
          <span className="text-small font-normal text-ink-muted"> · {tAll.common.optional}</span>
        </p>
        <span className="text-caption text-ink-muted">
          {fmt(t.upTo, {
            duration:
              maxSeconds % 60
                ? fmt(t.seconds, { n: maxSeconds })
                : fmt(t.minutes, { n: maxSeconds / 60 }),
          })}
        </span>
      </div>
      {clip ? (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-card p-3">
          <audio controls src={clip.url} className="h-10 min-w-0 flex-1" />
          <span className="text-small tabular-nums text-ink-muted">
            {progress === null
              ? ''
              : progress >= 100 && fileId
                ? t.uploaded
                : fmt(t.uploading, { pct: progress })}
          </span>
          <Button variant="ghost" size="iconSm" aria-label={t.delete} onClick={() => void remove()}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-card p-3">
          {recording ? (
            <Button variant="secondary" onClick={stop} data-testid="voice-stop">
              <Square className="size-4" aria-hidden />{' '}
              {fmt(t.stop, { elapsed: clock(seconds), max: clock(maxSeconds) })}
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => void start()} data-testid="voice-record">
              <Mic className="size-4" aria-hidden /> {t.record}
            </Button>
          )}
          {!recording ? (
            <Button variant="ghost" onClick={() => attach.current?.click()}>
              <Paperclip className="size-4" aria-hidden /> {t.attachAudio}
            </Button>
          ) : (
            <span className="text-small text-danger" aria-live="polite">
              {t.recording}
            </span>
          )}
          <input
            ref={attach}
            type="file"
            accept={VOICE_NOTE_EXTENSIONS.map((e) => `.${e}`).join(',')}
            className="sr-only"
            tabIndex={-1}
            aria-label={t.attachLabel}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void upload(f);
            }}
          />
        </div>
      )}
      {progress !== null && progress < 100 ? (
        <div
          className="h-1.5 overflow-hidden rounded-pill bg-border"
          role="progressbar"
          aria-label={t.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <div className="h-full rounded-pill bg-forest-700" style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
