import { z } from 'zod';
import { CurrencyCodeSchema } from '../money';
import { PriceSnapshotSchema } from '../pricing';
import { FdiToothSchema } from '../teeth';

/** POST /v1/quotes — server resolves plan/org/country/currency from the active organisation. */
export const QuoteRequestSchema = z.object({
  /** Optional when the x-org-id header is sent. */
  organizationId: z.string().optional(),
  caseTypeCode: z.string(),
  tierCode: z.string(),
  teeth: z.array(FdiToothSchema).default([]),
  units: z.number().int().positive().optional(),
});
export type QuoteRequest = z.infer<typeof QuoteRequestSchema>;

export const QuoteResponseSchema = z.object({
  currency: CurrencyCodeSchema,
  totalMinor: z.number().int(),
  /** Units priced (teeth for PER_UNIT, arches for PER_ARCH, 1 for PER_CASE). */
  units: z.number().int(),
  snapshot: PriceSnapshotSchema,
  /** Estimated due time if submitted now (tier turnaround). */
  estimatedDueAt: z.string().datetime(),
  /** Credits the case would use if the org's plan covers it. */
  creditsRequiredCenti: z.number().int(),
  creditsAvailableCenti: z.number().int().nullable(),
  /**
   * Entitlement check against the org's plan: COVERED = credits pay for the
   * whole case; PARTIAL/PAY = the rest is charged per case (overage);
   * NO_PLAN = no active subscription.
   */
  coverage: z
    .object({
      status: z.enum(['COVERED', 'PARTIAL', 'PAY', 'NO_PLAN']),
      coveredByCredits: z.boolean(),
      debitCenti: z.number().int(),
      shortfallCenti: z.number().int(),
      /** What the customer pays after credits (minor units, quote currency). */
      payMinor: z.number().int(),
      reason: z.string().nullable(),
      /**
       * Membership discount already taken off payMinor (orgs whose active plan
       * gives % off every case). Shown as "Member discount (Monthly Pro) −10%".
       */
      memberDiscount: z
        .object({
          planCode: z.string(),
          planName: z.string(),
          /** Basis points: 1000 = 10%. */
          bps: z.number().int(),
          /** Amount taken off, minor units (quote currency). */
          amountMinor: z.number().int(),
        })
        .nullable()
        .optional(),
    })
    .optional(),
  /** Alternatives for tier comparison in the order wizard. */
  tiers: z.array(
    z.object({ tierCode: z.string(), totalMinor: z.number().int(), available: z.boolean() }),
  ),
});
export type QuoteResponse = z.infer<typeof QuoteResponseSchema>;
