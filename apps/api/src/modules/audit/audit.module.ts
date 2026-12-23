import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditService } from './audit.service';
import { PhiAccessInterceptor, PhiAccessService } from './phi-access';

/** Append-only AuditLog writer used by every module (before/after, requestId, ip) + PHI access log. */
@Global()
@Module({
  providers: [
    AuditService,
    PhiAccessService,
    { provide: APP_INTERCEPTOR, useClass: PhiAccessInterceptor },
  ],
  exports: [AuditService, PhiAccessService],
})
export class AuditModule {}
