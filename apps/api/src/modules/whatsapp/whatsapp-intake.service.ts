/**
 * WhatsApp intake (Phase 4): a dentist sends a scan (document / image) and a
 * line of text to our WhatsApp number -> a DRAFT case on their clinic with the
 * file attached, then a reply with a link to finish the order.
 *
 *  - Sender = the VERIFIED phone (E.164) on a UserIdentifier; nothing else
 *    identifies anyone. Unknown numbers get one polite sign-up reply per
 *    window (never a case).
 *  - Dedupe by WhatsApp message id (WebhookEvent provider=WHATSAPP), rate
 *    limit per sender (RateLimit table), all limits in whatsapp.intake.
 *  - Files go through the same rules as app uploads: extension allow-list,
 *    size limits, magic-byte sniffing, ZIP directory guards, de-identified
 *    storage keys and display names, DICOM -> de-identification job.
 *  - Further files / text within mergeWindowMinutes join the same draft.
 *  - Several clinics and none pinned: we reply with a numbered list and hold
 *    the files (per sender, clinicChoiceMinutes) until they answer "2" — or
 *    they say "clinic 2 crown 36" up front. The pick is remembered for
 *    rememberClinicHours (clinic-choice.ts).
 *  - Replies carry the case reference only (no PHI); message text is stored
 *    as a customer note on the case, never logged.
 *
 * the earlier app reuse: phone matching never guesses (lib/phone-match.ts "many" rule) —
 * we match only the one verified identifier, which is unique by index.
 */
import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { INPUT_FILE_KINDS, InputSlotSchema, maskPhone, translateText } from '@dd/shared';
import { z } from 'zod';
import { AppError } from '../../common/app-error';
import { type AccessContext } from '../../common/auth.decorators';
import { logger } from '../../common/logger';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import { JOB_QUEUE, type JobQueue } from '../../infra/jobs/job-queue';
import { JobRunner } from '../../infra/jobs/job-runner';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import { buildStorageKey, STORAGE, type Storage } from '../../infra/storage/storage';
import {
  WHATSAPP_CLIENT,
  type WhatsAppClient,
  waIdToE164,
} from '../../infra/whatsapp/whatsapp-client';
import { AnalyticsService } from '../analytics/analytics.service';
import { AuditService } from '../audit/audit.service';
import { CasesService } from '../cases/cases.service';
import { SettingsService } from '../config-centre/settings.service';
import { checkZipDirectory, sniffContent } from '../files/sniff';
import { RateLimiterService } from '../identity/rate-limiter.service';
import { AccessService } from '../orgs/access.service';
import { looksLikeDicom, ProcessingService } from '../processing/processing.service';
import {
  type ClinicDecision,
  clinicQuestion,
  decideClinic,
  readClinicChoiceState,
} from './clinic-choice';
import { reasonText, t } from './intake-i18n';
import { extensionFor, parseCaseHints, pickSlot } from './intake-parse';

export const WHATSAPP_INBOUND_JOB = 'whatsapp.inbound';
/** WhatsApp Cloud API media cap for documents. */
const WA_MAX_MEDIA = 100 * 1024 * 1024;

/** One inbound message as Meta sends it (entry[].changes[].value.messages[]). */
export interface WaInboundMessage {
  id: string;
  from: string;
  timestamp?: string;
  type: string;
  text?: { body: string };
  document?: {
    id: string;
    filename?: string;
    mime_type?: string;
    caption?: string;
    sha256?: string;
  };
  image?: { id: string; mime_type?: string; caption?: string; sha256?: string };
}

export interface WaWebhookBody {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: { messages?: WaInboundMessage[]; contacts?: { wa_id: string }[] };
    }[];
  }[];
}

export type IntakeOutcome =
  | 'duplicate'
  | 'disabled'
  | 'invalid_sender'
  | 'rate_limited'
  | 'unknown_sender'
  | 'no_clinic'
  | 'unsupported'
  | 'draft_created'
  | 'draft_updated'
  | 'file_rejected'
  /** Several clinics, none pinned: asked "which clinic?" and held the message. */
  | 'clinic_choice_asked'
  /** Another file while the question is open: held. */
  | 'clinic_choice_held'
  /** Answer we couldn't use: asked again. */
  | 'clinic_choice_invalid'
  /** Second bad answer or answer after the time limit: held files dropped. */
  | 'clinic_choice_expired'
  /** "clinic 2" on its own: remembered, nothing to add. */
  | 'clinic_chosen';

