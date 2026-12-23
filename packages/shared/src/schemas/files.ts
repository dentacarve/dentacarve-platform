import { z } from 'zod';
import { FileKindSchema } from '../enums';

/** 8 MiB parts: R2/S3 minimum is 5 MiB (except the last part). */
export const DEFAULT_PART_SIZE = 8 * 1024 * 1024;
export const MAX_PARTS = 10_000;

export const PresignUploadRequestSchema = z.object({
  caseId: z.string(),
  kind: FileKindSchema,
  slot: z.string().optional(),
  fileName: z.string().min(1).max(255),
  sizeBytes: z.number().int().positive(),
  contentType: z.string().max(128).optional(),
  /** Hex SHA-256 computed client-side (FR-046), verified after upload by a worker. */
  sha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
});
export type PresignUploadRequest = z.infer<typeof PresignUploadRequestSchema>;

export const PresignUploadResponseSchema = z.object({
  fileId: z.string(),
  uploadId: z.string(),
  partSize: z.number().int(),
  parts: z.array(z.object({ partNumber: z.number().int(), url: z.string().url() })),
  expiresAt: z.string().datetime(),
});
export type PresignUploadResponse = z.infer<typeof PresignUploadResponseSchema>;

/** Re-sign specific parts (resume after a network drop / URL expiry). */
export const PresignPartsRequestSchema = z.object({
  fileId: z.string(),
  partNumbers: z.array(z.number().int().min(1).max(MAX_PARTS)).min(1).max(1000),
});
export type PresignPartsRequest = z.infer<typeof PresignPartsRequestSchema>;

export const CompleteUploadRequestSchema = z.object({
  fileId: z.string(),
  parts: z.array(z.object({ partNumber: z.number().int().min(1), etag: z.string().min(1) })).min(1),
  /** Hex SHA-256 of the whole file (FR-046); mismatch => 422 and the file is marked FAILED. */
  sha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  /** Bytes actually uploaded; must equal the stored object size. */
  sizeBytes: z.number().int().positive().optional(),
});
export type CompleteUploadRequest = z.infer<typeof CompleteUploadRequestSchema>;

export const DownloadLinkResponseSchema = z.object({
  url: z.string().url(),
  expiresAt: z.string().datetime(),
  fileName: z.string().optional(),
});
export type DownloadLinkResponse = z.infer<typeof DownloadLinkResponseSchema>;

export function partCount(sizeBytes: number, partSize = DEFAULT_PART_SIZE): number {
  return Math.max(1, Math.ceil(sizeBytes / partSize));
}
