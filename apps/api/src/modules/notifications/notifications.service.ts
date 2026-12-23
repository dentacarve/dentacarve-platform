/**
 * In-app inbox + push + email for account/case events (FR-150..FR-156).
 * The Notification row is the source of truth (the earlier app user-notifications.ts);
 * push/email are best-effort and never fail the calling action. Every
 * channel attempt is logged in NotificationDispatch; dead push tokens are
 * pruned (the earlier app lib/push.ts).
 *
 * Phase 4: per-user preferences (User.notificationPrefs: push / email) and a
 * WhatsApp channel — template messages mapped per event in whatsapp.events,
 * sent only when the platform channel is on, the user opted in (latest
 * WHATSAPP ConsentRecord) and has a verified phone.
 */
import { Inject, Injectable } from '@nestjs/common';
import { type Prisma } from '@prisma/client';
import {
  type AppLocale,
  matchAppLocale,
  translateText,
  type MarkReadRequest,
  type NotificationDto,
  type NotificationListQuery,
  type Paginated,
  type RegisterPushDeviceRequest,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { logger } from '../../common/logger';
import { PRISMA, type Db } from '../../db/prisma.module';
import { EMAIL_SENDER, type EmailSender } from '../../infra/email/email-sender';
import { PUSH_SENDER, type PushSender } from '../../infra/push/push-sender';
import { WHATSAPP_CLIENT, type WhatsAppClient } from '../../infra/whatsapp/whatsapp-client';
import { SettingsService } from '../config-centre/settings.service';
import { emailHtml } from './email-layout';
import {
  localizedDefault,
  MANDATORY_EMAIL_EVENTS,
  type NotificationChannel,
  substitute,
  templateDef,
} from './templates';

/** WhatsApp sends to try, in order: the user's language variant, then the default. */
export function whatsappTemplateChoices(
  m: {
    templateName: string;
    language: string;
    byLocale?: Record<string, { language: string; templateName?: string }>;
  },
  locale: string | null | undefined,
): { templateName: string; language: string }[] {
  const base = { templateName: m.templateName, language: m.language };
  const l = matchAppLocale(locale);
  const v = l && l !== 'en' ? m.byLocale?.[l] : undefined;
  if (!v) return [base];
  const own = { templateName: v.templateName ?? m.templateName, language: v.language };
  return own.templateName === base.templateName && own.language === base.language
    ? [base]
    : [own, base];
}

/** Stored in User.notificationPrefs (JSON). Missing keys = on. */
export interface StoredNotificationPrefs {
  push?: boolean;
  email?: boolean;
}

export function readPrefs(v: unknown): StoredNotificationPrefs {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    push: typeof o.push === 'boolean' ? o.push : undefined,
    email: typeof o.email === 'boolean' ? o.email : undefined,
  };
}

export interface Rendered {
  title: string;
  body: string;
  version: number | null;
  /** Language the text is in (for the e-mail layout direction). */
  locale?: AppLocale;
  productName?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(PUSH_SENDER) private readonly push: PushSender,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    @Inject(WHATSAPP_CLIENT) private readonly whatsapp: WhatsAppClient,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Text for one event × channel in the user's language; null when the
   * channel is switched off for the event. Precedence: DB override in that
   * language > built-in text in that language (templates.i18n.ts) > English.
   * An English override switched off mutes every language that has no row
   * of its own.
   */
  async render(
    eventCode: string,
    channel: NotificationChannel,
    vars: Record<string, string>,
    locale: string | null = 'en',
  ): Promise<Rendered | null> {
    const def = templateDef(eventCode);
    if (!def) throw new Error(`Unknown notification event ${eventCode}`);
    const loc: AppLocale = matchAppLocale(locale) ?? 'en';
    type Row = {
      locale: string;
      subject: string | null;
      body: string;
      active: boolean;
      version: number;
    };
    let rows: Row[] = [];
    try {
      rows = await this.prisma.notificationTemplate.findMany({
        where: { eventCode, channel, locale: { in: [...new Set([loc, 'en'])] } },
        select: { locale: true, subject: true, body: true, active: true, version: true },
      });
    } catch (e) {
      logger().warn(
        `[notifications] override lookup failed, using default: ${(e as Error).message}`,
        'Notifications',
      );
    }
    const own = rows.find((r) => r.locale === loc) ?? null;
    const en = rows.find((r) => r.locale === 'en') ?? null;
    if (own && !own.active) return null;
    if (!own && en && !en.active) return null;
    if (!own && !en && !def.channels.includes(channel)) return null;
    const builtIn = localizedDefault(def, loc);
    const productName = (await this.settings.get('branding')).productName;
    const v = { productName, ...vars };
    return {
      title: substitute(own?.subject?.trim() || builtIn.title, v),
      body: substitute(own?.body?.trim() || builtIn.body, v),
      version: own?.version ?? null,
      locale: loc,
      productName,
    };
  }

