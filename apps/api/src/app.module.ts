import { Module } from '@nestjs/common';
import { ThrottleGuard } from './common/throttle';
import { CryptoModule } from './infra/crypto/crypto.module';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from './config/config.module';
import { PrismaModule } from './db/prisma.module';
import { HealthModule } from './health/health.module';
import { EmailModule } from './infra/email/email.module';
import { JobsModule } from './infra/jobs/jobs.module';
import { OtpModule } from './infra/otp/otp.module';
import { PaymentsInfraModule } from './infra/payments/payments-infra.module';
import { PushModule } from './infra/push/push.module';
import { WhatsAppInfraModule } from './infra/whatsapp/whatsapp.module';
import { StorageModule } from './infra/storage/storage.module';
import { AuditModule } from './modules/audit/audit.module';
import { CasesModule } from './modules/cases/cases.module';
import { ConfigCentreModule } from './modules/config-centre/config-centre.module';
import { FilesModule } from './modules/files/files.module';
import { AuthGuard } from './modules/identity/auth.guard';
import { IdentityModule } from './modules/identity/identity.module';
import { MonitoringModule } from './modules/monitoring/monitoring.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrgsModule } from './modules/orgs/orgs.module';
import { PermissionGuard } from './modules/orgs/permission.guard';
import { PaymentsModule } from './modules/payments/payments.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { SchedulerModule } from './infra/scheduler/scheduler.module';
import { BillingCoreModule } from './modules/billing/billing-core.module';
import { BillingModule } from './modules/billing/billing.module';
import { AdminOpsModule } from './modules/admin-ops/admin-ops.module';
import { OtaModule } from './modules/ota/ota.module';
import { PrivacyModule } from './modules/privacy/privacy.module';
import { ReportsModule } from './modules/reports/reports.module'; // Phase 4: reports-infra
import { DesignersModule } from './modules/designers/designers.module';
import { InternalModule } from './modules/internal/internal.module';
import { ProcessingModule, WorkerModule } from './modules/processing/processing.module';
// Phase 4: integrations-ai
import { ScannersModule } from './infra/scanners/scanners.module';
import { ScanAnalysisModule } from './modules/scan-analysis/scan-analysis.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { WhatsAppModule } from './modules/whatsapp/whatsapp.module';
// Event layer
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { ExpensesModule } from './modules/expenses/expenses.module';
import { TrustedDevicesModule } from './modules/trusted-devices/trusted-devices.module';
import { SocialModule } from './modules/social/social.module';
import { ChatModule } from './modules/chat/chat.module'; // Case chat

@Module({
  imports: [
    // Platform
    ConfigModule,
    PrismaModule,
    CryptoModule,
    MonitoringModule,
    JobsModule,
    SchedulerModule,
    WorkerModule,
    StorageModule,
    OtpModule,
    PaymentsInfraModule,
    PushModule,
    EmailModule,
    WhatsAppInfraModule,
    HealthModule,
    // Cross-cutting (global providers)
    AuditModule,
    ConfigCentreModule,
    NotificationsModule,
    OrgsModule,
    InternalModule,
    BillingCoreModule,
    AnalyticsModule,
    // Features
    IdentityModule,
    PricingModule,
    CasesModule,
    FilesModule,
    PaymentsModule,
    ProcessingModule,
    DesignersModule,
    BillingModule,
    AdminOpsModule,
    OtaModule,
    PrivacyModule,
    ReportsModule,
    // Phase 4: integrations-ai
    ScannersModule,
    ScanAnalysisModule,
    IntegrationsModule,
    WhatsAppModule,
    ExpensesModule,
    TrustedDevicesModule,
    SocialModule,
    ChatModule,
  ],
  providers: [
    // Order matters: authenticate first, then authorise.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
    // Rate limits run last so per-user buckets know the caller.
    { provide: APP_GUARD, useClass: ThrottleGuard },
  ],
})
export class AppModule {}
