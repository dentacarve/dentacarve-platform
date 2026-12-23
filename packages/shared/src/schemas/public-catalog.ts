import { z } from 'zod';
import { PriceBasisSchema } from '../enums';

/**
 * Marketing-safe catalogue for the unauthenticated `GET /v1/public/catalog`
 * (public pricing and service pages). Enabled case types and turnaround tiers
 * with list prices from the effective PUBLISHED price book for `currency`.
 * List prices ignore plan, country and organisation overrides; the quote shown
 * at upload is the price actually charged.
 */
export const PublicCatalogQuerySchema = z.object({
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/)
    .transform((c) => c.toUpperCase())
    .optional(),
});

export const PublicTierDtoSchema = z.object({
  code: z.string(),
  name: z.string(),
  /** Promised turnaround (upper bound), minutes. */
  durationMinutes: z.number().int(),
  /** Lower bound for ranged tiers (Rush 2–3 h), minutes. */
  minDurationMinutes: z.number().int().nullable(),
  /** 24x7 | BUSINESS_HOURS | STAFFED_HOURS */
  calendar: z.string(),
  sortOrder: z.number().int(),
});
export type PublicTierDto = z.infer<typeof PublicTierDtoSchema>;

export const PublicCaseTypePriceSchema = z.object({
  tierCode: z.string(),
  /** List price for `units` units at this tier, in minor units of the catalogue currency. */
  totalMinor: z.number().int(),
});

export const PublicCaseTypeDtoSchema = z.object({
  code: z.string(),
  name: z.string(),
  category: z.string(),
  basis: PriceBasisSchema,
  creditWeightCenti: z.number().int(),
  eligibleTierCodes: z.array(z.string()),
  minUnits: z.number().int().nullable(),
  maxUnits: z.number().int().nullable(),
  /** Units the list prices are for (1, or the case type's minimum, e.g. a 3-unit bridge). */
  units: z.number().int(),
  /** One entry per eligible tier that the price book prices; empty when there is no price book. */
  prices: z.array(PublicCaseTypePriceSchema),
});
export type PublicCaseTypeDto = z.infer<typeof PublicCaseTypeDtoSchema>;

export const PublicCatalogDtoSchema = z.object({
  currency: z.string(),
  /** False when no effective price book exists for the currency (prices are then empty). */
  priced: z.boolean(),
  tiers: z.array(PublicTierDtoSchema),
  caseTypes: z.array(PublicCaseTypeDtoSchema),
});
export type PublicCatalogDto = z.infer<typeof PublicCatalogDtoSchema>;
