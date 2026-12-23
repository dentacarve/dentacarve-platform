/** Phase 3: in-house alert rules (FR-194), evaluated hourly at :30. */
import { z } from 'zod';

export const AlertKindSchema = z.enum([
  'ERROR_SPIKE',
  'SLA_BREACH',
  'FAILED_JOBS',
  'WEBHOOK_FAILURES',
  'WORKER_UNREACHABLE',
  'DB_LATENCY',
]);
export type AlertKind = z.infer<typeof AlertKindSchema>;
export const AlertChannelSchema = z.enum(['EMAIL', 'IN_APP']);

export const AlertRuleDtoSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  kind: AlertKindSchema,
  enabled: z.boolean(),
  threshold: z.number().int(),
  windowMinutes: z.number().int(),
  params: z.record(z.unknown()),
  channels: z.array(AlertChannelSchema),
  cooldownMinutes: z.number().int(),
  lastEvaluatedAt: z.string().nullable(),
  lastValue: z.number().int().nullable(),
  lastFiredAt: z.string().nullable(),
});
export type AlertRuleDto = z.infer<typeof AlertRuleDtoSchema>;

/** PUT /v1/admin/alert-rules/:code */
export const UpdateAlertRuleRequestSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  enabled: z.boolean().optional(),
  threshold: z.number().int().min(0).max(1_000_000).optional(),
  windowMinutes: z
    .number()
    .int()
    .min(5)
    .max(7 * 24 * 60)
    .optional(),
  cooldownMinutes: z
    .number()
    .int()
    .min(0)
    .max(7 * 24 * 60)
    .optional(),
  channels: z.array(AlertChannelSchema).max(2).optional(),
  params: z.record(z.unknown()).optional(),
  reason: z.string().max(500).optional(),
});
export type UpdateAlertRuleRequest = z.infer<typeof UpdateAlertRuleRequestSchema>;

export const AlertEventDtoSchema = z.object({
  id: z.string(),
  ruleCode: z.string(),
  kind: AlertKindSchema,
  dedupeKey: z.string(),
  value: z.number().int(),
  message: z.string(),
  channels: z.array(z.string()),
  createdAt: z.string(),
});
export type AlertEventDto = z.infer<typeof AlertEventDtoSchema>;

export const AlertEvaluationSchema = z.object({
  evaluated: z.number().int(),
  fired: z.array(z.object({ code: z.string(), dedupeKey: z.string(), value: z.number().int() })),
  suppressed: z.number().int(),
});
export type AlertEvaluation = z.infer<typeof AlertEvaluationSchema>;
