import { z } from 'zod';
import { IdentifierTypeSchema } from '../enums';
import { CurrencyCodeSchema } from '../money';
import { CountryCodeSchema } from '../phone';

export const UserIdentifierDtoSchema = z.object({
  id: z.string(),
  type: IdentifierTypeSchema,
  /** Masked unless it belongs to the caller. */
  value: z.string(),
  verified: z.boolean(),
  isPrimary: z.boolean(),
});
export type UserIdentifierDto = z.infer<typeof UserIdentifierDtoSchema>;

export const MembershipSummarySchema = z.object({
  organizationId: z.string(),
  organizationName: z.string(),
  roleCode: z.string(),
  permissions: z.array(z.string()),
});
export type MembershipSummary = z.infer<typeof MembershipSummarySchema>;

export const MeSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  countryCode: z.string().nullable(),
  timeZone: z.string(),
  locale: z.string(),
  preferredCurrency: z.string().nullable(),
  identifiers: z.array(UserIdentifierDtoSchema),
  memberships: z.array(MembershipSummarySchema),
  pendingPolicyAcceptances: z
    .array(z.object({ code: z.string(), version: z.number().int() }))
    .default([]),
});
export type Me = z.infer<typeof MeSchema>;

export const UpdateMeRequestSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  countryCode: CountryCodeSchema.optional(),
  timeZone: z.string().max(64).optional(),
  locale: z.string().max(16).optional(),
  preferredCurrency: CurrencyCodeSchema.optional(),
});
export type UpdateMeRequest = z.infer<typeof UpdateMeRequestSchema>;
