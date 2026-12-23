/** Config centre v1 (admin) contracts. */
import { z } from 'zod';
import { APP_LOCALES } from '../i18n';
import { PaginationQuerySchema } from '../api';
import { ScopeTypeSchema } from '../enums';

export const SettingOverrideDtoSchema = z.object({
  scopeType: ScopeTypeSchema,
  scopeId: z.string(),
  value: z.unknown(),
  version: z.number().int(),
  updatedById: z.string().nullable(),
  updatedAt: z.string().datetime(),
});
export type SettingOverrideDto = z.infer<typeof SettingOverrideDtoSchema>;

export const SettingDtoSchema = z.object({
  key: z.string(),
  description: z.string(),
  scopes: z.array(ScopeTypeSchema),
  sensitive: z.boolean(),
  default: z.unknown(),
  /** Effective value for the requested scope context (or global). */
  effective: z.unknown(),
  overrides: z.array(SettingOverrideDtoSchema),
  /** JSON Schema of the value, for admin form rendering. */
  jsonSchema: z.record(z.unknown()),
});
export type SettingDto = z.infer<typeof SettingDtoSchema>;

export const SettingsQuerySchema = z.object({
  scopeType: ScopeTypeSchema.optional(),
  scopeId: z.string().optional(),
});
export type SettingsQuery = z.infer<typeof SettingsQuerySchema>;

/** PUT /v1/admin/settings/:key — value validated by the registry's zod schema. */
export const PutSettingRequestSchema = z.object({
  scopeType: ScopeTypeSchema.default('GLOBAL'),
  /** '*' for GLOBAL (default); country code / plan code / org id / role code / user id otherwise. */
  scopeId: z.string().default('*'),
  value: z.unknown(),
  reason: z.string().max(500).optional(),
});
export type PutSettingRequest = z.infer<typeof PutSettingRequestSchema>;

/** DELETE /v1/admin/settings/:key. The body is optional. */
export const ResetSettingRequestSchema = z
  .object({
    /** Why; kept in the audit log. */
    reason: z.string().trim().max(500).optional(),
  })
  .default({});
export type ResetSettingRequest = z.infer<typeof ResetSettingRequestSchema>;

export const ModuleDtoSchema = z.object({
  code: z.string(),
  name: z.string(),
  enabled: z.boolean(),
  core: z.boolean(),
  phase: z.string().nullable(),
  dependsOn: z.array(z.string()),
  permissions: z.array(z.string()),
  updatedAt: z.string().datetime(),
});
export type ModuleDto = z.infer<typeof ModuleDtoSchema>;

export const ToggleModuleRequestSchema = z.object({
  enabled: z.boolean(),
  reason: z.string().max(500).optional(),
});
export type ToggleModuleRequest = z.infer<typeof ToggleModuleRequestSchema>;

export const AuditLogDtoSchema = z.object({
  id: z.string(),
  actorUserId: z.string().nullable(),
  actorType: z.string(),
  onBehalfOfOrgId: z.string().nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  before: z.unknown().nullable(),
  after: z.unknown().nullable(),
  reason: z.string().nullable(),
  requestId: z.string().nullable(),
  ip: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type AuditLogDto = z.infer<typeof AuditLogDtoSchema>;

export const AuditLogQuerySchema = PaginationQuerySchema.extend({
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  actorUserId: z.string().optional(),
  action: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
export type AuditLogQuery = z.infer<typeof AuditLogQuerySchema>;

/** One row per event × channel × language (en, ar, fr, ru). defaultSubject/defaultBody are the built-in text in that language. */
export const NotificationTemplateDtoSchema = z.object({
  eventCode: z.string(),
  channel: z.string(),
  locale: z.string(),
  description: z.string(),
  variables: z.array(z.string()),
  defaultSubject: z.string().nullable(),
  defaultBody: z.string(),
  override: z
    .object({
      subject: z.string().nullable(),
      body: z.string(),
      active: z.boolean(),
      version: z.number().int(),
      updatedAt: z.string().datetime(),
    })
    .nullable(),
});
export type NotificationTemplateDto = z.infer<typeof NotificationTemplateDtoSchema>;

export const PutNotificationTemplateRequestSchema = z.object({
  channel: z.enum(['IN_APP', 'PUSH', 'EMAIL']),
  /** Which language version to override (en | ar | fr | ru). */
  locale: z.enum(APP_LOCALES).default('en'),
  subject: z.string().max(200).optional(),
  body: z.string().min(1).max(4000),
  /** false = this event/channel is switched off. */
  active: z.boolean().default(true),
  /** Why; kept in the audit log. */
  reason: z.string().trim().max(500).optional(),
});
export type PutNotificationTemplateRequest = z.infer<typeof PutNotificationTemplateRequestSchema>;
