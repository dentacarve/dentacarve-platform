/**
 * Data-subject rights (GDPR Art. 15/17/20, India DPDP s.11-12) and the App
 * Store / Play in-app account deletion rule.
 *
 * Deletion (ported from the earlier app actions/account.ts softDeleteAccount, improved):
 * the request is scheduled after `privacy.deletionGraceDays` (cancellable),
 * then the hourly cron anonymises the user IN PLACE — identifiers removed,
 * PII scrubbed, sessions revoked, push tokens / inbox / exports deleted —
 * while records the law makes us keep stay: invoices (with the
 * organisation's buyer snapshot), payments, cases (pseudonymous user id),
 * audit + PHI-access logs, consent history. the earlier app hard-deleted sessions and set
 * fields to null immediately with no grace period and no ownership check.
 *
 * Export: async job builds a ZIP (profile, identifiers, sessions, consents,
 * organisations, case metadata, file list, payments, invoices, inbox) into
 * private storage; the API hands out a short-lived signed link.
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  type AccountDeletionPolicy,
  type ConsentKind,
  type ConsentsResponse,
  type CreateDeletionRequest,
  type DataExportDto,
  type DeletionBlocker,
  type DeletionRequestDto,
  type DeletionStatus,
  type RecordConsentsRequest,
} from '@dd/shared';
import { type DataExport, type DeletionRequest, Prisma } from '@prisma/client';
import { AppError } from '../../common/app-error';
import { logger } from '../../common/logger';
import { currentContext } from '../../common/request-context';
import { buildZip } from '../../common/zip';
import { PRISMA, type Db } from '../../db/prisma.module';
import { FieldCryptoService, PATIENT_REF_FIELD } from '../../infra/crypto/field-crypto';
import { JOB_QUEUE, type JobQueue, PermanentJobError } from '../../infra/jobs/job-queue';
import { JobRunner } from '../../infra/jobs/job-runner';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import { STORAGE, type Storage } from '../../infra/storage/storage';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import { CronService } from '../internal/cron.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AccessService } from '../orgs/access.service';

export const EXPORT_JOB = 'privacy.export';
/** Case statuses that do not count as "active" for the last-owner rule. */
const INACTIVE_CASE_STATUSES = ['DRAFT', 'COMPLETED', 'CANCELLED', 'CLOSED'];
const BATCH = 50;

const iso = (d: Date | null | undefined) => d?.toISOString() ?? null;

