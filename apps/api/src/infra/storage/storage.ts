/**
 * Storage seam: Cloudflare R2 today (S3 API), AWS S3 later by config.
 * Buckets are PRIVATE; every access is a short-lived presigned URL issued
 * after a permission check (FR-045). File bodies never pass through the API
 * (FR-036): browsers/apps upload parts straight to storage.
 */
export interface PresignedPart {
  partNumber: number;
  url: string;
}

export interface CompletedPart {
  partNumber: number;
  etag: string;
}

export interface ObjectInfo {
  sizeBytes: number;
  etag?: string;
  contentType?: string;
  lastModified?: Date;
}

export interface Storage {
  readonly provider: string;
  isConfigured(): boolean;
  createMultipartUpload(input: {
    key: string;
    contentType?: string;
    metadata?: Record<string, string>;
  }): Promise<{ uploadId: string }>;
  presignUploadParts(input: {
    key: string;
    uploadId: string;
    partNumbers: number[];
    expiresInSeconds: number;
  }): Promise<PresignedPart[]>;
  completeMultipartUpload(input: {
    key: string;
    uploadId: string;
    parts: CompletedPart[];
  }): Promise<{ etag?: string }>;
  abortMultipartUpload(input: { key: string; uploadId: string }): Promise<void>;
  /** Single PUT for small files (< 5 MiB, e.g. photos). */
  presignPut(input: {
    key: string;
    contentType?: string;
    expiresInSeconds: number;
  }): Promise<string>;
  presignGet(input: {
    key: string;
    expiresInSeconds: number;
    downloadFileName?: string;
  }): Promise<string>;
  head(key: string): Promise<ObjectInfo | null>;
  delete(key: string): Promise<void>;
  /** Server-side read (preview generation, checksums). Small/medium objects only. */
  getObject(key: string): Promise<Buffer>;
  /** Server-side ranged read [start, end] inclusive (content sniffing, ZIP directory). */
  getRange(key: string, start: number, end: number): Promise<Buffer>;
  /** Server-side write (generated previews, seeds). */
  putObject(key: string, body: Buffer, contentType?: string): Promise<void>;
}

export const STORAGE = Symbol('STORAGE');

export type StorageArea = 'originals' | 'working' | 'outputs' | 'previews' | 'exports';

/**
 * De-identified storage keys: never derived from the client's file name
 * (which may contain the patient's name — FR-043).
 *   org/<orgId>/case/<caseId>/<area>/<fileId>.<ext>
 */
export function buildStorageKey(p: {
  organizationId: string;
  caseId: string;
  area: StorageArea;
  fileId: string;
  extension?: string;
}): string {
  const safe = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '');
  const ext = p.extension
    ? `.${p.extension
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 8)}`
    : '';
  return `org/${safe(p.organizationId)}/case/${safe(p.caseId)}/${p.area}/${safe(p.fileId)}${ext}`;
}

export function extensionOf(fileName: string): string | undefined {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(fileName.trim());
  return m?.[1]?.toLowerCase();
}
