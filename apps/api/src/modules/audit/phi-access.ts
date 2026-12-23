/**
 * PHI access audit (HIPAA §164.312(b), BRD FR-216 / BR-19): every view of a
 * case's patient data, preview or file link is written to the append-only
 * PhiAccessLog. Routes opt in with @PhiAccess(action); the interceptor logs
 * only after the handler succeeded (a 403/404 is not an access).
 */
import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Observable, tap } from 'rxjs';
import { type AuthedRequest, PHI_ACCESS, type PhiAction } from '../../common/auth.decorators';
import { logger } from '../../common/logger';
import { currentContext } from '../../common/request-context';
import { PRISMA, type Db } from '../../db/prisma.module';

@Injectable()
export class PhiAccessService {
  constructor(@Inject(PRISMA) private readonly prisma: Db) {}

  /** Never throws: an audit write failure is logged, not surfaced to the user. */
  async log(e: {
    userId: string;
    organizationId: string;
    caseId: string;
    fileId?: string | null;
    action: PhiAction;
  }): Promise<void> {
    const ctx = currentContext();
    try {
      await this.prisma.phiAccessLog.create({
        data: {
          ...e,
          fileId: e.fileId ?? null,
          ip: ctx?.ip ?? null,
          requestId: ctx?.requestId ?? null,
        },
      });
    } catch (err) {
      logger().event(
        'error',
        'phi access log failed',
        { error: (err as Error).message },
        'PhiAccess',
      );
    }
  }
}

@Injectable()
export class PhiAccessInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly phi: PhiAccessService,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const action = this.reflector.get<PhiAction | undefined>(PHI_ACCESS, ctx.getHandler());
    if (!action) return next.handle();
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    return next.handle().pipe(
      tap({
        next: () => {
          const a = req.access;
          if (!req.auth || !a?.orgId || !a.caseId) return;
          const params = req.params as Record<string, string | undefined>;
          const fileId = action === 'FILE_LINK' ? (params.fileId ?? params.id ?? null) : null;
          void this.phi.log({
            userId: req.auth.userId,
            organizationId: a.orgId,
            caseId: a.caseId,
            fileId,
            action,
          });
        },
      }),
    );
  }
}
