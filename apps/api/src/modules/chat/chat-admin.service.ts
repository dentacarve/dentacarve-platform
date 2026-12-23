/**
 * Admin view of every case chat: RED (unreviewed BREACH or report) threads first,
 * unmasked originals, reasons, AI verdicts, designer strike counts, review.
 * Needs the platform permission chat.moderate.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  type AdminChatFilter,
  type AdminChatMessage,
  type AdminChatThread,
  type AdminChatThreadSummary,
  CHAT_MODERATION_REASONS,
  type ChatModerationReason,
  ChatReportReasonSchema,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { threadWhere } from './chat.service';
import { toDto } from './chat.rules';

interface Counts {
  messages: number;
  breaches: number;
  warnings: number;
  reports: number;
  unreviewed: number;
  red: boolean;
  lastMessageAt: Date | null;
  lastFlagAt: Date | null;
}

/** Sort: RED first, then any unreviewed flag, then most recent flag / message. */
export function sortThreads<
  T extends Pick<AdminChatThreadSummary, 'red' | 'unreviewed' | 'lastFlagAt' | 'lastMessageAt'>,
>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      Number(b.red) - Number(a.red) ||
      Number(b.unreviewed > 0) - Number(a.unreviewed > 0) ||
      (b.lastFlagAt ?? '').localeCompare(a.lastFlagAt ?? '') ||
      (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''),
  );
}

export function matchesFilter(
  t: Pick<AdminChatThreadSummary, 'breaches' | 'warnings' | 'unreviewed' | 'reports'>,
  f: AdminChatFilter,
): boolean {
  if (f === 'BREACH') return t.breaches > 0;
  if (f === 'WARN') return t.warnings > 0;
  if (f === 'REPORTED') return (t.reports ?? 0) > 0;
  if (f === 'UNREVIEWED') return t.unreviewed > 0;
  return true;
}

function verdictOf(v: unknown): AdminChatMessage['aiVerdict'] {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (o.verdict !== 'ok' && o.verdict !== 'warn' && o.verdict !== 'breach') return null;
  return {
    verdict: o.verdict,
    reasons: Array.isArray(o.reasons)
      ? o.reasons.filter((x): x is string => typeof x === 'string')
      : [],
    model: typeof o.model === 'string' ? o.model : undefined,
    at: typeof o.at === 'string' ? o.at : undefined,
  };
}

