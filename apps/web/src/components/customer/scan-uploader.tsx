'use client';
import type { InputSlot } from '@dd/shared';
import { CircleCheck, Pause, Play, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import {
  fileExtension,
  formatFileSize,
  isAcceptedScan,
  kindForFile,
  SCAN_EXTENSIONS,
} from '@/lib/customer/logic';
import { ResumableUpload } from '@/lib/customer/resumable-upload';
import { fmt } from '@/lib/i18n/format';
import { useAccountT } from './use-account-t';

/** Keep at most two uploads moving; each finished one pulls the next from the queue. */
function pumpJobs(jobs: Map<string, ResumableUpload>) {
  const all = [...jobs.values()];
  const running = all.filter((j) => j.state === 'uploading' || j.state === 'hashing').length;
  for (const j of all.filter((x) => x.state === 'queued').slice(0, Math.max(0, 2 - running)))
    void j.start().then(() => pumpJobs(jobs));
}

export interface UploadItem {
  key: string;
  caseId: string;
  slot: string;
  name: string;
  size: number;
  ext: string;
  progress: number;
  state: ResumableUpload['state'];
  error: string | null;
}

/**
 * Upload queue shared by the order wizard and case detail. Holds the
 * ResumableUpload objects (so a step change keeps them alive) and mirrors their
 * state for rendering. Two files upload at a time; the rest queue.
 */
export function useUploads() {
  const jobs = useRef(new Map<string, ResumableUpload>());
  const [items, setItems] = useState<UploadItem[]>([]);

  const sync = useCallback((key: string, u: ResumableUpload) => {
    setItems((list) =>
      list.map((x) =>
        x.key === key ? { ...x, progress: u.progress, state: u.state, error: u.error } : x,
      ),
    );
  }, []);

  const pump = useCallback(() => pumpJobs(jobs.current), []);

  const add = useCallback(
    (caseId: string, slot: InputSlot, files: File[]) => {
      const added: UploadItem[] = [];
      for (const file of files) {
        const key = `${caseId}:${slot.code}:${file.name}:${file.size}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`;
        const job = new ResumableUpload(
          { caseId, file, kind: kindForFile(file.name, slot.kinds), slot: slot.code },
          (u) => sync(key, u),
        );
        jobs.current.set(key, job);
        added.push({
          key,
          caseId,
          slot: slot.code,
          name: file.name,
          size: file.size,
          ext: fileExtension(file.name),
          progress: 0,
          state: 'queued',
          error: null,
        });
      }
      setItems((l) => [...l, ...added]);
      setTimeout(pump, 0);
    },
    [pump, sync],
  );

  const pause = useCallback((key: string) => jobs.current.get(key)?.pause(), []);
  const resume = useCallback(
    (key: string) => {
      const j = jobs.current.get(key);
      if (j) void j.start().then(pump);
    },
    [pump],
  );
  const remove = useCallback(async (key: string) => {
    const j = jobs.current.get(key);
    jobs.current.delete(key);
    setItems((l) => l.filter((x) => x.key !== key));
    if (j) await j.cancel();
  }, []);
  const fileIdOf = useCallback((key: string) => jobs.current.get(key)?.caseFileId ?? null, []);

  // Warn before closing the tab while bytes are still moving.
  const busy = items.some(
    (i) => i.state === 'uploading' || i.state === 'hashing' || i.state === 'queued',
  );
  useEffect(() => {
    if (!busy) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [busy]);

  return { items, add, pause, resume, remove, fileIdOf, busy };
}

export type Uploads = ReturnType<typeof useUploads>;

/** One input slot: drop zone + browse + its files with progress / pause / resume / retry. */
export function SlotDropzone({
  slot,
  items,
  uploads,
  onFiles,
  disabled,
}: {
  slot: InputSlot;
  items: UploadItem[];
  uploads: Pick<Uploads, 'pause' | 'resume' | 'remove'>;
  onFiles: (files: File[]) => void | Promise<void>;
  disabled?: boolean;
}) {
  const tAll = useAccountT();
  const t = tAll.uploader;
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [rejected, setRejected] = useState<string | null>(null);
  const allowed = slot.extensions.length ? slot.extensions : [...SCAN_EXTENSIONS];
  const left = slot.maxFiles - items.length;

  function accept(list: FileList | File[]) {
    const files = [...list];
    const ok = files.filter((f) => isAcceptedScan(f.name, allowed)).slice(0, Math.max(0, left));
    const bad = files.filter((f) => !isAcceptedScan(f.name, allowed));
    setRejected(
      bad.length
        ? fmt(bad.length === 1 ? t.notAllowed : t.notAllowedMany, {
            names: bad.map((f) => f.name).join(', '),
            types: allowed.map((e) => e.toUpperCase()).join(' / '),
          })
        : files.length > ok.length
          ? fmt(t.onlyFiles, { n: slot.maxFiles, slot: slot.label })
          : null,
    );
    if (ok.length) void onFiles(ok);
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (!disabled && left > 0) accept(e.dataTransfer.files);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-semibold text-ink">
          {slot.label}
          {slot.required ? (
            <span className="text-danger"> *</span>
          ) : (
            <span className="text-small font-normal text-ink-muted"> · {tAll.common.optional}</span>
          )}
        </p>
        <span className="text-caption text-ink-muted">
          {allowed.map((e) => e.toUpperCase()).join(' · ')} · {fmt(t.upTo, { n: slot.maxFiles })}
        </span>
      </div>
      {left > 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
          className={cn(
            'flex flex-col items-center gap-1.5 rounded-card border-2 border-dashed px-4 py-6 text-center transition-colors',
            over ? 'border-forest-700 bg-lime-200' : 'border-border bg-card',
            disabled && 'opacity-60',
          )}
          data-testid={`drop-${slot.code}`}
        >
          <Upload className="size-6 text-forest-700" aria-hidden />
          <p className="text-small font-semibold text-ink">
            {t.dragOr}{' '}
            <button
              type="button"
              className="text-link underline"
              onClick={() => input.current?.click()}
              disabled={disabled}
            >
              {t.browse}
            </button>
          </p>
          <p className="text-caption text-ink-muted">{t.resumeNote}</p>
          <input
            ref={input}
            type="file"
            multiple={slot.maxFiles > 1}
            accept={allowed.map((e) => `.${e}`).join(',')}
            className="sr-only"
            tabIndex={-1}
            aria-label={fmt(t.chooseFiles, { slot: slot.label })}
            data-testid={`file-${slot.code}`}
            onChange={(e) => {
              if (e.target.files) accept(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      ) : null}
      {rejected ? (
        <p role="alert" className="text-caption text-danger">
          {rejected}
        </p>
      ) : null}
      {items.length ? (
        <ul className="flex flex-col gap-2.5" aria-label={fmt(t.filesOf, { slot: slot.label })}>
          {items.map((u) => (
            <li key={u.key} className="flex items-center gap-3">
              <span className="flex h-6 min-w-10 items-center justify-center rounded-sm bg-lime-200 px-1.5 text-[11px] font-bold text-forest-800 uppercase">
                {u.ext || t.file}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2 text-small">
                  <span className="truncate text-ink">
                    {u.name} · {formatFileSize(u.size)}
                  </span>
                  <span
                    className={cn(
                      'flex-none tabular-nums',
                      u.state === 'done'
                        ? 'font-semibold text-success'
                        : u.state === 'error'
                          ? 'text-danger'
                          : 'text-ink-muted',
                    )}
                  >
                    {u.state === 'done'
                      ? t.checked
                      : u.state === 'error'
                        ? t.failed
                        : u.state === 'paused'
                          ? fmt(t.paused, { pct: u.progress })
                          : u.state === 'hashing'
                            ? t.preparing
                            : u.state === 'queued'
                              ? t.waiting
                              : `${u.progress}%`}
                  </span>
                </div>
                <div
                  className="mt-1 h-1.5 overflow-hidden rounded-pill bg-border"
                  role="progressbar"
                  aria-label={fmt(t.uploadingFile, { name: u.name })}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={u.progress}
                >
                  <div
                    className={cn(
                      'h-full rounded-pill transition-[width]',
                      u.state === 'error' ? 'bg-danger' : 'bg-forest-700',
                    )}
                    style={{ width: `${u.state === 'done' ? 100 : u.progress}%` }}
                  />
                </div>
                {u.error ? <p className="mt-1 text-caption text-danger">{u.error}</p> : null}
              </div>
              <div className="flex flex-none items-center gap-1">
                {u.state === 'done' ? (
                  <CircleCheck className="size-5 text-success-icon" aria-label={t.uploaded} />
                ) : null}
                {u.state === 'uploading' || u.state === 'hashing' ? (
                  <Button
                    variant="ghost"
                    size="iconSm"
                    aria-label={fmt(t.pause, { name: u.name })}
                    onClick={() => uploads.pause(u.key)}
                  >
                    <Pause className="size-4" />
                  </Button>
                ) : null}
                {u.state === 'paused' || u.state === 'error' ? (
                  <Button
                    variant="ghost"
                    size="iconSm"
                    aria-label={fmt(u.state === 'error' ? t.retry : t.resume, { name: u.name })}
                    onClick={() => uploads.resume(u.key)}
                  >
                    {u.state === 'error' ? (
                      <RotateCcw className="size-4" />
                    ) : (
                      <Play className="size-4" />
                    )}
                  </Button>
                ) : null}
                {u.state !== 'done' ? (
                  <Button
                    variant="ghost"
                    size="iconSm"
                    aria-label={fmt(t.remove, { name: u.name })}
                    onClick={() => void uploads.remove(u.key)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
