import { DEFAULT_PART_SIZE, partCount } from '@dd/shared';

export interface PartRange {
  partNumber: number;
  start: number;
  /** exclusive */
  end: number;
}

/** Byte ranges for an S3/R2 multipart upload (1-based part numbers). */
export function planParts(sizeBytes: number, partSize = DEFAULT_PART_SIZE): PartRange[] {
  const n = partCount(sizeBytes, partSize);
  return Array.from({ length: n }, (_, i) => ({
    partNumber: i + 1,
    start: i * partSize,
    end: Math.min(sizeBytes, (i + 1) * partSize),
  }));
}

/** Overall progress 0..1 from per-part uploaded bytes. */
export function overallProgress(uploaded: Record<number, number>, sizeBytes: number): number {
  if (sizeBytes <= 0) return 0;
  const sum = Object.values(uploaded).reduce((a, b) => a + b, 0);
  return Math.max(0, Math.min(1, sum / sizeBytes));
}

// kindForFile / contentTypeFor moved to @dd/shared (customer/files), shared with web.
export { kindForFile, contentTypeFor } from '@dd/shared';