@Injectable()
export class PrivacyService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
    private readonly runner: JobRunner,
    private readonly cron: CronService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly access: AccessService,
    private readonly crypto: FieldCryptoService,
  ) {}

  onModuleInit(): void {
    this.runner.register<{ exportId: string }>(EXPORT_JOB, (p) => this.buildExport(p.exportId));
    this.cron.register('privacy.deletions', async () => this.executeDueDeletions());
    this.cron.register('privacy.encrypt-backfill', async () => this.encryptBackfill());
  }

  // ── Deletion ────────────────────────────────────────────────────────

  private dto(r: DeletionRequest): DeletionRequestDto {
    return {
      id: r.id,
      status: r.status as DeletionRequestDto['status'],
      reason: r.reason,
      requestedAt: r.requestedAt.toISOString(),
      scheduledFor: r.scheduledFor.toISOString(),
      cancelledAt: iso(r.cancelledAt),
      completedAt: iso(r.completedAt),
      error: r.error,
    };
  }

  /** Public facts for the account-deletion page (GLOBAL settings, no user context). */
  async publicDeletionPolicy(): Promise<AccountDeletionPolicy> {
    const [graceDays, outputsDays, caseFilesDays, branding] = await Promise.all([
      this.settings.get('privacy.deletionGraceDays'),
      this.settings.get('retention.outputsDays'),
      this.settings.get('retention.caseFilesDays'),
      this.settings.get('branding'),
    ]);
    return { graceDays, outputsDays, caseFilesDays, supportEmail: branding.supportEmail ?? null };
  }

  private async graceDays(userId: string): Promise<number> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { countryCode: true },
    });
    return this.settings.get('privacy.deletionGraceDays', {
      COUNTRY: u?.countryCode ?? undefined,
    });
  }

  /** Organisations where the user is the last active owner and leaving would strand people or cases. */
  async blockers(userId: string): Promise<DeletionBlocker[]> {
    const owned = await this.prisma.membership.findMany({
      where: {
        userId,
        status: 'ACTIVE',
        role: { code: 'ORG_OWNER' },
        organization: { deletedAt: null, isInternal: false },
      },
      select: { organizationId: true, organization: { select: { displayName: true } } },
    });
    const out: DeletionBlocker[] = [];
    for (const m of owned) {
      const orgId = m.organizationId;
      const [owners, others, activeCases] = await Promise.all([
        this.prisma.membership.count({
          where: {
            organizationId: orgId,
            status: 'ACTIVE',
            role: { code: 'ORG_OWNER' },
            userId: { not: userId },
          },
        }),
        this.prisma.membership.count({
          where: { organizationId: orgId, status: 'ACTIVE', userId: { not: userId } },
        }),
        this.prisma.case.count({
          where: { organizationId: orgId, status: { notIn: INACTIVE_CASE_STATUSES } },
        }),
      ]);
      if (owners > 0) continue;
      if (activeCases > 0 || others > 0)
        out.push({
          organizationId: orgId,
          organizationName: m.organization.displayName,
          activeCases,
          otherMembers: others,
        });
    }
    return out;
  }

  async deletionStatus(userId: string): Promise<DeletionStatus> {
    const [r, graceDays, blockers] = await Promise.all([
      this.prisma.deletionRequest.findFirst({
        where: { userId },
        orderBy: [{ requestedAt: 'desc' }],
      }),
      this.graceDays(userId),
      this.blockers(userId),
    ]);
    return { request: r ? this.dto(r) : null, graceDays, blockers };
  }

  private async transferOwnership(
    userId: string,
    transfers: NonNullable<CreateDeletionRequest['transfers']>,
  ): Promise<void> {
    const ownerRole = await this.prisma.role.findUniqueOrThrow({ where: { code: 'ORG_OWNER' } });
    for (const t of transfers) {
      const [mine, target] = await Promise.all([
        this.prisma.membership.findUnique({
          where: { userId_organizationId: { userId, organizationId: t.organizationId } },
          select: { status: true, roleId: true },
        }),
        this.prisma.membership.findUnique({
          where: {
            userId_organizationId: { userId: t.toUserId, organizationId: t.organizationId },
          },
          select: { id: true, status: true, roleId: true },
        }),
      ]);
      if (!mine || mine.status !== 'ACTIVE' || mine.roleId !== ownerRole.id)
        throw new AppError('FORBIDDEN', 'You can only transfer organisations you own');
      if (!target || target.status !== 'ACTIVE' || t.toUserId === userId)
        throw new AppError(
          'UNPROCESSABLE',
          'The new owner must be another active member of the organisation',
        );
      if (target.roleId === ownerRole.id) continue;
      await this.prisma.membership.update({
        where: { id: target.id },
        data: { roleId: ownerRole.id },
      });
      await this.audit.record({
        action: 'org.ownership.transferred',
        entityType: 'Organization',
        entityId: t.organizationId,
        actorUserId: userId,
        onBehalfOfOrgId: t.organizationId,
        after: { newOwnerUserId: t.toUserId },
        reason: 'account deletion request',
      });
    }
  }

  async requestDeletion(userId: string, body: CreateDeletionRequest): Promise<DeletionStatus> {
    const open = await this.prisma.deletionRequest.findFirst({
      where: { userId, status: 'REQUESTED' },
    });
    if (open) return this.deletionStatus(userId);
    if (body.transfers?.length) await this.transferOwnership(userId, body.transfers);
    const blockers = await this.blockers(userId);
    if (blockers.some((b) => b.activeCases > 0 || b.otherMembers > 0))
      throw new AppError(
        'CONFLICT',
        'You are the last owner of an organisation that still has members or active cases. Transfer ownership first.',
        { code: 'LAST_OWNER', blockers },
      );
    const days = await this.graceDays(userId);
    const scheduledFor = new Date(Date.now() + days * 86_400_000);
    let r: DeletionRequest;
    try {
      r = await this.prisma.deletionRequest.create({
        data: { userId, reason: body.reason ?? null, scheduledFor },
      });
    } catch (e) {
      // Partial unique index: a concurrent request won.
      if ((e as { code?: string }).code === 'P2002') return this.deletionStatus(userId);
      throw e;
    }
    await this.audit.record({
      action: 'user.deletion.requested',
      entityType: 'User',
      entityId: userId,
      actorUserId: userId,
      after: { deletionRequestId: r.id, scheduledFor: scheduledFor.toISOString(), graceDays: days },
      reason: body.reason ?? null,
    });
    await this.notifications.notifyUsers([userId], 'ACCOUNT_DELETION_SCHEDULED', {
      scheduledFor: scheduledFor.toISOString().slice(0, 10),
    });
    return this.deletionStatus(userId);
  }

  async cancelDeletion(userId: string): Promise<DeletionStatus> {
    const r = await this.prisma.deletionRequest.findFirst({
      where: { userId, status: 'REQUESTED' },
    });
    if (!r) throw new AppError('NOT_FOUND', 'There is no pending deletion request');
    const done = await this.prisma.deletionRequest.updateMany({
      where: { id: r.id, status: 'REQUESTED' },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });
    if (done.count === 1) {
      await this.audit.record({
        action: 'user.deletion.cancelled',
        entityType: 'User',
        entityId: userId,
        actorUserId: userId,
        after: { deletionRequestId: r.id },
      });
      await this.notifications.notifyUsers([userId], 'ACCOUNT_DELETION_CANCELLED', {});
    }
    return this.deletionStatus(userId);
  }

  /** Cron: anonymise users whose grace period has passed. */
  async executeDueDeletions(now = new Date()): Promise<{ completed: number; blocked: number }> {
    const due = await this.prisma.deletionRequest.findMany({
      where: { status: 'REQUESTED', scheduledFor: { lte: now } },
      orderBy: { scheduledFor: 'asc' },
      take: BATCH,
    });
    let completed = 0;
    let blocked = 0;
    for (const r of due) {
      const blockers = await this.blockers(r.userId);
      if (blockers.length > 0) {
        const msg = `You are the last owner of ${blockers.map((b) => b.organizationName).join(', ')}.`;
        await this.prisma.deletionRequest.update({
          where: { id: r.id },
          data: { status: 'BLOCKED', error: msg },
        });
        await this.notifications.notifyUsers([r.userId], 'ACCOUNT_DELETION_BLOCKED', {
          reason: msg,
        });
        blocked++;
        continue;
      }
      try {
        await this.anonymise(r.userId, r.id);
        completed++;
      } catch (e) {
        logger().event(
          'error',
          'account anonymisation failed',
          { deletionRequestId: r.id, error: (e as Error).message },
          'Privacy',
        );
      }
    }
    return { completed, blocked };
  }

  /**
   * Anonymise in place. Kept (legal / financial / evidence): Case, CaseFile
   * metadata, Payment, Invoice (organisation buyer snapshot), CreditLedger,
   * AuditLog, PhiAccessLog, ConsentRecord, DesignerEarning.
   */
  async anonymise(userId: string, deletionRequestId?: string): Promise<void> {
    const now = new Date();
    const idents = await this.prisma.userIdentifier.findMany({
      where: { userId },
      select: { type: true, value: true },
    });
    const exports = await this.prisma.dataExport.findMany({
      where: { userId, storageKey: { not: null } },
      select: { storageKey: true },
    });
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          name: 'Deleted user',
          professional: Prisma.DbNull,
          notificationPrefs: Prisma.DbNull,
          preferredCurrency: null,
          timeZone: 'UTC',
          locale: 'en',
          status: 'DELETED',
          deletedAt: now,
        },
      });
      for (const i of idents) {
        await tx.otpChallenge.deleteMany({
          where: { identifierType: i.type, identifierValue: i.value },
        });
        await tx.invitation.deleteMany({
          where: { identifierType: i.type, identifierValue: i.value, acceptedAt: null },
        });
      }
      await tx.userIdentifier.deleteMany({ where: { userId } });
      await tx.refreshToken.updateMany({
        where: { session: { userId }, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'ACCOUNT_DELETED' },
      });
      await tx.session.updateMany({
        where: { userId },
        data: { ip: null, userAgent: null, deviceName: null, deviceId: null },
      });
      await tx.pushDevice.deleteMany({ where: { userId } });
      await tx.notification.deleteMany({ where: { userId } });
      // Event layer: analytics keeps aggregate counts but forgets who (and where they came from).
      await tx.analyticsEvent.updateMany({ where: { userId }, data: { userId: null } });
      await tx.analyticsSession.updateMany({
        where: { userId },
        data: { userId: null, gclid: null, fbclid: null, msclkid: null, liFatId: null },
      });
      await tx.marketingAttribution.deleteMany({ where: { userId } });
      await tx.membership.updateMany({
        where: { userId, status: { not: 'REMOVED' } },
        data: { status: 'REMOVED' },
      });
      await tx.designerProfile.updateMany({ where: { userId }, data: { active: false } });
      await tx.dataExport.updateMany({
        where: { userId },
        data: { status: 'EXPIRED', storageKey: null },
      });
      if (deletionRequestId)
        await tx.deletionRequest.update({
          where: { id: deletionRequestId },
          data: { status: 'COMPLETED', completedAt: now, reason: null },
        });
      // Organisations left with no active member and no active case: soft-delete (invoices stay).
      const orgs = await tx.membership.findMany({
        where: { userId, organization: { deletedAt: null, isInternal: false } },
        select: { organizationId: true },
      });
      for (const { organizationId } of orgs) {
        const left = await tx.membership.count({ where: { organizationId, status: 'ACTIVE' } });
        if (left === 0)
          await tx.organization.update({
            where: { id: organizationId },
            data: { deletedAt: now, status: 'SUSPENDED' },
          });
      }
      await this.audit.record(
        {
          action: 'user.anonymised',
          entityType: 'User',
          entityId: userId,
          actorType: 'SYSTEM',
          actorUserId: null,
          // Keyed hashes only: lets us answer "was this phone/email ever a customer?" without keeping it.
          after: {
            deletionRequestId: deletionRequestId ?? null,
            identifierHashes: idents.map((i) => this.crypto.blindIndex(i.value, `id:${i.type}`)),
          },
        },
        tx,
      );
    });
    for (const e of exports) await this.storage.delete(e.storageKey!).catch(() => undefined);
  }

  // ── Export ──────────────────────────────────────────────────────────

  private async exportDto(e: DataExport): Promise<DataExportDto> {
    let downloadUrl: string | null = null;
    if (e.status === 'READY' && e.storageKey && e.expiresAt && e.expiresAt > new Date()) {
      const { linkMinutes } = await this.settings.get('privacy.exports');
      downloadUrl = await this.storage.presignGet({
        key: e.storageKey,
        expiresInSeconds: linkMinutes * 60,
        downloadFileName: `dentacarve-data-${e.createdAt.toISOString().slice(0, 10)}.zip`,
      });
    }
    return {
      id: e.id,
      status: e.status as DataExportDto['status'],
      createdAt: e.createdAt.toISOString(),
      completedAt: iso(e.completedAt),
      expiresAt: iso(e.expiresAt),
      sizeBytes: e.sizeBytes === null ? null : Number(e.sizeBytes),
      downloadUrl,
      error: e.error,
    };
  }

  async requestExport(userId: string): Promise<DataExportDto> {
    const { maxPerDay } = await this.settings.get('privacy.exports');
    const recent = await this.prisma.dataExport.count({
      where: { userId, createdAt: { gte: new Date(Date.now() - 86_400_000) } },
    });
    const open = await this.prisma.dataExport.findFirst({
      where: { userId, status: 'QUEUED' },
      orderBy: { createdAt: 'desc' },
    });
    if (open) return this.exportDto(open);
    if (recent >= maxPerDay)
      throw new AppError(
        'RATE_LIMITED',
        `You can request ${maxPerDay} exports a day. Try again tomorrow.`,
        undefined,
        3600,
      );
    const e = await this.prisma.dataExport.create({ data: { userId } });
    await this.queue.enqueue(
      EXPORT_JOB,
      { exportId: e.id },
      { dedupeKey: `export:${e.id}`, maxAttempts: 3 },
    );
    await this.scheduler.wake({
      at: new Date(),
      types: [EXPORT_JOB],
      reason: 'privacy.export',
      dedupeId: `export-${e.id}`,
    });
    await this.audit.record({
      action: 'user.export.requested',
      entityType: 'User',
      entityId: userId,
      actorUserId: userId,
      after: { exportId: e.id },
    });
    return this.exportDto(e);
  }

  async exportStatus(userId: string, id?: string): Promise<DataExportDto | null> {
    const e = await this.prisma.dataExport.findFirst({
      where: { userId, ...(id ? { id } : {}) },
      orderBy: { createdAt: 'desc' },
    });
    if (!e) {
      if (id) throw new AppError('NOT_FOUND', 'Export not found');
      return null;
    }
    return this.exportDto(e);
  }

  /** Job body: collect the user's data and write the ZIP. */
  async buildExport(exportId: string): Promise<{ sizeBytes: number }> {
    const e = await this.prisma.dataExport.findUnique({ where: { id: exportId } });
    if (!e) throw new PermanentJobError(`export ${exportId} not found`);
    if (e.status !== 'QUEUED') return { sizeBytes: Number(e.sizeBytes ?? 0) };
    const userId = e.userId;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        identifiers: { select: { type: true, value: true, verifiedAt: true, isPrimary: true } },
        sessions: {
          select: {
            platform: true,
            deviceName: true,
            appVersion: true,
            ip: true,
            createdAt: true,
            lastSeenAt: true,
            revokedAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 200,
        },
      },
    });
    if (!user || user.deletedAt) {
      await this.prisma.dataExport.update({
        where: { id: exportId },
        data: { status: 'FAILED', error: 'Account no longer exists' },
      });
      return { sizeBytes: 0 };
    }
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      include: {
        role: { select: { code: true, name: true } },
        organization: {
          select: {
            id: true,
            displayName: true,
            legalName: true,
            typeCode: true,
            countryCode: true,
            billingCurrency: true,
            taxId: true,
            address: true,
            createdAt: true,
          },
        },
      },
    });
    const caseOrgs: string[] = [];
    const moneyOrgs: string[] = [];
    for (const m of memberships) {
      if (m.status !== 'ACTIVE') continue;
      const a = await this.access.forOrg(userId, m.organizationId);
      if (a.permissions.has('case.view')) caseOrgs.push(m.organizationId);
      if (a.permissions.has('payment.view') || a.permissions.has('payment.pay'))
        moneyOrgs.push(m.organizationId);
    }
    const cases = await this.prisma.case.findMany({
      where: {
        OR: [
          { organizationId: { in: caseOrgs } },
          { createdById: userId },
          { prescriberUserId: userId },
        ],
      },
      select: {
        id: true,
        reference: true,
        organizationId: true,
        status: true,
        intakeChannel: true,
        amountMinor: true,
        currency: true,
        submittedAt: true,
        approvedAt: true,
        paidAt: true,
        completedAt: true,
        cancelledAt: true,
        createdAt: true,
        createdById: true,
        caseType: { select: { code: true, name: true } },
        tier: { select: { code: true, name: true } },
        teeth: { select: { fdi: true, role: true } },
      },
      orderBy: { createdAt: 'asc' },
      take: 10_000,
    });
    const files = await this.prisma.caseFile.findMany({
      where: { caseId: { in: cases.map((c) => c.id) }, deletedAt: null },
      select: {
        id: true,
        caseId: true,
        kind: true,
        displayName: true,
        contentType: true,
        sizeBytes: true,
        sha256: true,
        uploadStatus: true,
        uploadedById: true,
        createdAt: true,
      },
      take: 50_000,
    });
    const [payments, invoices, consents, notifications] = await Promise.all([
      this.prisma.payment.findMany({
        where: { organizationId: { in: moneyOrgs } },
        select: {
          id: true,
          organizationId: true,
          provider: true,
          method: true,
          amountMinor: true,
          currency: true,
          status: true,
          purpose: true,
          createdAt: true,
          confirmedAt: true,
        },
        take: 10_000,
      }),
      this.prisma.invoice.findMany({
        where: { organizationId: { in: moneyOrgs } },
        select: {
          id: true,
          number: true,
          organizationId: true,
          kind: true,
          status: true,
          currency: true,
          subtotalMinor: true,
          taxMinor: true,
          totalMinor: true,
          issuedAt: true,
          paidAt: true,
          buyer: true,
        },
        take: 10_000,
      }),
      this.prisma.consentRecord.findMany({
        where: { userId },
        select: { kind: true, version: true, granted: true, source: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.notification.findMany({
        where: { userId },
        select: { eventCode: true, title: true, body: true, createdAt: true, readAt: true },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      }),
    ]);
    const json = (v: unknown) =>
      JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? Number(x) : x), 2);
    const zip = buildZip([
      {
        name: 'README.txt',
        data: [
          'DentaCarve personal data export',
          `Generated: ${new Date().toISOString()}`,
          '',
          'profile.json        your account, phone/email, sign-in sessions',
          'consents.json       terms / privacy / marketing choices you made',
          'organisations.json  clinics/labs you belong to and your role',
          'cases.json          case metadata for your organisations (patient references and',
          "                    clinical Rx notes are left out: they are your patients' data,",
          '                    available in the app to authorised members)',
          'files.json          list of case files (names, sizes, checksums — not the scans)',
          'payments.json       payments of organisations whose billing you can see',
          'invoices.json       invoices of those organisations',
          'notifications.json  your in-app inbox',
        ].join('\n'),
      },
      {
        name: 'profile.json',
        data: json({
          id: user.id,
          name: user.name,
          countryCode: user.countryCode,
          timeZone: user.timeZone,
          locale: user.locale,
          preferredCurrency: user.preferredCurrency,
          professional: user.professional,
          notificationPrefs: user.notificationPrefs,
          createdAt: user.createdAt,
          identifiers: user.identifiers,
          sessions: user.sessions,
        }),
      },
      { name: 'consents.json', data: json(consents) },
      {
        name: 'organisations.json',
        data: json(
          memberships.map((m) => ({
            organization: m.organization,
            role: m.role,
            status: m.status,
            joinedAt: m.joinedAt,
          })),
        ),
      },
      { name: 'cases.json', data: json(cases) },
      { name: 'files.json', data: json(files) },
      { name: 'payments.json', data: json(payments) },
      { name: 'invoices.json', data: json(invoices) },
      { name: 'notifications.json', data: json(notifications) },
    ]);
    const key = `exports/user/${userId.replace(/[^A-Za-z0-9_-]/g, '')}/${exportId}-${randomUUID().slice(0, 8)}.zip`;
    await this.storage.putObject(key, zip, 'application/zip');
    const { keepDays } = await this.settings.get('privacy.exports');
    const expiresAt = new Date(Date.now() + keepDays * 86_400_000);
    await this.prisma.dataExport.update({
      where: { id: exportId },
      data: {
        status: 'READY',
        storageKey: key,
        sizeBytes: BigInt(zip.length),
        expiresAt,
        completedAt: new Date(),
      },
    });
    await this.notifications.notifyUsers([userId], 'DATA_EXPORT_READY', {
      expiresAt: expiresAt.toISOString().slice(0, 10),
    });
    return { sizeBytes: zip.length };
  }

  // ── Consents ────────────────────────────────────────────────────────

  async consents(userId: string): Promise<ConsentsResponse> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { countryCode: true },
    });
    const required = await this.settings.get('privacy.policyVersions', {
      COUNTRY: u?.countryCode ?? undefined,
    });
    const rows = await this.prisma.consentRecord.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      // The newest record of each kind: many cookie choices must not push out the accepted terms.
      distinct: ['kind'],
    });
    const latest = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (!latest.has(r.kind)) latest.set(r.kind, r);
    const current = [...latest.values()].map((r) => ({
      kind: r.kind as ConsentKind,
      version: r.version,
      granted: r.granted,
      at: r.createdAt.toISOString(),
    }));
    const ok = (kind: string, version: string) => {
      const r = latest.get(kind);
      return Boolean(r?.granted && r.version === version);
    };
    return {
      current,
      required,
      needsAcceptance: !ok('TERMS', required.terms) || !ok('PRIVACY', required.privacy),
    };
  }

  async recordConsents(userId: string, body: RecordConsentsRequest): Promise<ConsentsResponse> {
    const ctx = currentContext();
    for (const c of body.consents)
      if ((c.kind === 'TERMS' || c.kind === 'PRIVACY') && !c.version)
        throw new AppError('VALIDATION_FAILED', `${c.kind} consent needs the policy version`);
    const data: Prisma.ConsentRecordCreateManyInput[] = body.consents.map((c) => ({
      userId,
      kind: c.kind,
      version: c.version ?? null,
      granted: c.granted,
      source: body.source ?? null,
      ip: ctx?.ip ?? null,
      userAgent: ctx?.userAgent?.slice(0, 300) ?? null,
    }));
    await this.prisma.consentRecord.createMany({ data });
    await this.audit.record({
      action: 'user.consents.recorded',
      entityType: 'User',
      entityId: userId,
      actorUserId: userId,
      after: { consents: body.consents, source: body.source ?? null },
    });
    return this.consents(userId);
  }

  // ── PHI column encryption backfill / key rotation ───────────────────

  /** Cron: encrypt legacy plaintext patient references and re-wrap ones under retired keys. */
  async encryptBackfill(limit = 500): Promise<{ updated: number }> {
    const rows = await this.prisma.case.findMany({
      where: {
        patientReference: { not: null },
        NOT: { patientReference: { startsWith: `enc:v1:${this.crypto.activeKid}:` } },
      },
      select: { id: true, patientReference: true },
      take: limit,
    });
    let updated = 0;
    for (const r of rows) {
      const plain = this.crypto.decrypt(r.patientReference!, PATIENT_REF_FIELD);
      await this.prisma.case.update({
        where: { id: r.id },
        data: {
          patientReference: this.crypto.encrypt(plain, PATIENT_REF_FIELD),
          patientReferenceHash: this.crypto.blindIndex(plain, PATIENT_REF_FIELD),
        },
      });
      updated++;
    }
    return { updated };
  }
}
