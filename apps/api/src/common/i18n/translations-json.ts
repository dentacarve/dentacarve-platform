/** Prisma write value for a `translations` JSON column from an admin request. */
import { Prisma } from '@prisma/client';
import { readTranslations } from '@dd/shared';

/**
 * undefined → leave the column as is; null / empty → clear it; otherwise the
 * cleaned {ar|fr|ru: {key: text}} object (blank strings dropped).
 */
export function translationsInput(
  v: unknown,
): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined {
  if (v === undefined) return undefined;
  const clean = readTranslations(v);
  return Object.keys(clean).length ? (clean as Prisma.InputJsonValue) : Prisma.DbNull;
}

/** Existing column value re-used on a new row version (plans are versioned). */
export function carryTranslations(
  v: Prisma.JsonValue | null | undefined,
): Prisma.InputJsonValue | undefined {
  return v === null || v === undefined ? undefined : (v as Prisma.InputJsonValue);
}