@Injectable()
export class ChatAdminService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly audit: AuditService,
  ) {}

  private baseWhere(): Prisma.CommentWhereInput {
    return { visibility: 'CUSTOMER', anchor: { equals: Prisma.AnyNull } };
  }

  private async counts(caseIds?: string[]): Promise<Map<string, Counts>> {
    const where: Prisma.CommentWhereInput = {
      ...this.baseWhere(),
      ...(caseIds ? { caseId: { in: caseIds } } : {}),
    };
    const [all, flagged, unreviewed, reported] = await Promise.all([
      this.prisma.comment.groupBy({
        by: ['caseId'],
        where,
        _count: { _all: true },
        _max: { createdAt: true },
        orderBy: { _max: { createdAt: 'desc' } },
        take: caseIds ? undefined : 1000,
      }),
      this.prisma.comment.groupBy({
        by: ['caseId', 'moderation'],
        where: { ...where, moderation: { in: ['WARN', 'BREACH'] } },
        _count: { _all: true },
        _max: { createdAt: true },
      }),
      this.prisma.comment.groupBy({
        by: ['caseId', 'moderation'],
        where: { ...where, moderation: { in: ['WARN', 'BREACH'] }, reviewedAt: null },
        _count: { _all: true },
      }),
      this.prisma.comment.findMany({
        where: { ...where, reports: { some: {} } },
        select: {
          caseId: true,
          moderation: true,
          reviewedAt: true,
          reports: { select: { createdAt: true, reviewedAt: true } },
        },
      }),
    ]);
    const out = new Map<string, Counts>();
    for (const r of all)
      out.set(r.caseId, {
        messages: r._count._all,
        breaches: 0,
        warnings: 0,
        reports: 0,
        unreviewed: 0,
        red: false,
        lastMessageAt: r._max.createdAt,
        lastFlagAt: null,
      });
    for (const r of flagged) {
      const c = out.get(r.caseId);
      if (!c) continue;
      if (r.moderation === 'BREACH') c.breaches += r._count._all;
      else c.warnings += r._count._all;
      if (r._max.createdAt && (!c.lastFlagAt || r._max.createdAt > c.lastFlagAt))
        c.lastFlagAt = r._max.createdAt;
    }
    for (const r of unreviewed) {
      const c = out.get(r.caseId);
      if (!c) continue;
      c.unreviewed += r._count._all;
      if (r.moderation === 'BREACH') c.red = true;
    }
    for (const m of reported) {
      const c = out.get(m.caseId);
      if (!c) continue;
      c.reports += 1;
      for (const r of m.reports)
        if (!c.lastFlagAt || r.createdAt > c.lastFlagAt) c.lastFlagAt = r.createdAt;
      if (m.reports.every((r) => r.reviewedAt)) continue;
      c.red = true;
      // An unreviewed flag on the same message is already counted.
      if (m.moderation === 'OK' || m.reviewedAt) c.unreviewed += 1;
    }
    return out;
  }

  private async summaries(
    counts: Map<string, Counts>,
    q?: string,
  ): Promise<AdminChatThreadSummary[]> {
    const cases = await this.prisma.case.findMany({
      where: {
        id: { in: [...counts.keys()] },
        ...(q ? { reference: { contains: q.trim(), mode: 'insensitive' } } : {}),
      },
      select: {
        id: true,
        reference: true,
        assignedDesignerId: true,
        organization: { select: { displayName: true } },
      },
    });
    const designerIds = [
      ...new Set(cases.map((c) => c.assignedDesignerId).filter((x): x is string => !!x)),
    ];
    const designers = await this.prisma.user.findMany({
      where: { id: { in: designerIds } },
      select: { id: true, name: true, designerProfile: { select: { chatStrikes: true } } },
    });
    const byId = new Map(designers.map((d) => [d.id, d]));
    return cases.map((c) => {
      const n = counts.get(c.id)!;
      const d = c.assignedDesignerId ? byId.get(c.assignedDesignerId) : undefined;
      return {
        caseId: c.id,
        reference: c.reference,
        organizationName: c.organization?.displayName ?? null,
        designerName: d?.name ?? null,
        designerUserId: c.assignedDesignerId,
        designerStrikes: d?.designerProfile?.chatStrikes ?? null,
        messages: n.messages,
        breaches: n.breaches,
        warnings: n.warnings,
        reports: n.reports,
        unreviewed: n.unreviewed,
        red: n.red,
        lastMessageAt: n.lastMessageAt?.toISOString() ?? null,
        lastFlagAt: n.lastFlagAt?.toISOString() ?? null,
      };
    });
  }

  async threads(q: {
    filter: AdminChatFilter;
    q?: string;
    limit: number;
  }): Promise<AdminChatThreadSummary[]> {
    const counts = await this.counts();
    const rows = (await this.summaries(counts, q.q)).filter((t) => matchesFilter(t, q.filter));
    return sortThreads(rows).slice(0, q.limit);
  }

  async thread(caseId: string): Promise<AdminChatThread> {
    const counts = await this.counts([caseId]);
    if (!counts.has(caseId)) {
      const exists = await this.prisma.case.findUnique({
        where: { id: caseId },
        select: { id: true },
      });
      if (!exists) throw new AppError('NOT_FOUND', 'Case not found');
      counts.set(caseId, {
        messages: 0,
        breaches: 0,
        warnings: 0,
        reports: 0,
        unreviewed: 0,
        red: false,
        lastMessageAt: null,
        lastFlagAt: null,
      });
    }
    const [summary] = await this.summaries(counts);
    const c = await this.prisma.case.findUniqueOrThrow({
      where: { id: caseId },
      select: { organizationId: true },
    });
    const rows = await this.prisma.comment.findMany({
      where: threadWhere(caseId),
      orderBy: { createdAt: 'asc' },
      take: 2000,
      include: { reports: { orderBy: { createdAt: 'asc' } } },
    });
    const userIds = [
      ...new Set([
        ...rows.map((r) => r.authorId),
        ...rows.map((r) => r.reviewedById).filter((x): x is string => !!x),
        ...rows
          .flatMap((r) => r.reports.flatMap((x) => [x.reporterId, x.reviewedById]))
          .filter((x): x is string => !!x),
      ]),
    ];
    const [users, members] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, name: true },
      }),
      this.prisma.membership.findMany({
        where: { organizationId: c.organizationId, userId: { in: userIds } },
        select: { userId: true },
      }),
    ]);
    const names = new Map(users.map((u) => [u.id, u.name]));
    const doctors = new Set(members.map((m) => m.userId));
    const messages = rows.map((r): AdminChatMessage => {
      const role = doctors.has(r.authorId) ? 'DOCTOR' : 'DESIGN_TEAM';
      const base = toDto(r, { userId: '', authorRole: role });
      return {
        ...base,
        mine: false,
        authorLabel: `${role === 'DOCTOR' ? 'Doctor' : 'Design team'} · ${names.get(r.authorId) ?? 'unknown'}`,
        authorId: r.authorId,
        authorName: names.get(r.authorId) ?? null,
        originalBody: r.originalBody,
        moderationReasons: r.moderationReasons.filter((x): x is ChatModerationReason =>
          (CHAT_MODERATION_REASONS as readonly string[]).includes(x),
        ),
        aiVerdict: verdictOf(r.aiVerdict),
        hiddenAt: r.hiddenAt?.toISOString() ?? null,
        reviewedAt: r.reviewedAt?.toISOString() ?? null,
        reviewedByName: r.reviewedById ? (names.get(r.reviewedById) ?? null) : null,
        reports: r.reports.map((x) => ({
          id: x.id,
          reason: ChatReportReasonSchema.catch('OTHER').parse(x.reason),
          note: x.note,
          reporterName: names.get(x.reporterId) ?? null,
          createdAt: x.createdAt.toISOString(),
          reviewedAt: x.reviewedAt?.toISOString() ?? null,
          reviewedByName: x.reviewedById ? (names.get(x.reviewedById) ?? null) : null,
        })),
      };
    });
    return { summary: summary!, messages };
  }

  async review(caseId: string, adminId: string, messageIds?: string[]): Promise<AdminChatThread> {
    const now = new Date();
    const byId = messageIds?.length ? { id: { in: messageIds } } : {};
    const res = await this.prisma.comment.updateMany({
      where: {
        ...threadWhere(caseId),
        moderation: { in: ['WARN', 'BREACH'] },
        reviewedAt: null,
        ...byId,
      },
      data: { reviewedAt: now, reviewedById: adminId },
    });
    const reports = await this.prisma.commentReport.updateMany({
      where: { reviewedAt: null, comment: { ...threadWhere(caseId), ...byId } },
      data: { reviewedAt: now, reviewedById: adminId },
    });
    await this.audit.record({
      action: 'chat.reviewed',
      entityType: 'Case',
      entityId: caseId,
      actorUserId: adminId,
      after: { count: res.count, reports: reports.count, messageIds: messageIds ?? 'ALL_FLAGGED' },
    });
    return this.thread(caseId);
  }
}