const PROCESSED_OUTCOMES: IntakeOutcome[] = [
  'draft_created',
  'draft_updated',
  'clinic_choice_asked',
  'clinic_choice_held',
  'clinic_chosen',
];

interface IntakeMedia {
  id: string;
  fileName?: string;
  mimeType?: string;
  sha256?: string;
}

/** One message's useful parts (text + at most one file). */
interface IntakeItem {
  messageId: string;
  text: string;
  media: IntakeMedia | null;
}

function itemOf(m: WaInboundMessage): IntakeItem {
  const text = (m.text?.body ?? m.document?.caption ?? m.image?.caption ?? '').trim();
  const media: IntakeMedia | null = m.document
    ? {
        id: m.document.id,
        fileName: m.document.filename,
        mimeType: m.document.mime_type,
        sha256: m.document.sha256,
      }
    : m.image
      ? { id: m.image.id, fileName: undefined, mimeType: m.image.mime_type, sha256: m.image.sha256 }
      : null;
  return { messageId: m.id, text, media };
}

interface Clinic {
  orgId: string;
  name: string;
  access: AccessContext;
}

export interface IntakeResult {
  outcome: IntakeOutcome;
  caseId: string | null;
  caseReference: string | null;
  replies: string[];
}

export function messagesOf(body: WaWebhookBody): WaInboundMessage[] {
  const out: WaInboundMessage[] = [];
  for (const e of body.entry ?? [])
    for (const c of e.changes ?? []) for (const m of c.value?.messages ?? []) out.push(m);
  return out;
}

