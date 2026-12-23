'use client';
import type { CaseFileDto, FileKind } from '@dd/shared';
import { api, browserUrl } from './api/client';

async function sha256Hex(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** PUT one part to a presigned URL with byte progress (fetch has no upload progress). */
function putPart(
  url: string,
  body: Blob,
  onBytes: (n: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', browserUrl(url));
    xhr.upload.onprogress = (e) => onBytes(e.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300)
        resolve((xhr.getResponseHeader('ETag') ?? '').replace(/"/g, '') || `part`);
      else reject(new Error(`Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error('Network error during upload'));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(body);
  });
}

/**
 * Presigned multipart upload (FR-046): presign → PUT parts → complete (server
 * verifies size + SHA-256). Every API call goes through @dd/api-client; only
 * the part bytes go straight to the signed storage URL.
 */
export async function uploadCaseFile(opts: {
  caseId: string;
  file: File;
  kind: FileKind;
  slot?: string;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<CaseFileDto> {
  const { file } = opts;
  const sha256 = await sha256Hex(file);
  const presigned = await api.files.presign({
    caseId: opts.caseId,
    kind: opts.kind,
    slot: opts.slot,
    fileName: file.name,
    sizeBytes: file.size,
    contentType: file.type || undefined,
    sha256,
  });
  const done = new Map<number, number>();
  const report = () =>
    opts.onProgress?.(
      Math.min(99, Math.round(([...done.values()].reduce((a, b) => a + b, 0) / file.size) * 100)),
    );
  try {
    const parts: { partNumber: number; etag: string }[] = [];
    for (const p of presigned.parts) {
      const start = (p.partNumber - 1) * presigned.partSize;
      const blob = file.slice(start, Math.min(file.size, start + presigned.partSize));
      const etag = await putPart(
        p.url,
        blob,
        (n) => {
          done.set(p.partNumber, n);
          report();
        },
        opts.signal,
      );
      parts.push({ partNumber: p.partNumber, etag });
    }
    const out = await api.files.complete({
      fileId: presigned.fileId,
      parts,
      sha256,
      sizeBytes: file.size,
    });
    opts.onProgress?.(100);
    return out;
  } catch (e) {
    await api.files.abort(presigned.fileId).catch(() => undefined);
    throw e;
  }
}
