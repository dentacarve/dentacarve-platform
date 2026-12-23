/**
 * Local filesystem Storage driver (development only — the env schema refuses
 * it in production). Same interface as R2: clients get presigned-style URLs
 * that point at this API (`/v1/storage/local/...?token=`), signed with an
 * HMAC and expiring like S3 presigned URLs, so the mobile/web upload code is
 * identical for both drivers. Files live under LOCAL_STORAGE_DIR
 * (apps/api/.data/uploads, gitignored).
 */
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import {
  appendFile,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { signUrlToken } from '../../common/crypto';
import { currentContext } from '../../common/request-context';
import { type CompletedPart, type ObjectInfo, type PresignedPart, type Storage } from './storage';

const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9/_.-]{0,511}$/;

export function isLoopbackUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.replace(/^\[|\]$/g, '');
    return h === 'localhost' || h === '::1' || h.startsWith('127.') || h.endsWith('.localhost');
  } catch {
    return false;
  }
}

export interface LocalStorageOptions {
  rootDir: string;
  secret: string;
  /** Fixed public base URL; else the current request origin; else fallbackBaseUrl. */
  publicBaseUrl?: string;
  fallbackBaseUrl: string;
}

export type LocalUrlToken =
  | { op: 'part'; key: string; uploadId: string; partNumber: number }
  | { op: 'put'; key: string }
  | { op: 'get'; key: string; name?: string };

export class LocalStorage implements Storage {
  readonly provider = 'local';
  readonly root: string;

  constructor(private readonly opts: LocalStorageOptions) {
    this.root = path.resolve(opts.rootDir);
  }

  isConfigured(): boolean {
    return true;
  }

  /** Absolute path for a key, refusing traversal. */
  pathFor(key: string): string {
    if (!KEY_RE.test(key) || key.split('/').some((seg) => seg === '..' || seg === '.'))
      throw new Error('Invalid storage key');
    const p = path.resolve(this.root, key);
    if (!p.startsWith(this.root + path.sep)) throw new Error('Invalid storage key');
    return p;
  }

  private uploadDir(uploadId: string): string {
    if (!/^[a-f0-9-]{36}$/.test(uploadId)) throw new Error('Invalid upload id');
    return path.join(this.root, '.multipart', uploadId);
  }

  partPath(uploadId: string, partNumber: number): string {
    return path.join(this.uploadDir(uploadId), `${String(partNumber).padStart(5, '0')}.part`);
  }

  /**
   * Base for signed URLs. A configured PUBLIC_API_URL wins, EXCEPT when it is a
   * loopback address and the request came in on a non-loopback host: an
   * Android emulator (10.0.2.2) or a phone on the LAN cannot reach
   * "localhost", so we sign with the host the client actually used.
   */
  private baseUrl(): string {
    const origin = currentContext()?.origin;
    const fixed = this.opts.publicBaseUrl;
    const base =
      fixed && !(origin && isLoopbackUrl(fixed) && !isLoopbackUrl(origin))
        ? fixed
        : (origin ?? fixed ?? this.opts.fallbackBaseUrl);
    return base.replace(/\/+$/, '');
  }

  private url(route: 'upload' | 'object', data: LocalUrlToken, ttl: number): string {
    return `${this.baseUrl()}/v1/storage/local/${route}?token=${encodeURIComponent(signUrlToken(data, this.opts.secret, ttl))}`;
  }

  async createMultipartUpload(input: {
    key: string;
    contentType?: string;
  }): Promise<{ uploadId: string }> {
    this.pathFor(input.key);
    const uploadId = randomUUID();
    await mkdir(this.uploadDir(uploadId), { recursive: true });
    await writeFile(
      path.join(this.uploadDir(uploadId), 'meta.json'),
      JSON.stringify({ key: input.key, contentType: input.contentType }),
    );
    return { uploadId };
  }

  async presignUploadParts(input: {
    key: string;
    uploadId: string;
    partNumbers: number[];
    expiresInSeconds: number;
  }): Promise<PresignedPart[]> {
    return input.partNumbers.map((partNumber) => ({
      partNumber,
      url: this.url(
        'upload',
        { op: 'part', key: input.key, uploadId: input.uploadId, partNumber },
        input.expiresInSeconds,
      ),
    }));
  }

  async completeMultipartUpload(input: {
    key: string;
    uploadId: string;
    parts: CompletedPart[];
  }): Promise<{ etag?: string }> {
    const dir = this.uploadDir(input.uploadId);
    const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8')) as { key: string };
    if (meta.key !== input.key) throw new Error('Upload does not belong to this key');
    const parts = [...input.parts].sort((a, b) => a.partNumber - b.partNumber);
    const target = this.pathFor(input.key);
    await mkdir(path.dirname(target), { recursive: true });
    const tmp = `${target}.${input.uploadId}.tmp`;
    await writeFile(tmp, Buffer.alloc(0));
    const md5s: string[] = [];
    for (const p of parts) {
      const file = this.partPath(input.uploadId, p.partNumber);
      if (!existsSync(file)) throw new Error(`Part ${p.partNumber} is missing`);
      const buf = await readFile(file);
      const md5 = createHash('md5').update(buf).digest('hex');
      if (p.etag.replace(/"/g, '') !== md5) throw new Error(`Part ${p.partNumber} ETag mismatch`);
      md5s.push(md5);
      await appendFile(tmp, buf);
    }
    await rm(target, { force: true });
    await rename(tmp, target);
    await rm(dir, { recursive: true, force: true });
    const etag = `${createHash('md5')
      .update(Buffer.from(md5s.join(''), 'hex'))
      .digest('hex')}-${parts.length}`;
    return { etag };
  }

  async abortMultipartUpload(input: { key: string; uploadId: string }): Promise<void> {
    await rm(this.uploadDir(input.uploadId), { recursive: true, force: true });
  }

  async presignPut(input: { key: string; expiresInSeconds: number }): Promise<string> {
    this.pathFor(input.key);
    return this.url('upload', { op: 'put', key: input.key }, input.expiresInSeconds);
  }

  async presignGet(input: {
    key: string;
    expiresInSeconds: number;
    downloadFileName?: string;
  }): Promise<string> {
    this.pathFor(input.key);
    return this.url(
      'object',
      { op: 'get', key: input.key, name: input.downloadFileName },
      input.expiresInSeconds,
    );
  }

  async head(key: string): Promise<ObjectInfo | null> {
    try {
      const s = await stat(this.pathFor(key));
      return { sizeBytes: s.size, lastModified: s.mtime };
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }

  async getObject(key: string): Promise<Buffer> {
    return readFile(this.pathFor(key));
  }

  async getRange(key: string, start: number, end: number): Promise<Buffer> {
    const fh = await open(this.pathFor(key), 'r');
    try {
      const len = Math.max(0, end - start + 1);
      const buf = Buffer.alloc(len);
      const { bytesRead } = await fh.read(buf, 0, len, start);
      return buf.subarray(0, bytesRead);
    } finally {
      await fh.close();
    }
  }

  async putObject(key: string, body: Buffer): Promise<void> {
    const p = this.pathFor(key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, body);
  }

  readStream(key: string) {
    return createReadStream(this.pathFor(key));
  }

  /** Housekeeping helper for tests. */
  async listUploads(): Promise<string[]> {
    try {
      return await readdir(path.join(this.root, '.multipart'));
    } catch {
      return [];
    }
  }
}
