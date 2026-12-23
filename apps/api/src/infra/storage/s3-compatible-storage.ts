/**
 * Shared S3-API storage driver (@aws-sdk/client-s3). Cloudflare R2 and AWS S3
 * speak the same API, so both drivers extend this class and differ only in
 * endpoint, region, credentials and bucket (switching = env change only).
 */
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { AppError } from '../../common/app-error';
import { type CompletedPart, type ObjectInfo, type PresignedPart, type Storage } from './storage';

/** S3/R2 presigned URLs are valid for at most 7 days. */
const MAX_EXPIRY = 7 * 24 * 3600;

/**
 * Everything shared by S3-API object stores (Cloudflare R2 today, AWS S3
 * later). Subclasses only say how to build the client and which bucket.
 */
export abstract class S3CompatibleStorage implements Storage {
  abstract readonly provider: string;
  private client: S3Client | null = null;

  abstract isConfigured(): boolean;
  protected abstract get bucket(): string;
  protected abstract createClient(): S3Client;
  /** Shown when a call is made without configuration. */
  protected abstract readonly missingConfigHint: string;

  /** Tests inject a fake client (only `send` is used; presigning is local signing). */
  useClient(client: S3Client): this {
    this.client = client;
    return this;
  }

  protected s3(): S3Client {
    if (!this.client && !this.isConfigured()) {
      throw new AppError(
        'SERVICE_UNAVAILABLE',
        `File storage is not configured (${this.missingConfigHint})`,
      );
    }
    if (!this.client) this.client = this.createClient();
    return this.client;
  }

  private expiry(seconds: number): number {
    return Math.max(60, Math.min(seconds, MAX_EXPIRY));
  }

  async createMultipartUpload(input: {
    key: string;
    contentType?: string;
    metadata?: Record<string, string>;
  }): Promise<{ uploadId: string }> {
    const out = await this.s3().send(
      new CreateMultipartUploadCommand({
        Bucket: this.bucket,
        Key: input.key,
        ContentType: input.contentType,
        Metadata: input.metadata,
      }),
    );
    if (!out.UploadId) throw new Error('Storage did not return an UploadId');
    return { uploadId: out.UploadId };
  }

  async presignUploadParts(input: {
    key: string;
    uploadId: string;
    partNumbers: number[];
    expiresInSeconds: number;
  }): Promise<PresignedPart[]> {
    const s3 = this.s3();
    return Promise.all(
      input.partNumbers.map(async (partNumber) => ({
        partNumber,
        url: await getSignedUrl(
          s3,
          new UploadPartCommand({
            Bucket: this.bucket,
            Key: input.key,
            UploadId: input.uploadId,
            PartNumber: partNumber,
          }),
          { expiresIn: this.expiry(input.expiresInSeconds) },
        ),
      })),
    );
  }

  async completeMultipartUpload(input: {
    key: string;
    uploadId: string;
    parts: CompletedPart[];
  }): Promise<{ etag?: string }> {
    const parts = [...input.parts]
      .sort((a, b) => a.partNumber - b.partNumber)
      .map((p) => ({ PartNumber: p.partNumber, ETag: p.etag }));
    const out = await this.s3().send(
      new CompleteMultipartUploadCommand({
        Bucket: this.bucket,
        Key: input.key,
        UploadId: input.uploadId,
        MultipartUpload: { Parts: parts },
      }),
    );
    return { etag: out.ETag };
  }

  async abortMultipartUpload(input: { key: string; uploadId: string }): Promise<void> {
    await this.s3().send(
      new AbortMultipartUploadCommand({
        Bucket: this.bucket,
        Key: input.key,
        UploadId: input.uploadId,
      }),
    );
  }

  presignPut(input: {
    key: string;
    contentType?: string;
    expiresInSeconds: number;
  }): Promise<string> {
    return getSignedUrl(
      this.s3(),
      new PutObjectCommand({ Bucket: this.bucket, Key: input.key, ContentType: input.contentType }),
      {
        expiresIn: this.expiry(input.expiresInSeconds),
      },
    );
  }

  presignGet(input: {
    key: string;
    expiresInSeconds: number;
    downloadFileName?: string;
  }): Promise<string> {
    const disposition = input.downloadFileName
      ? `attachment; filename="${input.downloadFileName.replace(/["\\\r\n]/g, '_')}"`
      : undefined;
    return getSignedUrl(
      this.s3(),
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: input.key,
        ResponseContentDisposition: disposition,
      }),
      {
        expiresIn: this.expiry(input.expiresInSeconds),
      },
    );
  }

  async head(key: string): Promise<ObjectInfo | null> {
    try {
      const out = await this.s3().send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return {
        sizeBytes: Number(out.ContentLength ?? 0),
        etag: out.ETag,
        contentType: out.ContentType,
        lastModified: out.LastModified,
      };
    } catch (e) {
      const status = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status === 404) return null;
      throw e;
    }
  }

  async delete(key: string): Promise<void> {
    await this.s3().send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async getObject(key: string): Promise<Buffer> {
    const out = await this.s3().send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!out.Body) throw new Error(`Empty object ${key}`);
    return Buffer.from(await out.Body.transformToByteArray());
  }

  async getRange(key: string, start: number, end: number): Promise<Buffer> {
    const out = await this.s3().send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=${start}-${end}` }),
    );
    if (!out.Body) return Buffer.alloc(0);
    return Buffer.from(await out.Body.transformToByteArray());
  }

  async putObject(key: string, body: Buffer, contentType?: string): Promise<void> {
    await this.s3().send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
    );
  }
}
