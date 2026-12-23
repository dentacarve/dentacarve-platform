/**
 * Append-only audit log writer (FR-214..FR-216). Every auth event, config
 * change, case transition, file access and payment goes through here. The
 * table itself rejects UPDATE/DELETE (trigger in migration *_phase1_core).
 * Pass a transaction client to make the audit row atomic with the change.
 */
import { Inject, Injectable } from '@nestjs/common';
import { type Prisma } from '@prisma/client';
import { logger } from '../../common/logger';
import { currentContext } from '../../common/request-context';
import { PRISMA, type Db } from '../../db/prisma.module';

export interface AuditInput {
  action: string;
  entityType: string;
  entityId?: string | null;
  actorUserId?: string | null;
  actorType?: 'USER' | 'SYSTEM' | 'SERVICE';
  onBehalfOfOrgId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
}

/** Keys never written to the audit log (secrets / OTP material). */
const SECRET_KEYS = /^(code|codeHash|token|tokenHash|refreshToken|accessToken|secret|password)$/i;

export function scrub(v: unknown, depth = 0): unknown {
  if (v === null || v === undefined || depth > 6) return v ?? null;
  if (typeof v === 'bigint') return v.toString();
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map((x) => scrub(x, depth + 1));
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      out[k] = SECRET_KEYS.test(k) ? '[redacted]' : scrub(val, depth + 1);
    }
    return out;
  }
  return v;
}

type Writer = Pick<Prisma.TransactionClient, 'auditLog'>;

@Injectable()
export class AuditService {
  constructor(@Inject(PRISMA) private readonly prisma: Db) {}

  async record(input: AuditInput, tx?: Writer): Promise<void> {
    const ctx = currentContext();
    const data: Prisma.AuditLogCreateInput = {
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      actorUserId: input.actorUserId ?? ctx?.userId ?? null,
      actorType: input.actorType ?? (input.actorUserId || ctx?.userId ? 'USER' : 'SYSTEM'),
      onBehalfOfOrgId: input.onBehalfOfOrgId ?? null,
      before:
        input.before === undefined ? undefined : (scrub(input.before) as Prisma.InputJsonValue),
      after: input.after === undefined ? undefined : (scrub(input.after) as Prisma.InputJsonValue),
      reason: input.reason ?? null,
      requestId: ctx?.requestId ?? null,
      ip: ctx?.ip ?? null,
    };
    if (tx) {
      await tx.auditLog.create({ data });
      return;
    }
    try {
      await this.prisma.auditLog.create({ data });
    } catch (e) {
      // Outside a transaction an audit failure must not break the user action,
      // but it must be loud.
      logger().event(
        'error',
        'audit write failed',
        { action: input.action, error: (e as Error).message },
        'Audit',
      );
    }
  }
}