  /**
   * Admin-entered names inside variables (case type, plan) in the user's
   * language — callers pass the English name. Cached briefly. Never throws.
   */
  private nameCache: { at: number; map: Map<string, unknown> } | null = null;
  async localizeVars(
    vars: Record<string, string>,
    locale: string | null | undefined,
  ): Promise<Record<string, string>> {
    const loc = matchAppLocale(locale) ?? 'en';
    const out = vars.reasonCode ? await this.holdReason(vars, loc) : vars;
    if (loc === 'en' || (!out.caseType && !out.planName)) return out;
    vars = out;
    try {
      if (!this.nameCache || Date.now() - this.nameCache.at > 60_000) {
        const [types, plans] = await Promise.all([
          this.prisma.caseType.findMany({ select: { name: true, translations: true } }),
          this.prisma.plan.findMany({ select: { name: true, translations: true } }),
        ]);
        const map = new Map<string, unknown>();
        for (const r of [...types, ...plans]) if (r.translations) map.set(r.name, r.translations);
        this.nameCache = { at: Date.now(), map };
      }
      const out = { ...vars };
      for (const k of ['caseType', 'planName'] as const) {
        const name = out[k];
        if (name) out[k] = translateText(this.nameCache.map.get(name), loc, 'name', name);
      }
      return out;
    } catch {
      return vars;
    }
  }

  /** A hold reason code (CLARIFICATION, POOR_SCAN…) → its admin-set name in the user's language. */
  private async holdReason(
    vars: Record<string, string>,
    loc: string,
  ): Promise<Record<string, string>> {
    const { reasonCode, ...rest } = vars;
    try {
      const item = await this.prisma.referenceListItem.findUnique({
        where: { listCode_code: { listCode: 'HOLD_REASON', code: reasonCode! } },
        select: { label: true, translations: true },
      });
      if (item)
        return { ...rest, reason: translateText(item.translations, loc, 'label', item.label) };
    } catch {
      /* keep the default wording */
    }
    return rest;
  }

  private async dispatchLog(data: Prisma.NotificationDispatchUncheckedCreateInput): Promise<void> {
    await this.prisma.notificationDispatch.create({ data }).catch((e: unknown) => {
      logger().warn(
        `[notifications] dispatch log failed: ${(e as Error).message}`,
        'Notifications',
      );
    });
  }

  /** Notify users of an event on every enabled channel. Never throws. */
  async notifyUsers(
    userIds: string[],
    eventCode: string,
    vars: Record<string, string>,
    ctx: {
      organizationId?: string | null;
      caseId?: string | null;
      data?: Record<string, string>;
    } = {},
  ): Promise<void> {
    const unique = [...new Set(userIds)];
    for (const userId of unique) {
      try {
        await this.notifyOne(userId, eventCode, vars, ctx);
      } catch (e) {
        logger().event(
          'error',
          'notify failed',
          { eventCode, error: (e as Error).message },
          'Notifications',
        );
      }
    }
  }

