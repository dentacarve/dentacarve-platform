import { z } from 'zod';

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded', 'down']),
  version: z.string(),
  time: z.string().datetime(),
  uptimeSeconds: z.number(),
  checks: z.record(
    z.object({
      status: z.enum(['ok', 'down']),
      latencyMs: z.number().optional(),
      error: z.string().optional(),
    }),
  ),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