@Injectable()
export class WhatsAppIntakeService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(WHATSAPP_CLIENT) private readonly wa: WhatsAppClient,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly runner: JobRunner,
    private readonly settings: SettingsService,
    private readonly limiter: RateLimiterService,
    private readonly access: AccessService,
    private readonly cases: CasesService,
    private readonly processing: ProcessingService,
    private readonly audit: AuditService,
    private readonly analytics: AnalyticsService,
  ) {}

  onModuleInit(): void {
    this.runner.register<{ message: WaInboundMessage }>(WHATSAPP_INBOUND_JOB, async (p) =>
      this.process(p.message),
    );
  }

  /**
   * Webhook path: record the message id (dedupe) and queue it, so Meta gets its
   * 200 fast even when a 100 MB scan has to be downloaded.
   */
  async enqueueWebhook(body: WaWebhookBody): Promise<{ queued: number; duplicates: number }> {
    let queued = 0;
    let duplicates = 0;
    for (const m of messagesOf(body)) {
      if (!m?.id || !m.from) continue;
      if (!(await this.claim(m))) {
        duplicates++;
        continue;
      }
      await this.queue.enqueue(
        WHATSAPP_INBOUND_JOB,
        { message: m },
        { dedupeKey: `wa:${m.id}`, maxAttempts: 3 },
      );
      queued++;
    }
    if (queued)
      await this.scheduler
        .wake({ at: new Date(), types: [WHATSAPP_INBOUND_JOB], reason: WHATSAPP_INBOUND_JOB })
        .catch(() => undefined);
    return { queued, duplicates };
  }

  /** First sight of a message id wins; returns false for a duplicate delivery. */
  private async claim(m: WaInboundMessage): Promise<boolean> {
    const seen = await this.prisma.webhookEvent.findUnique({
      where: { provider_eventId: { provider: 'WHATSAPP', eventId: m.id } },
      select: { id: true },
    });
    if (seen) return false;
    try {
      await this.prisma.webhookEvent.create({
        data: {
          provider: 'WHATSAPP',
          eventId: m.id,
          type: `whatsapp.${m.type}`,
          status: 'RECEIVED',
        },
      });
      return true;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return false;
      throw e;
    }
  }

  /** Dev simulator / tests: claim + process inline. */
  async handleInline(m: WaInboundMessage): Promise<IntakeResult> {
    if (!(await this.claim(m)))
      return { outcome: 'duplicate', caseId: null, caseReference: null, replies: [] };
    return this.process(m);
  }

  /** Job handler. Marks the WebhookEvent row with the outcome. */
  async process(m: WaInboundMessage): Promise<IntakeResult> {
    const result: IntakeResult = {
      outcome: 'unsupported',
      caseId: null,
      caseReference: null,
      replies: [],
    };
    try {
      await this.run(m, result);
      await this.mark(
        m.id,
        PROCESSED_OUTCOMES.includes(result.outcome) ? 'PROCESSED' : 'IGNORED',
        result.outcome,
      );
    } catch (e) {
      await this.mark(m.id, 'FAILED', (e as Error).message);
      logger().event(
        'error',
        'whatsapp intake failed',
        { messageId: m.id, error: (e as Error).message },
        'WhatsApp',
      );
      throw e;
    }
    return result;
  }

  private async mark(eventId: string, status: string, note: string): Promise<void> {
    await this.prisma.webhookEvent
      .updateMany({
        where: { provider: 'WHATSAPP', eventId },
        data: { status, processedAt: new Date(), error: note.slice(0, 500) },
      })
      .catch(() => undefined);
  }

  private async reply(to: string, body: string, result: IntakeResult): Promise<void> {
    result.replies.push(body);
    try {
      await this.wa.sendText(to, body);
    } catch (e) {
      logger().event(
        'warn',
        'whatsapp reply failed',
        { to: maskPhone(to), error: (e as Error).message },
        'WhatsApp',
      );
    }
  }

  /** Saved language of the verified dentist behind a number (English when unknown). */
  private async localeFor(phone: string): Promise<string> {
    const u = await this.prisma.userIdentifier
      .findFirst({
        where: { type: 'PHONE', value: phone, verifiedAt: { not: null } },
        select: { user: { select: { locale: true } } },
      })
      .catch(() => null);
    return u?.user.locale ?? 'en';
  }

  private webBase(cfg: { webBaseUrl?: string }): string {
    return (cfg.webBaseUrl || this.config.PUBLIC_WEB_URL).replace(/\/+$/, '');
  }

  private async run(m: WaInboundMessage, result: IntakeResult): Promise<void> {
    const cfg = await this.settings.get('whatsapp.intake');
    if (!cfg.enabled) {
      result.outcome = 'disabled';
      return;
    }
    const phone = waIdToE164(m.from);
    if (!phone) {
      result.outcome = 'invalid_sender';
      return;
    }
    const rate = await this.limiter.hit(phone, 'wa.inbound', cfg.maxMessagesPerHour, 3600);
    if (!rate.allowed) {
      result.outcome = 'rate_limited';
      if (rate.count === cfg.maxMessagesPerHour + 1)
        await this.reply(phone, t(await this.localeFor(phone), 'rateLimited'), result);
      return;
    }
    const base = this.webBase(cfg);
    const ident = await this.prisma.userIdentifier.findFirst({
      where: { type: 'PHONE', value: phone, verifiedAt: { not: null } },
      select: { userId: true, user: { select: { name: true, status: true, locale: true } } },
    });
    if (!ident || ident.user.status !== 'ACTIVE') {
      result.outcome = 'unknown_sender';
      const once = await this.limiter.hit(
        phone,
        'wa.unknown_reply',
        1,
        cfg.unknownReplyEveryHours * 3600,
      );
      if (once.allowed) {
        const product = (await this.settings.get('branding')).productName;
        await this.reply(
          phone,
          // Unknown number: no language known, so English.
          t('en', 'unknownSender', { product, url: cfg.signupUrl || `${base}/login` }),
          result,
        );
      }
      return;
    }
    const userId = ident.userId;
    const locale = ident.user.locale;
    const clinics = await this.clinics(userId);
    if (!clinics.length) {
      result.outcome = 'no_clinic';
      await this.reply(phone, t(locale, 'noClinic', { url: `${base}/app` }), result);
      return;
    }

    const item = itemOf(m);
    if (!item.media && m.type !== 'text') {
      result.outcome = 'unsupported';
      await this.reply(phone, t(locale, 'unsupported'), result);
      return;
    }

    // Which clinic: the only one, "clinic N", the remembered pick, or ask.
    const decision = await this.decideClinic(userId, clinics, m, item, cfg);
    const names = (ids: string[]) =>
      ids.map((id) => clinics.find((c) => c.orgId === id)?.name ?? 'Clinic');
    const expiredNote = (n: number) =>
      t(locale, n === 1 ? 'expiredOne' : 'expiredMany', {
        n,
        minutes: cfg.clinicChoiceMinutes,
      });
    switch (decision.kind) {
      case 'ask':
        result.outcome = 'clinic_choice_asked';
        if (decision.expiredDropped)
          await this.reply(phone, expiredNote(decision.expiredDropped), result);
        await this.reply(
          phone,
          clinicQuestion(names(decision.orgIds), cfg.clinicChoiceMinutes, false, locale),
          result,
        );
        return;
      case 'held':
        result.outcome = 'clinic_choice_held';
        return;
      case 'reask':
        result.outcome = 'clinic_choice_invalid';
        await this.reply(
          phone,
          clinicQuestion(names(decision.orgIds), cfg.clinicChoiceMinutes, true, locale),
          result,
        );
        return;
      case 'expired':
        result.outcome = 'clinic_choice_expired';
        await this.reply(
          phone,
          decision.reason === 'timeout' ? expiredNote(decision.dropped) : t(locale, 'stillUnclear'),
          result,
        );
        return;
      case 'deliver':
        break;
    }
    const clinic = clinics.find((c) => c.orgId === decision.orgId)!;
    if (decision.expiredDropped)
      await this.reply(phone, expiredNote(decision.expiredDropped), result);
    const items = [...decision.held.map(itemOf), { ...item, text: decision.text }].filter(
      (i) => i.text || i.media,
    );
    if (!items.length) {
      result.outcome = 'clinic_chosen';
      await this.reply(
        phone,
        cfg.rememberClinicHours > 0
          ? t(locale, 'clinicChosenRemember', {
              hours: cfg.rememberClinicHours,
              clinic: clinic.name,
            })
          : t(locale, 'clinicChosen', { clinic: clinic.name }),
        result,
      );
      return;
    }
    await this.deliver(
      {
        phone,
        userId,
        userName: ident.user.name,
        locale,
        base,
        cfg,
        clinic,
        multiClinic: clinics.length > 1,
        picked: decision.picked,
        triggerMessageId: m.id,
      },
      items,
      result,
    );
  }

  /**
   * Read + update the sender's clinic-choice state (User.notificationPrefs.whatsappIntake)
   * under a row lock, so files arriving together can't open two questions.
   */
  private async decideClinic(
    userId: string,
    clinics: Clinic[],
    m: WaInboundMessage,
    item: IntakeItem,
    cfg: { clinicChoiceMinutes: number; rememberClinicHours: number },
  ): Promise<ClinicDecision> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const u = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { notificationPrefs: true },
      });
      const prefs =
        u.notificationPrefs &&
        typeof u.notificationPrefs === 'object' &&
        !Array.isArray(u.notificationPrefs)
          ? (u.notificationPrefs as Record<string, unknown>)
          : {};
      const before = readClinicChoiceState(prefs.whatsappIntake);
      const out = decideClinic({
        state: before,
        clinicIds: clinics.map((c) => c.orgId),
        message: m,
        text: item.text,
        hasMedia: Boolean(item.media),
        now: new Date(),
        cfg,
      });
      if (JSON.stringify(out.state) !== JSON.stringify(before))
        await tx.user.update({
          where: { id: userId },
          data: {
            notificationPrefs: {
              ...prefs,
              whatsappIntake: out.state,
            } as unknown as Prisma.InputJsonValue,
          },
        });
      return out.decision;
    });
  }

  /** Put one or more messages (held files + this one) into the clinic's WhatsApp draft; one reply. */
  private async deliver(
    ctx: {
      phone: string;
      userId: string;
      userName: string | null;
      locale: string | null;
      base: string;
      cfg: {
        mergeWindowMinutes: number;
        defaultCaseTypeCode: string;
        defaultTierCode: string;
        rememberClinicHours: number;
      };
      clinic: Clinic;
      multiClinic: boolean;
      picked: boolean;
      triggerMessageId: string;
    },
    items: IntakeItem[],
    result: IntakeResult,
  ): Promise<void> {
    const { phone, userId, base, cfg, clinic, locale } = ctx;
    const access = clinic.access;
    // Join the draft this sender started within the merge window, else start one.
    const since = new Date(Date.now() - cfg.mergeWindowMinutes * 60_000);
    let draft = await this.prisma.case.findFirst({
      where: {
        createdById: userId,
        organizationId: clinic.orgId,
        intakeChannel: 'WHATSAPP',
        status: 'DRAFT',
        updatedAt: { gte: since },
      },
      orderBy: { updatedAt: 'desc' },
      include: { caseType: true, teeth: { select: { fdi: true } } },
    });
    const caseTypes = await this.prisma.caseType.findMany({
      where: { enabled: true },
      select: { code: true, name: true },
    });
    const hints = parseCaseHints(
      items
        .map((i) => i.text)
        .filter(Boolean)
        .join(' '),
      caseTypes,
    );
    let created = false;
    if (!draft) {
      const caseId = await this.createDraft(userId, access, hints, cfg);
      draft = await this.prisma.case.findUniqueOrThrow({
        where: { id: caseId },
        include: { caseType: true, teeth: { select: { fdi: true } } },
      });
      created = true;
      await this.analytics.emit(
        'whatsapp_intake_draft',
        { case_id: caseId, media: items.length },
        { userId, orgId: draft.organizationId, key: caseId },
      );
    } else if (hints.teeth.length && draft.teeth.length === 0) {
      await this.cases
        .updateDraft(userId, draft.id, access, {
          teeth: hints.teeth.map((fdi) => ({ fdi, role: 'PREP' })),
        })
        .catch(() => undefined);
    }
    result.caseId = draft.id;
    result.caseReference = draft.reference;
    for (const it of items)
      if (it.text)
        await this.cases.addNote(userId, draft.id, access, {
          body: `Sent on WhatsApp: ${it.text}`.slice(0, 4000),
          visibility: 'CUSTOMER',
        });
    const link = `${base}/app/cases/${draft.id}`;
    const accepted: string[] = [];
    const rejected: string[] = [];
    for (const it of items) {
      if (!it.media) continue;
      const r = await this.attach(draft, userId, it.messageId, it.media);
      if (r.ok) accepted.push(r.displayName);
      else
        rejected.push(
          `${it.media.fileName ? ` (${it.media.fileName})` : ''}: ${reasonText(locale, r.reason)}`,
        );
    }
    await this.touch(draft.id);
    const where = ctx.multiClinic ? t(locale, 'forClinic', { clinic: clinic.name }) : '';
    const remembered =
      ctx.picked && cfg.rememberClinicHours > 0
        ? t(locale, 'remembered', { clinic: clinic.name, hours: cfg.rememberClinicHours })
        : '';
    if (rejected.length && !accepted.length) {
      result.outcome = created ? 'draft_created' : 'file_rejected';
      await this.reply(
        phone,
        `${t(locale, rejected.length === 1 ? 'rejectedOne' : 'rejectedMany', { details: rejected.join(';') })}${created ? t(locale, 'draftStartedSuffix', { ref: draft.reference, where, link }) : ''}${remembered}`,
        result,
      );
      return;
    }
    result.outcome = created ? 'draft_created' : 'draft_updated';
    const name = ctx.userName ? ` ${ctx.userName}` : '';
    const fileLine = accepted.join(', ');
    const media = accepted.length > 0;
    const caseType = translateText(
      draft.caseType.translations,
      locale,
      'name',
      draft.caseType.name,
    );
    const p = { name, ref: draft.reference, caseType, where, files: fileLine, link };
    const msg = created
      ? media
        ? t(locale, 'createdWithFiles', { ...p, minutes: cfg.mergeWindowMinutes })
        : t(locale, 'createdNoFiles', p)
      : media
        ? t(locale, 'addedFiles', p)
        : t(locale, 'addedNote', p);
    const skipped = rejected.length
      ? t(locale, rejected.length === 1 ? 'skippedOne' : 'skippedMany', {
          n: rejected.length,
          details: rejected.join(';'),
        })
      : '';
    await this.reply(phone, `${msg}${skipped}${remembered}`, result);
    await this.audit.record({
      action: created ? 'case.whatsapp.draft_created' : 'case.whatsapp.message_added',
      entityType: 'Case',
      entityId: draft.id,
      actorUserId: userId,
      onBehalfOfOrgId: draft.organizationId,
      after: {
        messageId: ctx.triggerMessageId,
        messages: items.length,
        files: accepted.length,
        text: items.some((i) => i.text),
        clinicPicked: ctx.picked,
      },
    });
  }

  private async touch(caseId: string): Promise<void> {
    await this.prisma.case.update({ where: { id: caseId }, data: { updatedAt: new Date() } });
  }

  /**
   * Customer orgs the dentist can order for (case.create + file.upload), sorted
   * by name: that order is the numbering in "which clinic?" and "clinic N".
   */
  private async clinics(userId: string): Promise<Clinic[]> {
    const orgIds = await this.access.customerOrgIds(userId);
    const eligible: AccessContext[] = [];
    for (const orgId of orgIds) {
      const a = await this.access.forOrg(userId, orgId);
      if (a.member && a.permissions.has('case.create') && a.permissions.has('file.upload'))
        eligible.push({ orgId, permissions: a.permissions, isStaff: false });
    }
    if (!eligible.length) return [];
    const orgs = await this.prisma.organization.findMany({
      where: { id: { in: eligible.map((e) => e.orgId!) } },
      select: { id: true, displayName: true },
    });
    const name = new Map(orgs.map((o) => [o.id, o.displayName]));
    return eligible
      .map((a) => ({ orgId: a.orgId!, name: name.get(a.orgId!) ?? 'Clinic', access: a }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.orgId.localeCompare(b.orgId));
  }

  private async createDraft(
    userId: string,
    access: AccessContext,
    hints: { caseTypeCode?: string; tierCode?: string; teeth: number[] },
    cfg: { defaultCaseTypeCode: string; defaultTierCode: string },
  ): Promise<string> {
    const attempts = [
      { caseTypeCode: hints.caseTypeCode, tierCode: hints.tierCode, teeth: hints.teeth },
      { caseTypeCode: hints.caseTypeCode, tierCode: hints.tierCode, teeth: [] },
      { caseTypeCode: undefined, tierCode: undefined, teeth: [] },
    ];
    let last: unknown;
    for (const a of attempts) {
      try {
        const r = await this.cases.createOrder(
          userId,
          access,
          [
            {
              caseTypeCode: a.caseTypeCode ?? cfg.defaultCaseTypeCode,
              tierCode: a.tierCode ?? cfg.defaultTierCode,
              teeth: a.teeth.map((fdi) => ({ fdi, role: 'PREP' })),
              rx: {},
            },
          ],
          { channel: 'WHATSAPP', allowNoTeeth: true },
        );
        return r.cases[0]!.id;
      } catch (e) {
        // Parsed hints didn't fit the case type (e.g. a bridge needs consecutive teeth): relax.
        if (!(e instanceof AppError) || e.code !== 'VALIDATION_FAILED') throw e;
        last = e;
      }
    }
    throw last;
  }

  /** Server-side twin of FilesService.complete for media we fetch ourselves. */
  private async attach(
    c: { id: string; reference: string; organizationId: string; caseType: { inputs: unknown } },
    userId: string,
    messageId: string,
    media: { id: string; fileName?: string; mimeType?: string; sha256?: string },
  ): Promise<{ ok: true; displayName: string } | { ok: false; reason: string }> {
    const ext = extensionFor(media.fileName, media.mimeType);
    const allowed = (await this.settings.get('files.allowedExtensions')).input;
    if (!ext || !allowed.includes(ext))
      return { ok: false, reason: 'this file type is not accepted' };
    const rules = await this.settings.get('files.rules');
    let file: { bytes: Buffer; mimeType: string; sha256?: string };
    try {
      file = await this.wa.downloadMedia(media.id, Math.min(rules.maxFileBytes, WA_MAX_MEDIA));
    } catch (e) {
      return {
        ok: false,
        reason: /too large/i.test((e as Error).message)
          ? 'it is too large'
          : 'we could not download it',
      };
    }
    const size = file.bytes.length;
    if (size === 0) return { ok: false, reason: 'the file is empty' };
    const sha = createHash('sha256').update(file.bytes).digest('hex');
    // Meta's hash is hex; anything else (e.g. base64) is not compared.
    if (file.sha256 && /^[a-f0-9]{64}$/i.test(file.sha256) && file.sha256.toLowerCase() !== sha)
      return { ok: false, reason: 'the file was corrupted in transit' };
    const used = await this.prisma.caseFile.aggregate({
      where: { caseId: c.id, deletedAt: null, uploadStatus: { in: ['UPLOADED', 'PENDING'] } },
      _sum: { sizeBytes: true },
    });
    if (Number(used._sum.sizeBytes ?? 0n) + size > rules.maxCaseBytes)
      return { ok: false, reason: 'this case has reached its upload limit' };
    // Magic bytes must match the extension; executables/scripts refused (same as app uploads).
    const sniff = sniffContent(ext, file.bytes.subarray(0, 64 * 1024), size);
    if (!sniff.ok) return { ok: false, reason: sniff.reason };
    if (ext === 'zip' || ext === '3mf') {
      const zip = checkZipDirectory(file.bytes.subarray(Math.max(0, size - 2 * 1024 * 1024)), size);
      if (!zip.ok) return { ok: false, reason: zip.reason };
    }
    const slots = z.array(InputSlotSchema).catch([]).parse(c.caseType.inputs);
    const counts = await this.prisma.caseFile.groupBy({
      by: ['slot'],
      where: { caseId: c.id, deletedAt: null, uploadStatus: { in: ['UPLOADED', 'PENDING'] } },
      _count: { _all: true },
    });
    const filled: Record<string, number> = {};
    for (const r of counts) if (r.slot) filled[r.slot] = r._count._all;
    const slot = pickSlot(slots, ext, filled);
    const image = ['jpg', 'jpeg', 'png', 'heic'].includes(ext);
    const kind = slot?.kinds[0] ?? (image ? 'PHOTO' : 'ATTACHMENT');
    if (!INPUT_FILE_KINDS.includes(kind as never)) return { ok: false, reason: 'unsupported file' };
    const key = buildStorageKey({
      organizationId: c.organizationId,
      caseId: c.id,
      area: 'originals',
      fileId: randomUUID().replace(/-/g, ''),
      extension: ext,
    });
    await this.storage.putObject(key, file.bytes, file.mimeType || 'application/octet-stream');
    const n = (await this.prisma.caseFile.count({ where: { caseId: c.id, kind } })) + 1;
    const displayName = `${c.reference}_${(slot?.code ?? kind).toLowerCase()}_${n}.${ext}`;
    const row = await this.prisma.caseFile.create({
      data: {
        caseId: c.id,
        kind,
        slot: slot?.code ?? null,
        storageKey: key,
        originalName: media.fileName ?? null,
        displayName,
        contentType: file.mimeType || null,
        sizeBytes: BigInt(size),
        sha256: sha,
        uploadStatus: 'UPLOADED',
        virusStatus: 'SKIPPED',
        processingStatus: 'READY',
        isOriginal: true,
        uploadedById: userId,
        meta: { source: 'WHATSAPP', messageId },
      },
    });
    await this.audit.record({
      action: 'file.uploaded',
      entityType: 'CaseFile',
      entityId: row.id,
      actorUserId: userId,
      onBehalfOfOrgId: c.organizationId,
      after: {
        caseId: c.id,
        kind,
        slot: slot?.code ?? null,
        sizeBytes: size,
        sha256: sha,
        via: 'WHATSAPP',
      },
    });
    if (looksLikeDicom(kind, key, file.bytes.subarray(0, 64 * 1024)))
      await this.processing.enqueueDicom(row.id);
    return { ok: true, displayName };
  }
}
