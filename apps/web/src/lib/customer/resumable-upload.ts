'use client';
/**
 * Resumable presigned multipart upload for scans (FR-046).
 *
 *   presign (all part URLs) → PUT parts one by one with byte progress → complete
 *
 * Resumable: finished parts are remembered on the object. A dropped
 * connection, an expired URL or a pause stops the upload with its parts kept;
 * `start()` again re-signs ONLY the missing parts (POST /files/uploads/:id/parts)
 * and continues — nothing already sent is uploaded twice. Each part is retried
 * three times with backoff before the upload reports an error.
 *
 * Every API call is @dd/api-client; only the part bytes go to the signed
 * storage URL (local driver URLs are routed through the BFF).
 */
import type { FileKind } from '@dd/shared';
import { track } from '@/lib/analytics';
import { api, browserUrl } from '@/lib/api/client';
import { contentTypeFor } from './logic';

/** Hashing reads the whole file into memory; above this size the server verifies size only. */
const HASH_LIMIT = 256 * 1024 * 1024;

async function sha256Hex(file: Blob): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function putPart(
  url: string,
  body: Blob,
  onBytes: (n: number) => void,
  signal: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', browserUrl(url));
    xhr.upload.onprogress = (e) => onBytes(e.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300)
        resolve((xhr.getResponseHeader('ETag') ?? '').replace(/"/g, '') || 'part');
      else
        reject(Object.assign(new Error(`Upload failed (${xhr.status})`), { status: xhr.status }));
    };
    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.onabort = () => reject(new DOMException('Upload paused', 'AbortError'));
    if (signal.aborted) return reject(new DOMException('Upload paused', 'AbortError'));
    signal.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}

export type UploadState = 'queued' | 'hashing' | 'uploading' | 'paused' | 'error' | 'done';

export class ResumableUpload {
  fileId: string | null = null;
  caseFileId: string | null = null;
  state: UploadState = 'queued';
  error: string | null = null;
  progress = 0;
  private partSize = 0;
  private urls = new Map<number, string>();
  private done = new Map<number, string>();
  private inflight = new Map<number, number>();
  private sha: string | undefined;
  private ctrl: AbortController | null = null;

  constructor(
    readonly opts: { caseId: string; file: File; kind: FileKind; slot?: string },
    private readonly onChange: (u: ResumableUpload) => void,
  ) {}

  private emit() {
    this.onChange(this);
  }

  private totalParts() {
    return Math.max(1, Math.ceil(this.opts.file.size / this.partSize));
  }

  private report() {
    const size = this.opts.file.size || 1;
    let sent = 0;
    for (const n of this.done.keys())
      sent += Math.min(this.partSize, size - (n - 1) * this.partSize);
    for (const v of this.inflight.values()) sent += v;
    this.progress = Math.min(99, Math.round((sent / size) * 100));
    this.emit();
  }

  pause() {
    if (this.state !== 'uploading' && this.state !== 'hashing') return;
    this.ctrl?.abort();
  }

  /** Abort for good (removes the partial object on the server). */
  async cancel() {
    this.ctrl?.abort();
    if (this.fileId && this.state !== 'done')
      await api.files.abort(this.fileId).catch(() => undefined);
  }

  async start(): Promise<void> {
    if (this.state === 'done' || this.state === 'uploading' || this.state === 'hashing') return;
    const ctrl = (this.ctrl = new AbortController());
    this.error = null;
    const { file } = this.opts;
    try {
      if (!this.fileId) {
        this.state = 'hashing';
        this.emit();
        this.sha = file.size <= HASH_LIMIT ? await sha256Hex(file) : undefined;
        if (ctrl.signal.aborted) throw new DOMException('Upload paused', 'AbortError');
        const presigned = await api.files.presign({
          caseId: this.opts.caseId,
          kind: this.opts.kind,
          slot: this.opts.slot,
          fileName: file.name,
          sizeBytes: Math.max(1, file.size),
          contentType: file.type || contentTypeFor(file.name),
          sha256: this.sha,
        });
        this.fileId = presigned.fileId;
        this.partSize = presigned.partSize;
        for (const p of presigned.parts) this.urls.set(p.partNumber, p.url);
      } else {
        // Resume: fresh URLs for the parts still missing (old ones may have expired).
        const missing = Array.from({ length: this.totalParts() }, (_, i) => i + 1).filter(
          (n) => !this.done.has(n),
        );
        if (missing.length) {
          const r = await api.files.presignParts({ fileId: this.fileId, partNumbers: missing });
          for (const p of r.parts) this.urls.set(p.partNumber, p.url);
        }
      }
      this.state = 'uploading';
      this.report();
      for (let n = 1; n <= this.totalParts(); n++) {
        if (this.done.has(n)) continue;
        const start = (n - 1) * this.partSize;
        const blob = file.slice(start, Math.min(file.size, start + this.partSize));
        let attempt = 0;
        for (;;) {
          try {
            const etag = await putPart(
              this.urls.get(n)!,
              blob,
              (b) => {
                this.inflight.set(n, b);
                this.report();
              },
              ctrl.signal,
            );
            this.inflight.delete(n);
            this.done.set(n, etag);
            this.report();
            break;
          } catch (e) {
            this.inflight.delete(n);
            if ((e as Error).name === 'AbortError' || ++attempt >= 3) throw e;
            await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
            // A 403 usually means the signed URL expired: re-sign this part.
            if ((e as { status?: number }).status === 403) {
              const r = await api.files.presignParts({ fileId: this.fileId!, partNumbers: [n] });
              for (const p of r.parts) this.urls.set(p.partNumber, p.url);
            }
          }
        }
      }
      const parts = [...this.done.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([partNumber, etag]) => ({ partNumber, etag }));
      const out = await api.files.complete({
        fileId: this.fileId!,
        parts,
        sha256: this.sha,
        sizeBytes: file.size,
      });
      this.caseFileId = out.id;
      this.progress = 100;
      this.state = 'done';
      this.emit();
      track('scan_uploaded', {
        case_id: this.opts.caseId,
        slot: this.opts.slot,
        file_ext: file.name.split('.').pop()?.toLowerCase(),
        size_mb: Math.round((file.size / 1_048_576) * 10) / 10,
      });
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        this.state = 'paused';
      } else {
        this.state = 'error';
        this.error = e instanceof Error ? e.message : 'Upload failed';
      }
      this.emit();
    }
  }
}
