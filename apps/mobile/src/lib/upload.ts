import { File } from 'expo-file-system';
import { type FileKind, intakeContentType } from '@dd/shared';
import { api, reachableUrl } from './api';
import { devSettings } from './devSettings';
import { overallProgress, planParts } from './uploadPlan';
import { t } from '../i18n/core';

/**
 * Scan upload: presign → PUT each part straight to object storage → complete.
 * (The PUTs go to presigned R2 URLs, not the API, so they bypass api-client by
 * design; every API call — presign/complete/abort — goes through it.)
 *
 *  - single part: expo-file-system's native upload task (streams from disk,
 *    reports progress)
 *  - multipart: FileHandle.readBytes(partSize) + XHR PUT per part, ETag from
 *    the response headers
 *  - mock mode: the mock backend accepts presign/complete; progress simulated
 */
export interface PickedFile {
  uri: string;
  name: string;
  size: number;
  mimeType?: string | null;
}

export interface UploadParams {
  caseId: string;
  kind: FileKind;
  slot?: string;
  file: PickedFile;
  onProgress?: (fraction: number) => void;
  signal?: { cancelled: boolean };
}

function putPart(
  url: string,
  body: Uint8Array,
  onProgress: (sent: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(
          (xhr.getResponseHeader('ETag') ?? xhr.getResponseHeader('etag') ?? '').replace(/"/g, ''),
        );
      } else reject(new Error(t('order.errors.uploadFailedStatus', { status: xhr.status })));
    };
    xhr.onerror = () => reject(new Error(t('order.errors.networkError')));
    xhr.send(body as unknown as Blob);
  });
}

async function simulate(onProgress?: (f: number) => void) {
  for (let i = 1; i <= 20; i++) {
    await new Promise<void>((r) => setTimeout(r, 70));
    onProgress?.(i / 20);
  }
}

export async function uploadCaseFile(p: UploadParams): Promise<string> {
  const { file } = p;
  // intakeContentType covers PDFs, images and voice-note audio too.
  const contentType = file.mimeType || intakeContentType(file.name);
  const presign = await api().files.presign({
    caseId: p.caseId,
    kind: p.kind,
    ...(p.slot ? { slot: p.slot } : {}),
    fileName: file.name,
    sizeBytes: Math.max(1, file.size),
    contentType,
  });

  if (devSettings.isMock()) {
    await simulate(p.onProgress);
    await api().files.complete({
      fileId: presign.fileId,
      parts: [{ partNumber: 1, etag: 'mock' }],
    });
    return presign.fileId;
  }

  try {
    const parts = planParts(file.size, presign.partSize);
    const done: { partNumber: number; etag: string }[] = [];
    const sent: Record<number, number> = {};
    const report = () => p.onProgress?.(overallProgress(sent, file.size));

    if (parts.length === 1 && presign.parts[0]) {
      const task = new File(file.uri).createUploadTask(reachableUrl(presign.parts[0].url), {
        httpMethod: 'PUT',
        headers: { 'content-type': contentType },
        onProgress: (e: { bytesSent?: number; totalBytes?: number }) => {
          sent[1] = e.bytesSent ?? 0;
          report();
        },
      } as Parameters<File['createUploadTask']>[1]);
      const res = await task.uploadAsync();
      if (res.status < 200 || res.status >= 300)
        throw new Error(t('order.errors.uploadFailedStatus', { status: res.status }));
      const etag = (res.headers.ETag ?? res.headers.etag ?? res.headers.Etag ?? '').replace(
        /"/g,
        '',
      );
      done.push({ partNumber: 1, etag });
    } else {
      const handle = new File(file.uri).open();
      try {
        for (const part of parts) {
          if (p.signal?.cancelled) throw new Error(t('order.errors.uploadCancelled'));
          const url = presign.parts.find((x) => x.partNumber === part.partNumber)?.url;
          if (!url) throw new Error(`No URL for part ${part.partNumber}`);
          handle.offset = part.start;
          const bytes = handle.readBytes(part.end - part.start);
          const etag = await putPart(reachableUrl(url), bytes, (n) => {
            sent[part.partNumber] = n;
            report();
          });
          sent[part.partNumber] = part.end - part.start;
          done.push({ partNumber: part.partNumber, etag });
        }
      } finally {
        handle.close();
      }
    }
    await api().files.complete({ fileId: presign.fileId, parts: done });
    p.onProgress?.(1);
    return presign.fileId;
  } catch (e) {
    await api()
      .files.abort(presign.fileId)
      .catch(() => undefined);
    throw e;
  }
}
