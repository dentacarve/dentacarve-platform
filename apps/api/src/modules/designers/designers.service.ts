/**
 * Designer team (FR-070..FR-079): profiles (skills, capacity, shift, rate
 * card), the production queue sorted by SLA risk, claim / assign / reassign /
 * unassign, and auto-assignment by the configured strategy
 * (designers.assignment: MANUAL | ROUND_ROBIN | SKILL_CAPACITY).
 * Designers only ever see de-identified rows (no patient reference, no price).
 */
import { Inject, Injectable, type OnModuleInit, Optional } from '@nestjs/common';
import { type Case, type DesignerProfile, type Prisma } from '@prisma/client';
import {
  type AssignmentResult,
  type DesignerProfileDto,
  type Paginated,
  type QueueItem,
  type QueueQueryParsed,
  RateCardSchema,
  type UpsertDesignerProfileRequest,
  translateText,
} from '@dd/shared';
import { contentLocale } from '../../common/request-context';
import { AppError } from '../../common/app-error';
import { logger } from '../../common/logger';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { WorkflowService } from '../cases/workflow.service';
import { SettingsService } from '../config-centre/settings.service';
import { CronService } from '../internal/cron.service';
import { NotificationsService } from '../notifications/notifications.service';
import { DESIGNER_ACTIVE_STATUSES, onShift, RISK_ORDER, slaRisk } from './sla';

const STAFF_ROLES = ['DESIGNER', 'FREELANCER', 'QC_REVIEWER'];

type Strategy = 'MANUAL' | 'ROUND_ROBIN' | 'SKILL_CAPACITY';

export interface Candidate {
  userId: string;
  name: string | null;
  profile: DesignerProfile | null;
  active: number;
}

