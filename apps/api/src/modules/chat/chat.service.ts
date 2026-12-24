/**
 * Case chat (designer ↔ doctor) on the Comment model — the case thread.
 *
 *  1. Deterministic filter (@dd/shared moderateChatMessage) on every send:
 *     WARN → delivered masked; BREACH → hidden from the recipient, designer
 *     strike, admins alerted. The typed text is kept in originalBody (admin only).
 *  2. AI check (Claude) after the save, async: stores aiVerdict and can only
 *     escalate (hide + RED + strike).
 *  3. No deletes: messages are retained for the admin (there is no delete route).
 *
 * Names never cross the doctor / designer line ("Doctor" / "Design team"), and
 * the patient reference is never part of a chat payload.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  type ChatAttachmentLink,
  type ChatAttachmentUploadRequest,
  type ChatAttachmentUploadResponse,
  type ChatAuthorRole,
  type ChatThread,
  type ChatUnread,
  type ReportChatMessageRequest,
  type ReportChatMessageResponse,
  type SendChatMessageRequest,
  type SendChatMessageResponse,
  CHAT_REASON_LABELS,
  CHAT_REPORT_LABELS,
  chatWarningText,
  moderateChatMessage,
  REVIEW_ATTACHMENT_SLOT,
  ReportChatMessageRequestSchema,
  SendChatMessageRequestSchema,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import type { AccessContext } from '../../common/auth.decorators';
import { logger } from '../../common/logger';
import { PRISMA, type Db } from '../../db/prisma.module';
import { buildStorageKey, extensionOf, STORAGE, type Storage } from '../../infra/storage/storage';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CHAT_AI, type ChatAi } from './chat-ai';
import {
  attachmentTypeAllowed,
  canSee,
  type ChatViewer,
  escalate,
  parseReadMap,
  rowFromFilter,
  toDto,
  unreadCount,
  updateReadMap,
  viewerOf,
} from './chat.rules';

export const READ_STATE_KEY = 'chat.readState';
export const CHAT_SLOT = 'chat';
const MAX_MESSAGES = 500;
/** Don't push again while the recipient still has an unread chat notification this recent. */
const PUSH_QUIET_MS = 2 * 60_000;

/** The chat thread = customer-visible, un-anchored comments of a case. */
export const threadWhere = (caseId: string): Prisma.CommentWhereInput => ({
  caseId,
  visibility: 'CUSTOMER',
  anchor: { equals: Prisma.AnyNull },
});

interface CaseCtx {
  id: string;
  reference: string;
  status: string;
  organizationId: string;
  assignedDesignerId: string | null;
  createdById: string;
  prescriberUserId: string | null;
}

