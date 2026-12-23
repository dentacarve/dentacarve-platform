/**
 * Case workflow definition (configurable state machine). Statuses and
 * transitions are DATA stored in WorkflowDefinition.definition (JSON). The
 * default workflow lives in ./seed/workflow.ts.
 */
import { z } from 'zod';
import { SlaBehaviourSchema } from './enums';

export const StatusCodeSchema = z
  .string()
  .regex(/^[A-Z][A-Z0-9_]{1,48}$/, 'Status codes are UPPER_SNAKE');

export const WorkflowStatusSchema = z.object({
  code: StatusCodeSchema,
  label: z.string().min(1),
  /** Label shown to customers (designers/ops may see more detail). */
  customerLabel: z.string().optional(),
  /** Grouping for dashboards: draft | intake | production | review | payment | done | cancelled */
  category: z.enum(['draft', 'intake', 'production', 'review', 'payment', 'done', 'cancelled']),
  sla: SlaBehaviourSchema,
  terminal: z.boolean().default(false),
  /** Optional step this status belongs to; disabled steps are skipped. */
  step: z.string().optional(),
});
export type WorkflowStatus = z.infer<typeof WorkflowStatusSchema>;

export const WorkflowTransitionSchema = z.object({
  from: StatusCodeSchema,
  to: StatusCodeSchema,
  /** Permission codes allowed to perform it; empty = system only. */
  permissions: z.array(z.string()).default([]),
  /** Performed automatically by the system (jobs, webhooks). */
  system: z.boolean().default(false),
  /** Requires a reason code (e.g. On hold). */
  requiresReason: z.boolean().default(false),
  /** Only valid when this step is enabled. */
  whenStepEnabled: z.string().optional(),
  /** Only valid when this step is disabled (skip path). */
  whenStepDisabled: z.string().optional(),
});
export type WorkflowTransition = z.infer<typeof WorkflowTransitionSchema>;

export const WorkflowStepSchema = z.object({
  code: z.string(),
  label: z.string(),
  enabled: z.boolean(),
  /** Steps that can never be disabled (e.g. payment gate before file release). */
  locked: z.boolean().default(false),
});
export type WorkflowStep = z.infer<typeof WorkflowStepSchema>;

export const WorkflowDefinitionSchema = z
  .object({
    code: z.string(),
    version: z.number().int().positive(),
    name: z.string(),
    initialStatus: StatusCodeSchema,
    statuses: z.array(WorkflowStatusSchema).min(2),
    transitions: z.array(WorkflowTransitionSchema),
    steps: z.array(WorkflowStepSchema).default([]),
  })
  .superRefine((wf, ctx) => {
    const codes = new Set(wf.statuses.map((s) => s.code));
    if (codes.size !== wf.statuses.length)
      ctx.addIssue({ code: 'custom', message: 'Duplicate status codes' });
    if (!codes.has(wf.initialStatus))
      ctx.addIssue({ code: 'custom', message: `Unknown initialStatus ${wf.initialStatus}` });
    wf.transitions.forEach((t, i) => {
      if (!codes.has(t.from))
        ctx.addIssue({
          code: 'custom',
          path: ['transitions', i, 'from'],
          message: `Unknown status ${t.from}`,
        });
      if (!codes.has(t.to))
        ctx.addIssue({
          code: 'custom',
          path: ['transitions', i, 'to'],
          message: `Unknown status ${t.to}`,
        });
    });
  });
export type WorkflowDefinition = z.infer<typeof WorkflowDefinitionSchema>;

function stepEnabled(
  wf: WorkflowDefinition,
  step: string,
  overrides?: Record<string, boolean>,
): boolean {
  if (overrides && step in overrides) return overrides[step]!;
  return wf.steps.find((s) => s.code === step)?.enabled ?? true;
}

/** Transitions available from a status given step toggles (per case type / org overrides). */
export function availableTransitions(
  wf: WorkflowDefinition,
  from: string,
  stepOverrides?: Record<string, boolean>,
): WorkflowTransition[] {
  return wf.transitions.filter(
    (t) =>
      t.from === from &&
      (!t.whenStepEnabled || stepEnabled(wf, t.whenStepEnabled, stepOverrides)) &&
      (!t.whenStepDisabled || !stepEnabled(wf, t.whenStepDisabled, stepOverrides)),
  );
}

/**
 * Designer clarification loop. A designer with a question puts the case on
 * hold (the question goes to the dentist); the dentist's answer, or the
 * designer, puts it back in design with the same designer. Added to every
 * workflow version that has these statuses but lacks the moves, so cases on
 * older versions get it too.
 */
export const CLARIFICATION_TRANSITIONS: WorkflowTransition[] = [
  {
    from: 'IN_DESIGN',
    to: 'ON_HOLD',
    permissions: ['case.design', 'case.assign'],
    system: false,
    requiresReason: true,
  },
  {
    from: 'ON_HOLD',
    to: 'IN_DESIGN',
    permissions: ['case.update', 'case.design', 'case.assign'],
    system: true,
    requiresReason: false,
  },
];

export function withCoreTransitions(wf: WorkflowDefinition): WorkflowDefinition {
  const has = (code: string) => wf.statuses.some((st) => st.code === code);
  const add = CLARIFICATION_TRANSITIONS.filter(
    (t) =>
      has(t.from) && has(t.to) && !wf.transitions.some((x) => x.from === t.from && x.to === t.to),
  );
  return add.length ? { ...wf, transitions: [...wf.transitions, ...add] } : wf;
}

export function canTransition(
  wf: WorkflowDefinition,
  from: string,
  to: string,
  actor: { permissions: readonly string[]; system?: boolean },
  stepOverrides?: Record<string, boolean>,
): boolean {
  return availableTransitions(wf, from, stepOverrides).some(
    (t) =>
      t.to === to &&
      ((actor.system && t.system) || t.permissions.some((p) => actor.permissions.includes(p))),
  );
}

export function statusOf(wf: WorkflowDefinition, code: string): WorkflowStatus | undefined {
  return wf.statuses.find((s) => s.code === code);
}