@Injectable()
export class DesignersService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly workflow: WorkflowService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly cron?: CronService,
  ) {}

  onModuleInit(): void {
    this.workflow.onStatus('designers.auto-assign', async (c) => {
      const { strategy } = await this.settings.get('designers.assignment');
      if (strategy === 'MANUAL') return;
      if (c.status === 'READY_FOR_ASSIGNMENT') {
        // A case that was just released goes to someone else (not straight back).
        const released = await this.prisma.assignment.findFirst({
          where: { caseId: c.id, role: 'DESIGNER', endedAt: { not: null } },
          orderBy: { endedAt: 'desc' },
          select: { userId: true },
        });
        await this.autoAssign(c.id, null, new Set(), released ? [released.userId] : []).catch(
          (e: unknown) =>
            logger().event(
              'warn',
              'auto-assign skipped',
              { caseId: c.id, error: (e as Error).message },
              'Designers',
            ),
        );
        return;
      }
      // A designer may have freed capacity: hand waiting cases out.
      // Not awaited: the caller's transition shouldn't wait on other cases.
      if (!DESIGNER_ACTIVE_STATUSES.includes(c.status))
        void this.assignWaiting().catch((e: unknown) =>
          logger().event(
            'warn',
            'assign-waiting failed',
            { error: (e as Error).message },
            'Designers',
          ),
        );
    });
    // Hourly safety net (shift changes, capacity edits, anything missed).
    this.cron?.register('designers.assign-waiting', async () => ({
      assigned: await this.assignWaiting(),
    }));
  }

  private draining: Promise<number> | null = null;

  /**
   * Auto-assign cases waiting in READY_FOR_ASSIGNMENT (most urgent first) while
   * the configured strategy is automatic and someone has the skill + capacity.
   * Returns how many were assigned. Single-flight per process.
   */
  async assignWaiting(limit = 20): Promise<number> {
    if (this.draining) return this.draining;
    this.draining = (async () => {
      const { strategy } = await this.settings.get('designers.assignment');
      if (strategy === 'MANUAL') return 0;
      const waiting = await this.prisma.case.findMany({
        where: { status: 'READY_FOR_ASSIGNMENT', assignedDesignerId: null },
        orderBy: [{ slaDueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
        take: limit,
        select: { id: true },
      });
      let n = 0;
      for (const w of waiting) {
        try {
          await this.autoAssign(w.id, null);
          n++;
        } catch (e) {
          if (e instanceof AppError && e.code === 'UNPROCESSABLE') continue; // nobody for this skill
          logger().event(
            'warn',
            'auto-assign (waiting) skipped',
            { caseId: w.id, error: (e as Error).message },
            'Designers',
          );
        }
      }
      return n;
    })().finally(() => {
      this.draining = null;
    });
    return this.draining;
  }

  // ── designers & capacity ───────────────────────────────────────────

  /** Active platform members whose role has case.design. */
  async designers(): Promise<Candidate[]> {
    const ms = await this.prisma.membership.findMany({
      where: {
        status: 'ACTIVE',
        organization: { isInternal: true },
        role: { active: true, permissions: { some: { permission: { code: 'case.design' } } } },
      },
      select: { userId: true, user: { select: { name: true, designerProfile: true } } },
    });
    const ids = [...new Set(ms.map((m) => m.userId))];
    const counts = await this.activeCounts(ids);
    const seen = new Set<string>();
    return ms
      .filter((m) => (seen.has(m.userId) ? false : (seen.add(m.userId), true)))
      .map((m) => ({
        userId: m.userId,
        name: m.user.name,
        profile: m.user.designerProfile,
        active: counts.get(m.userId) ?? 0,
      }));
  }

  async activeCounts(userIds: string[]): Promise<Map<string, number>> {
    if (!userIds.length) return new Map();
    const rows = await this.prisma.case.groupBy({
      by: ['assignedDesignerId'],
      where: { assignedDesignerId: { in: userIds }, status: { in: DESIGNER_ACTIVE_STATUSES } },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.assignedDesignerId!, r._count._all]));
  }

  /** Who may take this case now (skills, capacity, active, shift). */
  eligible(
    candidates: Candidate[],
    skill: string | null,
    opts: { respectShifts: boolean; at?: Date },
  ): Candidate[] {
    return candidates.filter((d) => {
      const p = d.profile;
      if (p && !p.active) return false;
      if (p?.accessExpiresAt && p.accessExpiresAt < (opts.at ?? new Date())) return false;
      if (skill && p && p.skills.length > 0 && !p.skills.includes(skill)) return false;
      if (d.active >= (p?.maxActiveCases ?? 3)) return false;
      if (opts.respectShifts && p && !onShift(p, opts.at)) return false;
      return true;
    });
  }

  /** Pick by strategy. Exported logic for tests via the service. */
  pick(strategy: Strategy, eligible: Candidate[]): Candidate | null {
    if (!eligible.length) return null;
    const last = (d: Candidate) => d.profile?.lastAssignedAt?.getTime() ?? 0;
    if (strategy === 'ROUND_ROBIN')
      return [...eligible].sort(
        (a, b) => last(a) - last(b) || a.userId.localeCompare(b.userId),
      )[0]!;
    // SKILL_CAPACITY: lowest utilisation first, then least recently assigned.
    const util = (d: Candidate) => d.active / Math.max(1, d.profile?.maxActiveCases ?? 3);
    return [...eligible].sort((a, b) => util(a) - util(b) || last(a) - last(b))[0]!;
  }

  // ── profiles ───────────────────────────────────────────────────────

  private toDto(c: Candidate, roleCode: string | null): DesignerProfileDto {
    const p = c.profile;
    const rate = p?.rateCard ? RateCardSchema.safeParse(p.rateCard) : null;
    return {
      userId: c.userId,
      name: c.name,
      roleCode,
      isFreelancer: p?.isFreelancer ?? false,
      skills: p?.skills ?? [],
      seniority: p?.seniority ?? null,
      timeZone: p?.timeZone ?? 'Asia/Kolkata',
      shiftStartMinute: p?.shiftStartMinute ?? null,
      shiftEndMinute: p?.shiftEndMinute ?? null,
      capacityPerDay: p?.capacityPerDay ?? null,
      maxActiveCases: p?.maxActiveCases ?? 3,
      payoutCurrency: p?.payoutCurrency ?? null,
      rateCard: rate?.success ? rate.data : null,
      active: p?.active ?? true,
      activeCases: c.active,
      onShift: p ? onShift(p) : true,
    };
  }

  async listProfiles(): Promise<DesignerProfileDto[]> {
    const ms = await this.prisma.membership.findMany({
      where: {
        status: 'ACTIVE',
        organization: { isInternal: true },
        role: { code: { in: STAFF_ROLES } },
      },
      select: {
        userId: true,
        role: { select: { code: true } },
        user: { select: { name: true, designerProfile: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    const counts = await this.activeCounts(ms.map((m) => m.userId));
    return ms.map((m) =>
      this.toDto(
        {
          userId: m.userId,
          name: m.user.name,
          profile: m.user.designerProfile,
          active: counts.get(m.userId) ?? 0,
        },
        m.role.code,
      ),
    );
  }

  async getProfile(userId: string): Promise<DesignerProfileDto> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        designerProfile: true,
        memberships: {
          where: { status: 'ACTIVE', organization: { isInternal: true } },
          select: { role: { select: { code: true } } },
        },
      },
    });
    if (!u) throw new AppError('NOT_FOUND', 'User not found');
    const counts = await this.activeCounts([userId]);
    return this.toDto(
      { userId, name: u.name, profile: u.designerProfile, active: counts.get(userId) ?? 0 },
      u.memberships[0]?.role.code ?? null,
    );
  }

  async upsertProfile(
    actorId: string,
    userId: string,
    body: UpsertDesignerProfileRequest,
  ): Promise<DesignerProfileDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { designerProfile: true },
    });
    if (!user) throw new AppError('NOT_FOUND', 'User not found');
    const { roleCode, reason, ...fields } = body;
    const data: Prisma.DesignerProfileUncheckedUpdateInput = {
      ...fields,
      rateCard:
        fields.rateCard === undefined
          ? undefined
          : ((fields.rateCard as Prisma.InputJsonValue | null) ?? undefined),
    };
    if (fields.rateCard === null) data.rateCard = undefined;
    await this.prisma.$transaction(async (tx) => {
      await tx.designerProfile.upsert({
        where: { userId },
        update: data,
        create: {
          ...(data as Prisma.DesignerProfileUncheckedCreateInput),
          userId,
          skills: fields.skills ?? [],
        },
      });
      if (roleCode) {
        const internal = await tx.organization.findFirstOrThrow({ where: { isInternal: true } });
        const role = await tx.role.findUniqueOrThrow({ where: { code: roleCode } });
        await tx.membership.upsert({
          where: { userId_organizationId: { userId, organizationId: internal.id } },
          update: { roleId: role.id, status: 'ACTIVE' },
          create: {
            userId,
            organizationId: internal.id,
            roleId: role.id,
            status: 'ACTIVE',
            joinedAt: new Date(),
          },
        });
      }
      await this.audit.record(
        {
          action: user.designerProfile ? 'designer.profile.updated' : 'designer.profile.created',
          entityType: 'DesignerProfile',
          entityId: userId,
          actorUserId: actorId,
          before: user.designerProfile ?? null,
          after: { ...fields, ...(roleCode ? { roleCode } : {}) },
          reason: reason ?? null,
        },
        tx,
      );
    });
    // More capacity / new skills may let waiting cases through.
    void this.assignWaiting().catch(() => undefined);
    return this.getProfile(userId);
  }

  // ── queue ──────────────────────────────────────────────────────────

  async queue(
    userId: string,
    perms: Set<string>,
    q: QueueQueryParsed,
    kind: 'design' | 'qc',
  ): Promise<Paginated<QueueItem>> {
    const staffAll = perms.has('case.view.all') || perms.has('case.assign');
    const { allowSelfClaim } = await this.settings.get('designers.assignment');
    const { atRiskRemainingBps } = await this.settings.get('sla.rules');
    let where: Prisma.CaseWhereInput;
    const role = kind === 'design' ? 'DESIGNER' : 'QC';
    if (q.scope === 'mine')
      where = {
        assignments: { some: { userId, role, endedAt: null } },
        status: {
          in:
            kind === 'design'
              ? // ON_HOLD: waiting for the dentist's answer to the designer's question.
                [
                  'ASSIGNED',
                  'IN_DESIGN',
                  'IN_QC',
                  'PREVIEW_PROCESSING',
                  'REVISION_REQUESTED',
                  'ON_HOLD',
                ]
              : ['IN_QC'],
        },
      };
    else if (q.scope === 'unassigned') {
      if (kind === 'design' && !staffAll && !allowSelfClaim)
        throw new AppError('FORBIDDEN', 'Cases are assigned by operations (self-claim is off)');
      where =
        kind === 'design'
          ? { status: 'READY_FOR_ASSIGNMENT' }
          : {
              status: 'IN_QC',
              assignments: { none: { role: 'QC', endedAt: null } },
              // Four eyes: a reviewer never takes their own design.
              NOT: { assignedDesignerId: userId },
            };
    } else {
      // QC reviewers see the whole (de-identified) QC queue; designers only their own + the pool.
      if (!staffAll && !(kind === 'qc' && perms.has('case.qc')))
        throw new AppError('FORBIDDEN', 'You can only see your own queue');
      where =
        kind === 'design'
          ? // Staff filtering by status (admin "All cases") may ask for any status;
            // otherwise "all" means the production pipeline.
            staffAll && (q.status?.length || q.q)
            ? {}
            : { status: { in: ['READY_FOR_ASSIGNMENT', ...DESIGNER_ACTIVE_STATUSES] } }
          : { status: 'IN_QC' };
    }
    if (q.q) where = { AND: [where, { reference: { contains: q.q, mode: 'insensitive' } }] };
    if (q.status?.length) where = { AND: [where, { status: { in: q.status } }] };
    if (q.caseTypeCode?.length)
      where = { AND: [where, { caseType: { code: { in: q.caseTypeCode } } }] };
    if (q.tierCode?.length) where = { AND: [where, { tier: { code: { in: q.tierCode } } }] };
    if (q.skill) where = { AND: [where, { caseType: { skill: q.skill } }] };
    if (q.designerId) where = { AND: [where, { assignedDesignerId: q.designerId }] };
    const rows = await this.prisma.case.findMany({
      where,
      take: 2000,
      include: {
        caseType: { select: { code: true, name: true, skill: true, translations: true } },
        tier: { select: { code: true, name: true, durationMinutes: true, translations: true } },
        teeth: { select: { fdi: true } },
        assignments: { where: { endedAt: null }, select: { userId: true, role: true } },
        _count: { select: { revisions: true, designVersions: true } },
      },
    });
    const designerIds = [
      ...new Set(rows.map((r) => r.assignedDesignerId).filter((x): x is string => !!x)),
    ];
    const names = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: designerIds } },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );
    const me =
      kind === 'design' && q.scope !== 'mine'
        ? (await this.designers()).find((d) => d.userId === userId)
        : undefined;
    const now = new Date();
    let items: QueueItem[] = rows.map((c) => {
      const { risk, minutesRemaining } = slaRisk(
        c,
        c.tier.durationMinutes,
        atRiskRemainingBps,
        now,
      );
      const canClaim =
        kind === 'design'
          ? c.status === 'READY_FOR_ASSIGNMENT' &&
            perms.has('case.design') &&
            allowSelfClaim &&
            (!me || this.eligible([me], c.caseType.skill, { respectShifts: false }).length > 0)
          : c.status === 'IN_QC' &&
            perms.has('case.qc') &&
            !c.assignments.some((a) => a.role === 'QC');
      return {
        caseId: c.id,
        reference: c.reference,
        status: c.status,
        caseTypeCode: c.caseType.code,
        caseTypeName: translateText(
          c.caseType.translations,
          contentLocale(),
          'name',
          c.caseType.name,
        ),
        skill: c.caseType.skill,
        tierCode: c.tier.code,
        tierName: translateText(c.tier.translations, contentLocale(), 'name', c.tier.name),
        units: Math.max(1, c.teeth.length),
        creditsCenti: c.creditsCenti,
        slaDueAt: c.slaDueAt?.toISOString() ?? null,
        minutesRemaining,
        slaRisk: risk,
        assignedDesignerId: c.assignedDesignerId,
        assignedDesignerName: c.assignedDesignerId
          ? (names.get(c.assignedDesignerId) ?? null)
          : null,
        qcReviewerId: c.assignments.find((a) => a.role === 'QC')?.userId ?? null,
        latestVersion: c._count.designVersions,
        revisionCount: c._count.revisions,
        canClaim,
        submittedAt: c.submittedAt?.toISOString() ?? null,
      };
    });
    if (q.risk?.length) items = items.filter((i) => q.risk!.includes(i.slaRisk));
    items.sort(
      (a, b) =>
        RISK_ORDER[a.slaRisk] - RISK_ORDER[b.slaRisk] ||
        (a.slaDueAt ?? '9999').localeCompare(b.slaDueAt ?? '9999') ||
        a.reference.localeCompare(b.reference),
    );
    const offset = q.cursor ? Number.parseInt(q.cursor, 10) || 0 : 0;
    const page = items.slice(offset, offset + q.limit);
    return {
      items: page,
      nextCursor: offset + q.limit < items.length ? String(offset + q.limit) : null,
      total: items.length,
    };
  }

  // ── claim / assign / unassign ─────────────────────────────────────

  private async setAssignee(
    c: Case,
    designerUserId: string,
    actor: { userId: string | null; permissions: ReadonlySet<string> | readonly string[] },
    strategy: AssignmentResult['strategy'],
    reasonCode?: string,
    note?: string,
  ): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (c.status === 'READY_FOR_ASSIGNMENT') {
        await this.workflow.transition(
          c.id,
          'ASSIGNED',
          { ...actor, system: true },
          {
            expectFrom: 'READY_FOR_ASSIGNMENT',
            reasonCode,
            note: note ?? `Assigned (${strategy.toLowerCase().replace('_', ' ')})`,
            patch: { assignedDesignerId: designerUserId },
            tx,
          },
        );
      } else {
        const r = await tx.case.updateMany({
          where: { id: c.id, status: c.status },
          data: { assignedDesignerId: designerUserId },
        });
        if (r.count !== 1)
          throw new AppError('CONFLICT', 'The case changed meanwhile — reload and try again');
      }
      await tx.assignment.updateMany({
        where: { caseId: c.id, role: 'DESIGNER', endedAt: null },
        data: { endedAt: now },
      });
      await tx.assignment.create({
        data: {
          caseId: c.id,
          userId: designerUserId,
          role: 'DESIGNER',
          assignedById: actor.userId,
          reason: reasonCode ?? strategy,
          acceptedAt: strategy === 'CLAIM' ? now : null,
        },
      });
      await tx.designerProfile.updateMany({
        where: { userId: designerUserId },
        data: { lastAssignedAt: now },
      });
      await this.audit.record(
        {
          action: c.assignedDesignerId ? 'case.reassigned' : 'case.assigned',
          entityType: 'Case',
          entityId: c.id,
          actorUserId: actor.userId,
          actorType: actor.userId ? 'USER' : 'SYSTEM',
          onBehalfOfOrgId: c.organizationId,
          before: { designerUserId: c.assignedDesignerId },
          after: { designerUserId, strategy },
          reason: note ?? reasonCode ?? null,
        },
        tx,
      );
    });
    const after = await this.prisma.case.findUniqueOrThrow({
      where: { id: c.id },
      include: { caseType: { select: { name: true } } },
    });
    if (c.status === 'READY_FOR_ASSIGNMENT') await this.workflow.afterChange(after);
    await this.notifications.notifyUsers(
      [designerUserId],
      'CASE_ASSIGNED',
      {
        caseRef: after.reference,
        caseType: after.caseType.name,
        dueAt: after.slaDueAt?.toISOString().replace('T', ' ').slice(0, 16) ?? 'soon',
      },
      { caseId: c.id, data: { caseRef: after.reference } },
    );
  }

  private result(
    c: Case,
    strategy: AssignmentResult['strategy'],
    name: string | null,
  ): AssignmentResult {
    return {
      caseId: c.id,
      status: c.status,
      designerUserId: c.assignedDesignerId,
      designerName: name,
      strategy,
    };
  }

  /**
   * "Give me the next case": the caller must be in the strategy's eligible pool
   * (skill + capacity + shift when designers.assignment.respectShifts), then the
   * most urgent claimable case they have the skill for is assigned to them
   * (SLA risk BREACHED > AT_RISK > ON_TRACK, then earliest due, then oldest).
   * Races are retried on the next candidate. null = nothing to take (204).
   */
  async next(userId: string, perms: Set<string>): Promise<AssignmentResult | null> {
    const cfg = await this.settings.get('designers.assignment');
    if (cfg.strategy === 'MANUAL' && !cfg.allowSelfClaim && !perms.has('case.assign'))
      throw new AppError('FORBIDDEN', 'Cases are assigned by operations (self-claim is off)');
    const me = (await this.designers()).find((d) => d.userId === userId);
    if (!me) throw new AppError('FORBIDDEN', 'Only designers can take cases');
    if (!this.eligible([me], null, { respectShifts: cfg.respectShifts }).length)
      throw new AppError(
        'PRECONDITION_FAILED',
        me.profile && !me.profile.active
          ? 'Your designer profile is inactive'
          : me.active >= (me.profile?.maxActiveCases ?? 3)
            ? 'You are at your case limit — finish one first'
            : 'You are outside your shift window',
      );
    const { atRiskRemainingBps } = await this.settings.get('sla.rules');
    const now = new Date();
    const rows = await this.prisma.case.findMany({
      where: { status: 'READY_FOR_ASSIGNMENT', assignedDesignerId: null },
      include: { caseType: true, tier: true },
      take: 500,
    });
    const ranked = rows
      .filter((c) => this.eligible([me], c.caseType.skill, { respectShifts: false }).length > 0)
      .map((c) => ({ c, risk: slaRisk(c, c.tier.durationMinutes, atRiskRemainingBps, now).risk }))
      .sort(
        (a, b) =>
          RISK_ORDER[a.risk] - RISK_ORDER[b.risk] ||
          (a.c.slaDueAt?.getTime() ?? Infinity) - (b.c.slaDueAt?.getTime() ?? Infinity) ||
          a.c.createdAt.getTime() - b.c.createdAt.getTime(),
      );
    const strategy: AssignmentResult['strategy'] =
      cfg.strategy === 'MANUAL' ? 'CLAIM' : cfg.strategy;
    for (const { c } of ranked.slice(0, 10)) {
      try {
        await this.setAssignee(c, userId, { userId, permissions: perms }, strategy, 'NEXT_CASE');
      } catch (e) {
        if (e instanceof AppError && ['CONFLICT', 'PRECONDITION_FAILED'].includes(e.code)) continue;
        throw e;
      }
      const after = await this.prisma.case.findUniqueOrThrow({ where: { id: c.id } });
      return this.result(after, strategy, me.name);
    }
    return null;
  }

  /** Designer takes an unassigned case from the queue. */
  async claim(userId: string, perms: Set<string>, caseId: string): Promise<AssignmentResult> {
    const { allowSelfClaim } = await this.settings.get('designers.assignment');
    if (!allowSelfClaim && !perms.has('case.assign'))
      throw new AppError('FORBIDDEN', 'Cases are assigned by operations (self-claim is off)');
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      include: { caseType: true },
    });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');
    if (c.status !== 'READY_FOR_ASSIGNMENT')
      throw new AppError(
        'CONFLICT',
        c.assignedDesignerId ? 'Someone already took this case' : `Case is ${c.status}`,
      );
    const me = (await this.designers()).find((d) => d.userId === userId);
    if (!me) throw new AppError('FORBIDDEN', 'Only designers can claim cases');
    if (!this.eligible([me], c.caseType.skill, { respectShifts: false }).length)
      throw new AppError(
        'PRECONDITION_FAILED',
        me.active >= (me.profile?.maxActiveCases ?? 3)
          ? 'You are at your case limit — finish one first'
          : me.profile && !me.profile.active
            ? 'Your designer profile is inactive'
            : `This case needs the ${c.caseType.skill} skill`,
      );
    await this.setAssignee(c, userId, { userId, permissions: perms }, 'CLAIM');
    const after = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
    return this.result(after, 'CLAIM', me.name);
  }

  /** Staff assign / reassign; designerUserId omitted -> configured strategy (or skill+capacity when MANUAL). */
  async assign(
    actorId: string,
    perms: Set<string>,
    caseId: string,
    body: { designerUserId?: string | null; reasonCode?: string; note?: string },
  ): Promise<AssignmentResult> {
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      include: { caseType: true },
    });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');
    const allowed = ['READY_FOR_ASSIGNMENT', 'ASSIGNED', 'IN_DESIGN', 'REVISION_REQUESTED'];
    if (!allowed.includes(c.status))
      throw new AppError('PRECONDITION_FAILED', `Cannot assign a case that is ${c.status}`);
    if (!body.designerUserId) return this.autoAssign(caseId, actorId, perms);
    const all = await this.designers();
    const d = all.find((x) => x.userId === body.designerUserId);
    if (!d)
      throw new AppError('VALIDATION_FAILED', 'Assignee must be an active designer', [
        { path: 'designerUserId', message: 'Not a designer' },
      ]);
    if (d.userId === c.assignedDesignerId) return this.result(c, 'MANUAL', d.name);
    if (d.profile && !d.profile.active)
      throw new AppError('PRECONDITION_FAILED', 'That designer is inactive');
    await this.setAssignee(
      c,
      d.userId,
      { userId: actorId, permissions: perms },
      'MANUAL',
      body.reasonCode,
      body.note,
    );
    const after = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
    return this.result(after, 'MANUAL', d.name);
  }

  async autoAssign(
    caseId: string,
    actorId: string | null,
    perms: Set<string> = new Set(),
    exclude: readonly string[] = [],
  ): Promise<AssignmentResult> {
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      include: { caseType: true },
    });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');
    const cfg = await this.settings.get('designers.assignment');
    const strategy: Strategy = cfg.strategy === 'MANUAL' ? 'SKILL_CAPACITY' : cfg.strategy;
    const pool = this.eligible(
      // Only real designers: admins hold case.design through their all-permissions
      // role but have no designer profile, and must never be auto-assigned work.
      (await this.designers()).filter(
        (d) => !!d.profile && d.userId !== c.assignedDesignerId && !exclude.includes(d.userId),
      ),
      c.caseType.skill,
      { respectShifts: cfg.respectShifts },
    );
    const d = this.pick(strategy, pool);
    if (!d)
      throw new AppError('UNPROCESSABLE', 'No designer with the skill and free capacity right now');
    await this.setAssignee(c, d.userId, { userId: actorId, permissions: perms }, strategy);
    const after = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
    return this.result(after, strategy, d.name);
  }

  /** Back to the pool. Staff (case.assign) or the assigned designer themself. */
  async unassign(
    actorId: string,
    perms: Set<string>,
    caseId: string,
    body: { reasonCode: string; note?: string },
  ): Promise<AssignmentResult> {
    const c = await this.prisma.case.findUnique({ where: { id: caseId } });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');
    const own = c.assignedDesignerId === actorId;
    if (!perms.has('case.assign') && !own)
      throw new AppError('FORBIDDEN', 'You can only release your own cases');
    if (!['ASSIGNED', 'IN_DESIGN'].includes(c.status))
      throw new AppError('PRECONDITION_FAILED', `Cannot release a case that is ${c.status}`);
    await this.prisma.$transaction(async (tx) => {
      await this.workflow.transition(
        caseId,
        'READY_FOR_ASSIGNMENT',
        { userId: actorId, permissions: perms, system: true },
        {
          expectFrom: c.status,
          reasonCode: body.reasonCode,
          note: body.note,
          patch: { assignedDesignerId: null },
          tx,
        },
      );
      await tx.assignment.updateMany({
        where: { caseId, role: 'DESIGNER', endedAt: null },
        data: { endedAt: new Date() },
      });
    });
    const after = await this.prisma.case.findUniqueOrThrow({ where: { id: caseId } });
    await this.workflow.afterChange(after, body.reasonCode);
    return this.result(after, 'MANUAL', null);
  }
}