@Injectable()
export class ChatService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(CHAT_AI) private readonly ai: ChatAi,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  /** Pending AI checks (tests await them). */
  readonly pending = new Set<Promise<void>>();

  private async loadCase(caseId: string): Promise<CaseCtx> {
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      select: {
        id: true,
        reference: true,
        status: true,
        organizationId: true,
        assignedDesignerId: true,
        createdById: true,
        prescriberUserId: true,
      },
    });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');
    return c;
  }

  private viewer(c: CaseCtx, userId: string, access: AccessContext): ChatViewer {
    return viewerOf({
      isStaff: access.isStaff,
      permissions: access.permissions,
      userId,
      assignedDesignerId: c.assignedDesignerId,
    });
  }

  /** Author ids that are customers (members of the case organisation). */
  private async doctorIds(orgId: string, authorIds: string[]): Promise<Set<string>> {
    if (authorIds.length === 0) return new Set();
    const rows = await this.prisma.membership.findMany({
      where: { organizationId: orgId, userId: { in: authorIds } },
      select: { userId: true },
    });
    return new Set(rows.map((r) => r.userId));
  }

  private async readMap(userId: string): Promise<Record<string, string>> {
    const row = await this.prisma.setting.findUnique({
      where: { key_scopeType_scopeId: { key: READ_STATE_KEY, scopeType: 'USER', scopeId: userId } },
      select: { value: true },
    });
    return parseReadMap(row?.value);
  }

  private aiFlags = async (orgId: string) => {
    const s = await this.settings.get('chat.ai', { ORGANIZATION: orgId });
    const on = this.ai.configured;
    return {
      clarify: on && s.clarify,
      summary: on && s.draftSummary,
      translate: on && s.translate,
      model: s.model,
    };
  };

  // ── thread ─────────────────────────────────────────────────────────────

  async thread(
    caseId: string,
    userId: string,
    access: AccessContext,
    after?: string,
  ): Promise<ChatThread> {
    const c = await this.loadCase(caseId);
    const viewer = this.viewer(c, userId, access);
    const rows = await this.prisma.comment.findMany({
      where: threadWhere(caseId),
      orderBy: { createdAt: 'asc' },
      take: MAX_MESSAGES,
      select: {
        id: true,
        caseId: true,
        authorId: true,
        body: true,
        kind: true,
        moderation: true,
        hiddenAt: true,
        attachments: true,
        designVersionId: true,
        createdAt: true,
        reports: { where: { reporterId: userId }, select: { id: true } },
      },
    });
    const visible = rows.filter((m) => canSee(m, viewer, userId));
    const doctors = await this.doctorIds(c.organizationId, [
      ...new Set(visible.map((m) => m.authorId)),
    ]);
    const lastRead = (await this.readMap(userId))[caseId] ?? null;
    const lastReadAt = lastRead ? new Date(lastRead) : null;
    const since = after ? new Date(after) : null;
    const flags = await this.aiFlags(c.organizationId);
    return {
      caseId,
      reference: c.reference,
      viewer,
      counterpartPresent: viewer === 'customer' ? c.assignedDesignerId != null : true,
      canSend: c.status !== 'CANCELLED',
      messages: visible
        .filter((m) => !since || m.createdAt > since)
        .map((m) =>
          toDto(m, {
            userId,
            authorRole: doctors.has(m.authorId) ? 'DOCTOR' : 'DESIGN_TEAM',
            reported: m.reports.length > 0,
          }),
        ),
      unread: unreadCount(visible, { userId, viewer, lastReadAt }),
      lastReadAt: lastRead,
      ai: {
        clarify: flags.clarify && viewer !== 'customer',
        summary: flags.summary,
        translate: flags.translate,
      },
    };
  }

  async markRead(caseId: string, userId: string): Promise<{ lastReadAt: string }> {
    const now = new Date();
    const map = updateReadMap(
      (
        await this.prisma.setting.findUnique({
          where: {
            key_scopeType_scopeId: { key: READ_STATE_KEY, scopeType: 'USER', scopeId: userId },
          },
          select: { value: true },
        })
      )?.value ?? {},
      caseId,
      now,
    );
    await this.prisma.setting.upsert({
      where: { key_scopeType_scopeId: { key: READ_STATE_KEY, scopeType: 'USER', scopeId: userId } },
      update: { value: map, updatedById: userId },
      create: {
        key: READ_STATE_KEY,
        scopeType: 'USER',
        scopeId: userId,
        value: map,
        updatedById: userId,
      },
    });
    await this.prisma.notification.updateMany({
      where: { userId, caseId, eventCode: 'CHAT_MESSAGE', readAt: null },
      data: { readAt: now },
    });
    return { lastReadAt: now.toISOString() };
  }

  /** Unread counts across the caller's cases (customer: their organisations; designer: assigned cases). */
  async unread(userId: string): Promise<ChatUnread> {
    const orgIds = (
      await this.prisma.membership.findMany({
        where: { userId, status: 'ACTIVE', organization: { isInternal: false, deletedAt: null } },
        select: { organizationId: true },
      })
    ).map((m) => m.organizationId);
    const since = new Date(Date.now() - 90 * 24 * 3600_000);
    const rows = await this.prisma.comment.findMany({
      where: {
        visibility: 'CUSTOMER',
        anchor: { equals: Prisma.AnyNull },
        hiddenAt: null,
        authorId: { not: userId },
        createdAt: { gte: since },
        case: {
          OR: [
            ...(orgIds.length ? [{ organizationId: { in: orgIds } }] : []),
            { assignedDesignerId: userId },
          ],
        },
      },
      select: { caseId: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 5000,
    });
    const read = await this.readMap(userId);
    const by = new Map<string, number>();
    for (const r of rows) {
      const at = read[r.caseId];
      if (at && r.createdAt <= new Date(at)) continue;
      by.set(r.caseId, (by.get(r.caseId) ?? 0) + 1);
    }
    const byCase = [...by.entries()].map(([caseId, unread]) => ({ caseId, unread }));
    return { total: byCase.reduce((s, x) => s + x.unread, 0), byCase };
  }

  // ── send ───────────────────────────────────────────────────────────────

  async send(
    caseId: string,
    userId: string,
    access: AccessContext,
    input: SendChatMessageRequest,
  ): Promise<SendChatMessageResponse> {
    const body = SendChatMessageRequestSchema.parse(input);
    const c = await this.loadCase(caseId);
    if (c.status === 'CANCELLED')
      throw new AppError('PRECONDITION_FAILED', 'This case is cancelled; the chat is closed');
    const viewer = this.viewer(c, userId, access);
    if (body.designVersionId) {
      const v = await this.prisma.designVersion.findFirst({
        where: { id: body.designVersionId, caseId },
        select: { id: true },
      });
      if (!v) throw new AppError('NOT_FOUND', 'Design version not found');
    }
    const attachments = await this.claimAttachments(
      c,
      userId,
      body.attachmentFileIds,
      body.durationMs,
    );
    if (body.kind === 'VOICE' && !attachments.some((a) => a.kind === 'VOICE'))
      throw new AppError('VALIDATION_FAILED', 'A voice message needs an audio attachment');

    const mod = await this.settings.get('chat.moderation');
    const r = moderateChatMessage(body.body, {
      extraKeywords: mod.extraKeywords,
      allowedDomains: mod.allowedDomains,
    });
    const now = new Date();
    const row = rowFromFilter(body.body, r, now);
    const saved = await this.prisma.comment.create({
      data: {
        caseId,
        authorId: userId,
        visibility: 'CUSTOMER',
        kind: body.kind,
        designVersionId: body.designVersionId ?? null,
        attachments: attachments.length
          ? (attachments as unknown as Prisma.InputJsonValue)
          : undefined,
        ...row,
      },
    });

    const authorRole: ChatAuthorRole = viewer === 'customer' ? 'DOCTOR' : 'DESIGN_TEAM';
    if (row.moderation === 'BREACH') {
      await this.onBreach(c, userId, viewer, saved.id, row.moderationReasons, 'FILTER');
    } else {
      await this.notifyCounterpart(c, userId, viewer);
    }
    if (row.moderation !== 'OK')
      await this.audit.record({
        action: row.moderation === 'BREACH' ? 'chat.breach' : 'chat.warn',
        entityType: 'Case',
        entityId: caseId,
        actorUserId: userId,
        onBehalfOfOrgId: c.organizationId,
        after: { messageId: saved.id, reasons: row.moderationReasons, source: 'FILTER' },
      });

    if (mod.aiCheck && this.ai.configured && body.body.trim().length > 0) {
      const p = new Promise<void>((resolve) => setImmediate(resolve))
        .then(() => this.aiCheck(saved.id))
        .catch((e: unknown) =>
          logger().warn(`[chat] AI check failed: ${(e as Error).message}`, 'Chat'),
        )
        .finally(() => this.pending.delete(p));
      this.pending.add(p);
    }

    return {
      message: toDto(saved, { userId, authorRole }),
      warning: chatWarningText(r),
    };
  }

  /** Run the AI verdict for one saved message and escalate if needed. Public for tests / re-runs. */
  async aiCheck(commentId: string): Promise<void> {
    const m = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: {
        id: true,
        caseId: true,
        authorId: true,
        body: true,
        originalBody: true,
        moderation: true,
        moderationReasons: true,
        hiddenAt: true,
      },
    });
    if (!m) return;
    const { model } = await this.settings.get('chat.ai');
    const verdict = await this.ai.moderate(m.originalBody ?? m.body, { model });
    if (!verdict) return;
    const e = escalate(
      { moderation: m.moderation, reasons: m.moderationReasons, hidden: m.hiddenAt != null },
      verdict,
    );
    await this.prisma.comment.update({
      where: { id: m.id },
      data: {
        aiVerdict: verdict as unknown as Prisma.InputJsonValue,
        ...(e.changed
          ? {
              moderation: e.moderation,
              moderationReasons: e.reasons,
              ...(e.hide && !m.hiddenAt ? { hiddenAt: new Date() } : {}),
              ...(m.originalBody == null ? { originalBody: m.body } : {}),
            }
          : {}),
      },
    });
    if (e.newBreach) {
      const c = await this.loadCase(m.caseId);
      const isDoctor = (await this.doctorIds(c.organizationId, [m.authorId])).has(m.authorId);
      await this.onBreach(c, m.authorId, isDoctor ? 'customer' : 'designer', m.id, e.reasons, 'AI');
      await this.audit.record({
        action: 'chat.breach',
        entityType: 'Case',
        entityId: m.caseId,
        actorType: 'SYSTEM',
        onBehalfOfOrgId: c.organizationId,
        after: { messageId: m.id, reasons: e.reasons, source: 'AI', ai: verdict.reasons },
      });
    }
  }

  private async onBreach(
    c: CaseCtx,
    authorId: string,
    side: ChatViewer,
    messageId: string,
    reasons: readonly string[],
    source: 'FILTER' | 'AI',
  ): Promise<void> {
    if (side === 'designer')
      await this.prisma.designerProfile.updateMany({
        where: { userId: authorId },
        data: { chatStrikes: { increment: 1 } },
      });
    const mod = await this.settings.get('chat.moderation');
    if (!mod.notifyAdminsOnBreach) return;
    await this.notifications.notifyUsers(
      await this.moderatorIds(authorId),
      'CHAT_BREACH',
      {
        caseRef: c.reference,
        who: side === 'customer' ? 'The doctor' : 'The designer',
        reasons: reasons
          .map((r) => CHAT_REASON_LABELS[r as keyof typeof CHAT_REASON_LABELS] ?? r)
          .join(', '),
      },
      { caseId: c.id, data: { messageId, source, link: `/admin/chats/${c.id}` } },
    );
  }

  /** Staff who can review chats (everyone with chat.moderate), except the person involved. */
  private async moderatorIds(exceptUserId: string): Promise<string[]> {
    const admins = await this.prisma.membership.findMany({
      where: {
        status: 'ACTIVE',
        organization: { isInternal: true },
        role: { permissions: { some: { permission: { code: 'chat.moderate' } } } },
      },
      select: { userId: true },
    });
    return [...new Set(admins.map((a) => a.userId))].filter((id) => id !== exceptUserId);
  }

  // ── report ─────────────────────────────────────────────────────────────

  /** "Report message": kept for the admin review, moderators alerted. A repeat report changes nothing. */
  async report(
    caseId: string,
    messageId: string,
    userId: string,
    access: AccessContext,
    input: ReportChatMessageRequest,
  ): Promise<ReportChatMessageResponse> {
    const body = ReportChatMessageRequestSchema.parse(input);
    const c = await this.loadCase(caseId);
    const viewer = this.viewer(c, userId, access);
    const m = await this.prisma.comment.findFirst({
      where: { ...threadWhere(caseId), id: messageId },
      select: { id: true, authorId: true, hiddenAt: true, kind: true },
    });
    // A hidden message must look the same as a missing one to the other side.
    if (!m || !canSee(m, viewer, userId)) throw new AppError('NOT_FOUND', 'Message not found');
    if (m.authorId === userId || m.kind === 'SYSTEM')
      throw new AppError('PRECONDITION_FAILED', 'This message cannot be reported');
    const { count } = await this.prisma.commentReport.createMany({
      data: [{ commentId: m.id, reporterId: userId, reason: body.reason, note: body.note || null }],
      skipDuplicates: true,
    });
    if (count === 0) return { reported: true };
    await this.audit.record({
      action: 'chat.reported',
      entityType: 'Case',
      entityId: caseId,
      actorUserId: userId,
      onBehalfOfOrgId: c.organizationId,
      after: { messageId: m.id, reason: body.reason },
    });
    await this.notifications.notifyUsers(
      await this.moderatorIds(userId),
      'CHAT_REPORT',
      {
        caseRef: c.reference,
        who:
          viewer === 'customer' ? 'The doctor' : viewer === 'designer' ? 'The designer' : 'Staff',
        reason: CHAT_REPORT_LABELS[body.reason],
      },
      { caseId: c.id, data: { messageId: m.id, link: `/admin/chats/${c.id}` } },
    );
    return { reported: true };
  }

  /** Push the other side (throttled per case while they have an unread chat notification). */
  private async notifyCounterpart(c: CaseCtx, senderId: string, side: ChatViewer): Promise<void> {
    const to =
      side === 'customer'
        ? c.assignedDesignerId
          ? [c.assignedDesignerId]
          : []
        : [...new Set([c.prescriberUserId, c.createdById].filter((x): x is string => !!x))];
    const recipients: string[] = [];
    for (const uid of to) {
      if (uid === senderId) continue;
      const recent = await this.prisma.notification.count({
        where: {
          userId: uid,
          caseId: c.id,
          eventCode: 'CHAT_MESSAGE',
          readAt: null,
          createdAt: { gte: new Date(Date.now() - PUSH_QUIET_MS) },
        },
      });
      if (recent === 0) recipients.push(uid);
    }
    if (recipients.length === 0) return;
    await this.notifications.notifyUsers(
      recipients,
      'CHAT_MESSAGE',
      { caseRef: c.reference, from: side === 'customer' ? 'The doctor' : 'Your design team' },
      {
        organizationId: side === 'customer' ? null : c.organizationId,
        caseId: c.id,
        data: { screen: 'CaseChat' },
      },
    );
  }

  // ── attachments ────────────────────────────────────────────────────────

  async createAttachment(
    caseId: string,
    userId: string,
    body: ChatAttachmentUploadRequest,
  ): Promise<ChatAttachmentUploadResponse> {
    const c = await this.loadCase(caseId);
    if (!attachmentTypeAllowed(body.kind, body.contentType))
      throw new AppError(
        'VALIDATION_FAILED',
        body.kind === 'IMAGE' ? 'Images: JPG, PNG, WEBP or HEIC' : 'Unsupported audio format',
        [{ path: 'contentType', message: 'Not allowed' }],
      );
    const ext =
      extensionOf(body.fileName) ??
      (body.contentType.split('/')[1] ?? 'bin').replace(/^x-/, '').slice(0, 5);
    const count = await this.prisma.caseFile.count({ where: { caseId, slot: CHAT_SLOT } });
    const id = `chat_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const storageKey = buildStorageKey({
      organizationId: c.organizationId,
      caseId,
      area: 'originals',
      fileId: id,
      extension: ext,
    });
    const f = await this.prisma.caseFile.create({
      data: {
        id,
        caseId,
        kind: body.kind === 'VOICE' ? 'VOICE_NOTE' : 'ATTACHMENT',
        slot: CHAT_SLOT,
        storageKey,
        // The client's file name may carry a name / identity: not kept.
        originalName: null,
        displayName: `${c.reference}_chat_${count + 1}.${ext}`,
        contentType: body.contentType,
        sizeBytes: BigInt(body.sizeBytes),
        uploadStatus: 'PENDING',
        virusStatus: 'SKIPPED',
        processingStatus: 'READY',
        uploadedById: userId,
        meta: { chat: true, kind: body.kind } as Prisma.InputJsonValue,
      },
    });
    const ttl = 15 * 60;
    const uploadUrl = await this.storage.presignPut({
      key: storageKey,
      contentType: body.contentType,
      expiresInSeconds: ttl,
    });
    return {
      fileId: f.id,
      uploadUrl,
      headers: { 'content-type': body.contentType },
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  }

  private async claimAttachments(c: CaseCtx, userId: string, ids: string[], durationMs?: number) {
    const out: {
      fileId: string;
      kind: 'IMAGE' | 'VOICE';
      contentType: string | null;
      sizeBytes: number;
      durationMs: number | null;
    }[] = [];
    for (const id of [...new Set(ids)]) {
      const f = await this.prisma.caseFile.findFirst({
        where: { id, caseId: c.id, slot: CHAT_SLOT, uploadedById: userId, deletedAt: null },
      });
      if (!f) throw new AppError('NOT_FOUND', 'Attachment not found');
      let size = Number(f.sizeBytes);
      if (f.uploadStatus === 'PENDING') {
        const head = await this.storage.head(f.storageKey);
        if (!head) throw new AppError('PRECONDITION_FAILED', 'Upload the attachment first');
        if (head.sizeBytes > 10 * 1024 * 1024) {
          await this.storage.delete(f.storageKey).catch(() => undefined);
          throw new AppError('UNPROCESSABLE', 'Attachment is larger than 10 MB');
        }
        size = head.sizeBytes;
        await this.prisma.caseFile.update({
          where: { id: f.id },
          data: { uploadStatus: 'UPLOADED', sizeBytes: BigInt(size) },
        });
      } else if (f.uploadStatus !== 'UPLOADED') throw new AppError('CONFLICT', 'Attachment failed');
      const kind = f.kind === 'VOICE_NOTE' ? 'VOICE' : 'IMAGE';
      out.push({
        fileId: f.id,
        kind,
        contentType: f.contentType,
        sizeBytes: size,
        durationMs: kind === 'VOICE' ? (durationMs ?? null) : null,
      });
    }
    return out;
  }

  /** Signed URL for an attachment the caller may see. */
  async attachmentLink(
    fileId: string,
    userId: string,
    access: AccessContext,
  ): Promise<ChatAttachmentLink> {
    const f = await this.prisma.caseFile.findFirst({
      where: {
        id: fileId,
        // Photos and voice notes sent with a change request show in the chat too.
        slot: { in: [CHAT_SLOT, REVIEW_ATTACHMENT_SLOT] },
        deletedAt: null,
        uploadStatus: 'UPLOADED',
      },
    });
    if (!f) throw new AppError('NOT_FOUND', 'Attachment not found');
    const c = await this.loadCase(f.caseId);
    const viewer = this.viewer(c, userId, access);
    const msg = await this.prisma.comment.findFirst({
      where: {
        ...threadWhere(c.id),
        attachments: { array_contains: [{ fileId }] },
      },
      select: { authorId: true, hiddenAt: true },
    });
    if (!msg || !canSee(msg, viewer, userId))
      throw new AppError('NOT_FOUND', 'Attachment not found');
    const ttl = 5 * 60;
    const url = await this.storage.presignGet({
      key: f.storageKey,
      expiresInSeconds: ttl,
      downloadFileName: f.displayName,
    });
    return { url, expiresAt: new Date(Date.now() + ttl * 1000).toISOString() };
  }

  // ── AI helpers ─────────────────────────────────────────────────────────

  private async message(caseId: string, messageId: string, userId: string, viewer: ChatViewer) {
    const m = await this.prisma.comment.findFirst({
      where: { id: messageId, ...threadWhere(caseId) },
      select: { body: true, authorId: true, hiddenAt: true },
    });
    if (!m || !canSee(m, viewer, userId)) throw new AppError('NOT_FOUND', 'Message not found');
    return m;
  }

  private off(): never {
    throw new AppError('PRECONDITION_FAILED', 'AI helpers are switched off');
  }

  async clarify(caseId: string, messageId: string, userId: string, access: AccessContext) {
    const c = await this.loadCase(caseId);
    const viewer = this.viewer(c, userId, access);
    if (viewer === 'customer') throw new AppError('FORBIDDEN', 'Clarify is a design-team tool');
    const flags = await this.aiFlags(c.organizationId);
    if (!flags.clarify) this.off();
    const m = await this.message(caseId, messageId, userId, viewer);
    const checklist = await this.ai.clarify(m.body, { model: flags.model });
    if (!checklist) throw new AppError('SERVICE_UNAVAILABLE', 'AI is unavailable, try again');
    return { checklist };
  }

  async translate(
    caseId: string,
    messageId: string,
    userId: string,
    access: AccessContext,
    targetLanguage?: string,
  ) {
    const c = await this.loadCase(caseId);
    const viewer = this.viewer(c, userId, access);
    const flags = await this.aiFlags(c.organizationId);
    if (!flags.translate) this.off();
    const m = await this.message(caseId, messageId, userId, viewer);
    const language =
      targetLanguage ??
      (await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }))
        ?.locale ??
      'en';
    const text = await this.ai.translate(m.body, language, { model: flags.model });
    if (text == null) throw new AppError('SERVICE_UNAVAILABLE', 'AI is unavailable, try again');
    // A translation must not smuggle contact details back in.
    return { text: moderateChatMessage(text).masked, language };
  }

  async draftSummary(
    caseId: string,
    designVersionId: string,
    userId: string,
    access: AccessContext,
  ) {
    const c = await this.loadCase(caseId);
    this.viewer(c, userId, access);
    const flags = await this.aiFlags(c.organizationId);
    if (!flags.summary) this.off();
    const v = await this.prisma.designVersion.findFirst({
      where: { id: designVersionId, caseId },
      select: { number: true, notes: true },
    });
    if (!v) throw new AppError('NOT_FOUND', 'Design version not found');
    const prev = await this.prisma.designVersion.findFirst({
      where: { caseId, number: { lt: v.number } },
      orderBy: { number: 'desc' },
      select: { id: true, notes: true },
    });
    if (!prev) return { summary: 'First draft.' };
    const rev = await this.prisma.revision.findFirst({
      where: { caseId, designVersionId: prev.id },
      orderBy: { createdAt: 'desc' },
      select: { comment: true, categories: true },
    });
    const clean = (s: string | null | undefined) => (s ? moderateChatMessage(s).masked : null);
    const summary = await this.ai.draftSummary(
      {
        previousNotes: clean(prev.notes),
        changeRequest: rev ? clean(`${rev.categories.join(', ')} ${rev.comment}`.trim()) : null,
        newNotes: clean(v.notes),
      },
      { model: flags.model },
    );
    if (!summary) throw new AppError('SERVICE_UNAVAILABLE', 'AI is unavailable, try again');
    return { summary: moderateChatMessage(summary).masked };
  }
}