  private async notifyOne(
    userId: string,
    eventCode: string,
    rawVars: Record<string, string>,
    ctx: { organizationId?: string | null; caseId?: string | null; data?: Record<string, string> },
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        locale: true,
        countryCode: true,
        status: true,
        notificationPrefs: true,
        identifiers: {
          where: { verifiedAt: { not: null } },
          select: { type: true, value: true },
        },
        pushDevices: { where: { disabledAt: null }, select: { token: true } },
      },
    });
    if (!user || user.status !== 'ACTIVE') return;
    const channels = await this.settings.get('notifications.channels', {
      COUNTRY: user.countryCode ?? undefined,
      ORGANIZATION: ctx.organizationId ?? undefined,
    });
    const data: Record<string, string> = {
      kind: eventCode,
      ...(ctx.caseId ? { caseId: ctx.caseId } : {}),
      ...(ctx.organizationId ? { organizationId: ctx.organizationId } : {}),
      ...ctx.data,
    };

    const vars = await this.localizeVars(rawVars, user.locale);
    let notificationId: string | null = null;
    const inApp = await this.render(eventCode, 'IN_APP', vars, user.locale);
    if (inApp) {
      const n = await this.prisma.notification.create({
        data: {
          userId,
          organizationId: ctx.organizationId ?? null,
          caseId: ctx.caseId ?? null,
          eventCode,
          title: inApp.title,
          body: inApp.body,
          data,
        },
      });
      notificationId = n.id;
      await this.dispatchLog({
        notificationId,
        userId,
        channel: 'IN_APP',
        eventCode,
        templateVersion: inApp.version,
        status: 'SENT',
        provider: 'DB',
        attempts: 1,
        sentAt: new Date(),
      });
    }

    const prefs = readPrefs(user.notificationPrefs);
    if (channels.push && prefs.push !== false && user.pushDevices.length > 0) {
      const p = await this.render(eventCode, 'PUSH', vars, user.locale);
      if (p) {
        const tokens = user.pushDevices.map((d) => d.token);
        const results = await this.push.send(tokens, {
          title: p.title,
          body: p.body,
          data: { ...data, ...(notificationId ? { notificationId } : {}) },
        });
        const dead = results.filter((r) => r.dead).map((r) => r.token);
        if (dead.length)
          await this.prisma.pushDevice.deleteMany({ where: { token: { in: dead } } });
        const ok = results.filter((r) => r.ok).length;
        await this.dispatchLog({
          notificationId,
          userId,
          channel: 'PUSH',
          eventCode,
          templateVersion: p.version,
          status: ok > 0 ? 'SENT' : 'FAILED',
          provider: this.push.provider,
          providerResponse: { attempted: tokens.length, succeeded: ok, cleanedUp: dead.length },
          attempts: 1,
          error: ok > 0 ? null : (results[0]?.error ?? null),
          sentAt: ok > 0 ? new Date() : null,
        });
      }
    }

    const to = user.identifiers.find((i) => i.type === 'EMAIL')?.value;
    if (channels.email && to && (prefs.email !== false || MANDATORY_EMAIL_EVENTS.has(eventCode))) {
      const e = await this.render(eventCode, 'EMAIL', vars, user.locale);
      if (e) await this.sendEmail(to, e, eventCode, userId, notificationId);
    }

    const phone = user.identifiers.find((i) => i.type === 'PHONE')?.value;
    if (channels.whatsapp && phone)
      await this.sendWhatsApp(
        userId,
        phone,
        user.countryCode,
        user.locale,
        eventCode,
        vars,
        notificationId,
      );
  }

  /** Latest WHATSAPP consent row decides (append-only consent log). */
  async whatsappOptedIn(userId: string): Promise<boolean> {
    const c = await this.prisma.consentRecord.findFirst({
      where: { userId, kind: 'WHATSAPP' },
      orderBy: { createdAt: 'desc' },
      select: { granted: true },
    });
    return Boolean(c?.granted);
  }

  /**
   * WhatsApp template for one event (mapping in whatsapp.events). Meta
   * templates are approved per language: the user's locale picks the
   * byLocale variant (language code + optional template name); when that send
   * fails (e.g. the translation is not approved yet) we retry once in the
   * default language. Never throws.
   */
  private async sendWhatsApp(
    userId: string,
    phone: string,
    countryCode: string | null,
    locale: string | null,
    eventCode: string,
    vars: Record<string, string>,
    notificationId: string | null,
  ): Promise<void> {
    const map = await this.settings.get('whatsapp.events', { COUNTRY: countryCode ?? undefined });
    const m = map[eventCode];
    const def = templateDef(eventCode);
    if (!m?.enabled || !def) return;
    if (!(await this.whatsappOptedIn(userId))) return;
    // A DB template row for WHATSAPP switched off also mutes the event (config centre).
    const o = await this.prisma.notificationTemplate
      .findFirst({ where: { eventCode, channel: 'WHATSAPP' }, select: { active: true } })
      .catch(() => null);
    if (o && !o.active) return;
    const productName = (await this.settings.get('branding')).productName;
    const v: Record<string, string> = { productName, ...vars };
    const bodyParams = def.variables.map((name) => v[name] ?? '');
    const attempts = whatsappTemplateChoices(m, locale);
    let lastError: Error | null = null;
    for (const a of attempts) {
      try {
        const res = await this.whatsapp.sendTemplate(phone, {
          name: a.templateName,
          language: a.language,
          bodyParams,
        });
        await this.dispatchLog({
          notificationId,
          userId,
          channel: 'WHATSAPP',
          eventCode,
          status: 'SENT',
          provider: this.whatsapp.provider,
          providerResponse: {
            template: a.templateName,
            language: a.language,
            ...(res.id ? { id: res.id } : {}),
          },
          attempts: attempts.indexOf(a) + 1,
          sentAt: new Date(),
        });
        return;
      } catch (err) {
        lastError = err as Error;
      }
    }
    await this.dispatchLog({
      notificationId,
      userId,
      channel: 'WHATSAPP',
      eventCode,
      status: 'FAILED',
      provider: this.whatsapp.provider,
      providerResponse: { template: m.templateName },
      attempts: attempts.length,
      error: (lastError?.message ?? 'send failed').slice(0, 500),
    });
  }

  private async sendEmail(
    to: string,
    r: Rendered,
    eventCode: string,
    userId: string | null,
    notificationId: string | null,
  ) {
    try {
      const res = await this.email.send({
        to,
        subject: r.title,
        text: r.body,
        html: emailHtml({
          title: r.title,
          body: r.body,
          locale: r.locale,
          productName: r.productName ?? 'DentaCarve',
        }),
        idempotencyKey: notificationId ? `n-${notificationId}` : undefined,
      });
      await this.dispatchLog({
        notificationId,
        userId,
        channel: 'EMAIL',
        eventCode,
        templateVersion: r.version,
        status: 'SENT',
        provider: this.email.provider,
        providerResponse: res.id ? { id: res.id } : undefined,
        attempts: 1,
        sentAt: new Date(),
      });
    } catch (err) {
      await this.dispatchLog({
        notificationId,
        userId,
        channel: 'EMAIL',
        eventCode,
        templateVersion: r.version,
        status: 'FAILED',
        provider: this.email.provider,
        attempts: 1,
        error: (err as Error).message.slice(0, 500),
      });
    }
  }

  /** Email to an address with no account yet (invitations). Never throws. */
  async sendDirectEmail(
    to: string,
    eventCode: string,
    vars: Record<string, string>,
    locale: string | null = 'en',
  ): Promise<void> {
    try {
      const r = await this.render(eventCode, 'EMAIL', vars, locale);
      if (r) await this.sendEmail(to, r, eventCode, null, null);
    } catch (e) {
      logger().event(
        'error',
        'direct email failed',
        { eventCode, error: (e as Error).message },
        'Notifications',
      );
    }
  }

  // ── Inbox ──────────────────────────────────────────────────────────

  private dto(n: {
    id: string;
    eventCode: string;
    title: string;
    body: string;
    caseId: string | null;
    organizationId: string | null;
    data: Prisma.JsonValue;
    readAt: Date | null;
    createdAt: Date;
  }): NotificationDto {
    return {
      id: n.id,
      eventCode: n.eventCode,
      title: n.title,
      body: n.body,
      caseId: n.caseId,
      organizationId: n.organizationId,
      data: (n.data ?? {}) as Record<string, unknown>,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    };
  }

  /** Keyset paging on (createdAt, id) so new rows arriving while scrolling don't shift pages (the earlier app lesson). */
  async list(userId: string, q: NotificationListQuery): Promise<Paginated<NotificationDto>> {
    let cursorWhere: Prisma.NotificationWhereInput = {};
    if (q.cursor) {
      const c = await this.prisma.notification.findFirst({
        where: { id: q.cursor, userId },
        select: { createdAt: true, id: true },
      });
      if (!c) throw new AppError('BAD_REQUEST', 'Invalid cursor');
      cursorWhere = {
        OR: [{ createdAt: { lt: c.createdAt } }, { createdAt: c.createdAt, id: { lt: c.id } }],
      };
    }
    const rows = await this.prisma.notification.findMany({
      where: { userId, ...(q.unreadOnly ? { readAt: null } : {}), ...cursorWhere },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
    });
    const hasMore = rows.length > q.limit;
    const items = (hasMore ? rows.slice(0, q.limit) : rows).map((n) => this.dto(n));
    return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
  }

  async unreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  async markRead(userId: string, body: MarkReadRequest): Promise<void> {
    if (!body.all && !body.ids?.length) throw new AppError('BAD_REQUEST', 'Send ids or all=true');
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null, ...(body.all ? {} : { id: { in: body.ids } }) },
      data: { readAt: new Date() },
    });
  }

  // ── Devices ────────────────────────────────────────────────────────

  /** Upsert by token; a token seen under another user is re-pointed (the earlier app: user switch on a shared device). */
  async registerDevice(
    userId: string,
    sessionId: string,
    body: RegisterPushDeviceRequest,
  ): Promise<void> {
    await this.prisma.pushDevice.upsert({
      where: { token: body.token },
      create: {
        token: body.token,
        userId,
        sessionId,
        platform: body.platform,
        appVersion: body.appVersion ?? null,
      },
      update: {
        userId,
        sessionId,
        platform: body.platform,
        appVersion: body.appVersion ?? null,
        lastSeenAt: new Date(),
        disabledAt: null,
      },
    });
  }

  /** Scoped to the caller so a leaked token can't unregister someone else's device (the earlier app). */
  async unregisterDevice(userId: string, token: string): Promise<void> {
    await this.prisma.pushDevice.deleteMany({ where: { token, userId } });
  }
}
