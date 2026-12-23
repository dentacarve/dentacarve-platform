import { z } from 'zod';
import { IdentifierTypeSchema } from '../enums';
import { CurrencyCodeSchema } from '../money';
import { CountryCodeSchema } from '../phone';

export const OrganizationSchema = z.object({
  id: z.string(),
  /** References a reference-list item (clinic, lab, individual, other) — data, not an enum. */
  typeCode: z.string(),
  displayName: z.string(),
  legalName: z.string().nullable(),
  countryCode: z.string(),
  billingCurrency: z.string(),
  taxId: z.string().nullable(),
  status: z.string(),
  preferences: z.record(z.unknown()).default({}),
  createdAt: z.string().datetime(),
});
export type Organization = z.infer<typeof OrganizationSchema>;

export const CreateOrganizationRequestSchema = z.object({
  typeCode: z.string().min(1),
  displayName: z.string().trim().min(1).max(160),
  legalName: z.string().trim().max(200).optional(),
  countryCode: CountryCodeSchema,
  billingCurrency: CurrencyCodeSchema,
  taxId: z.string().trim().max(64).optional(),
  address: z
    .object({
      line1: z.string().max(200),
      line2: z.string().max(200).optional(),
      city: z.string().max(100),
      region: z.string().max(100).optional(),
      postalCode: z.string().max(20).optional(),
    })
    .optional(),
});
export type CreateOrganizationRequest = z.infer<typeof CreateOrganizationRequestSchema>;

export const UpdateOrganizationRequestSchema = CreateOrganizationRequestSchema.pick({
  displayName: true,
  legalName: true,
  taxId: true,
  address: true,
})
  .partial()
  .extend({ preferences: z.record(z.unknown()).optional() });
export type UpdateOrganizationRequest = z.infer<typeof UpdateOrganizationRequestSchema>;

export const MemberDtoSchema = z.object({
  userId: z.string(),
  name: z.string().nullable(),
  /** Masked phone/email of the member. */
  identifiers: z.array(z.object({ type: IdentifierTypeSchema, value: z.string() })),
  roleCode: z.string(),
  roleName: z.string(),
  status: z.string(),
  joinedAt: z.string().datetime().nullable(),
});
export type MemberDto = z.infer<typeof MemberDtoSchema>;

export const InvitationDtoSchema = z.object({
  id: z.string(),
  identifierType: IdentifierTypeSchema,
  /** Masked. */
  identifier: z.string(),
  roleCode: z.string(),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});
export type InvitationDto = z.infer<typeof InvitationDtoSchema>;

export const MembersResponseSchema = z.object({
  members: z.array(MemberDtoSchema),
  invitations: z.array(InvitationDtoSchema),
});
export type MembersResponse = z.infer<typeof MembersResponseSchema>;

/** POST /v1/orgs/:orgId/invitations — existing accounts are linked at once; others join on first OTP login. */
export const InviteMemberRequestSchema = z.object({
  type: IdentifierTypeSchema.optional(),
  identifier: z.string().min(3).max(254),
  countryCode: CountryCodeSchema.optional(),
  roleCode: z.string().min(1),
});
export type InviteMemberRequest = z.infer<typeof InviteMemberRequestSchema>;

export const InviteMemberResponseSchema = z.object({
  /** LINKED = existing account added now; INVITED = pending until they sign up. */
  result: z.enum(['LINKED', 'INVITED']),
  member: MemberDtoSchema.optional(),
  invitation: InvitationDtoSchema.optional(),
});
export type InviteMemberResponse = z.infer<typeof InviteMemberResponseSchema>;

export const UpdateMemberRequestSchema = z.object({ roleCode: z.string().min(1) });
export type UpdateMemberRequest = z.infer<typeof UpdateMemberRequestSchema>;

export const RoleDtoSchema = z.object({
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  scope: z.string(),
  permissions: z.array(z.string()),
});
export type RoleDto = z.infer<typeof RoleDtoSchema>;

export const ReferenceItemDtoSchema = z.object({
  code: z.string(),
  label: z.string(),
  sortOrder: z.number().int(),
});
export type ReferenceItemDto = z.infer<typeof ReferenceItemDtoSchema>;

/** Header carrying the active organisation; validated against the caller's membership. */
export const ORG_ID_HEADER = 'x-org-id';
