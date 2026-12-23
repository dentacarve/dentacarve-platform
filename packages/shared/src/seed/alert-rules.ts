/** Default alert rules (FR-194). Seeded once; admins tune thresholds in the config centre. */
import type { AlertKind } from '../schemas/alerts';

export interface AlertRuleSeed {
  code: string;
  name: string;
  kind: AlertKind;
  threshold: number;
  windowMinutes: number;
  cooldownMinutes: number;
  params?: Record<string, unknown>;
}

export const ALERT_RULE_SEEDS: AlertRuleSeed[] = [
  {
    code: 'error-spike',
    name: 'Error spike (per fingerprint)',
    kind: 'ERROR_SPIKE',
    threshold: 25,
    windowMinutes: 60,
    cooldownMinutes: 360,
  },
  {
    code: 'sla-breaches',
    name: 'SLA breaches in the last day',
    kind: 'SLA_BREACH',
    threshold: 1,
    windowMinutes: 24 * 60,
    cooldownMinutes: 24 * 60,
  },
  {
    code: 'failed-jobs',
    name: 'Dead-lettered or failing jobs',
    kind: 'FAILED_JOBS',
    threshold: 1,
    windowMinutes: 60,
    cooldownMinutes: 180,
  },
  {
    code: 'payment-webhook-failures',
    name: 'Payment webhook failures',
    kind: 'WEBHOOK_FAILURES',
    threshold: 1,
    windowMinutes: 60,
    cooldownMinutes: 180,
  },
  {
    code: 'worker-unreachable',
    name: 'Python worker unreachable',
    kind: 'WORKER_UNREACHABLE',
    threshold: 1,
    windowMinutes: 60,
    cooldownMinutes: 180,
  },
  {
    code: 'db-latency',
    name: 'Database round-trip latency (ms)',
    kind: 'DB_LATENCY',
    threshold: 1500,
    windowMinutes: 60,
    cooldownMinutes: 360,
  },
];
