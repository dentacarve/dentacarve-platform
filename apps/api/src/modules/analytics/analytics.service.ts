/**
 * Event layer (first-party analytics). the earlier app app/api/events/route.ts
 * + lib/analytics-session.ts, adapted:
 *  - ingest is batched, deduped by client event id, bot-filtered and only
 *    accepts catalogue events with whitelisted properties (no PII snapshot —
 *    the earlier app stored name + phone on every event; here only ids);
 *  - conversions are emitted HERE from the business code paths (source of
 *    truth), with deterministic ids so a retried webhook never double-counts;
 *  - anonymous → signed-in stitching (the earlier app backfill) plus first/last-touch
 *    attribution persisted at sign-up;
 *  - raw events/sessions are purged by the hourly cron (the earlier app analytics-retention
 *    cron, chunked ctid deletes) after `retention.analyticsDays`.
 * Nothing here ever throws into a business flow.
 */
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ANALYTICS_CATALOGUE_VERSION,
  type AnalyticsEventName,
  type AnalyticsEventProps,
  ANONYMOUS_EVENT_NAMES,
  eventDefinition,
  type IngestEventsRequest,
  type IngestEventsResponse,
  isAnalyticsEventName,
  isBotUserAgent,
  isDirectTouch,
  redactPath,
  sanitizeEventProperties,
  stripClickIds,
  type Touch,
  TouchSchema,
  uaBuckets,
} from '@dd/shared';
import { logger } from '../../common/logger';
import { currentContext } from '../../common/request-context';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import { SettingsService } from '../config-centre/settings.service';
import { resolveBearer } from '../identity/auth.guard';
import { CronService } from '../internal/cron.service';

const DAY = 86_400_000;
/** A client session id is reused only while it is this fresh (30 min idle + slack for offline queues). */
const SESSION_REUSE_MS = 2 * 60 * 60_000;
/** Events older than this (offline queue) are refused; newer future stamps are clamped to now. */
const MAX_EVENT_AGE_MS = 30 * DAY;
/** Per-IP events per hour (defence in depth next to the per-request @RateLimit). */
export const EVENTS_PER_IP_PER_HOUR = 3000;
const PURGE_CHUNK = 5000;

export interface IngestCaller {
  authorization?: string;
  orgHeader?: string;
  userAgent?: string;
  ip?: string;
}

export interface ServerEmitContext {
  userId?: string | null;
  orgId?: string | null;
  /** Stable key making the emission idempotent (e.g. the case id). */
  key: string;
  occurredAt?: Date;
}

const cut = (v: string | undefined | null, n: number) => (v ? v.slice(0, n) : null);

function sessionTouch(t: Touch | undefined, marketing: boolean) {
  const touch = t ? (marketing ? t : stripClickIds(t)) : undefined;
  return {
    utmSource: cut(touch?.source, 100),
    utmMedium: cut(touch?.medium, 100),
    utmCampaign: cut(touch?.campaign, 150),
    utmTerm: cut(touch?.term, 150),
    utmContent: cut(touch?.content, 150),
    gclid: cut(touch?.gclid, 200),
    fbclid: cut(touch?.fbclid, 200),
    msclkid: cut(touch?.msclkid, 200),
    liFatId: cut(touch?.li_fat_id, 200),
    referrerHost: cut(touch?.referrerHost, 120),
    landingPath: touch?.landingPath ? redactPath(touch.landingPath) : null,
  };
}

type SessionRow = Prisma.AnalyticsSessionGetPayload<object>;
const touchOfSession = (s: SessionRow): Touch => ({
  ...(s.utmSource ? { source: s.utmSource } : {}),
  ...(s.utmMedium ? { medium: s.utmMedium } : {}),
  ...(s.utmCampaign ? { campaign: s.utmCampaign } : {}),
  ...(s.utmTerm ? { term: s.utmTerm } : {}),
  ...(s.utmContent ? { content: s.utmContent } : {}),
  ...(s.gclid ? { gclid: s.gclid } : {}),
  ...(s.fbclid ? { fbclid: s.fbclid } : {}),
  ...(s.referrerHost ? { referrerHost: s.referrerHost } : {}),
  ...(s.landingPath ? { landingPath: s.landingPath } : {}),
  at: s.startedAt.toISOString(),
});

@Injectable()
export class AnalyticsService implements OnModuleInit {
  private readonly ipHits = new Map<string, { n: number; reset: number }>();
  /** Users already attributed or too old for the fallback (skip the lookup; Neon cost). */
  private readonly attributionSettled = new Set<string>();

  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly settings: SettingsService,
    private readonly cron: CronService,
  ) {}

  onModuleInit(): void {
    this.cron.register('analytics.retention', async () => ({ ...(await this.purge()) }));
  }

  // ── Ingest (POST /v1/events) ────────────────────────────────────────

  async ingest(body: IngestEventsRequest, caller: IngestCaller): Promise<IngestEventsResponse> {
    const total = body.events.length;
    const refuse = (sessionId: string | null = null): IngestEventsResponse => ({
      sessionId,
      accepted: 0,
      rejected: total,
    });
    // Bots / link previews / headless browsers: accept silently, store nothing.
    if (isBotUserAgent(caller.userAgent)) return refuse();
    // Without analytics consent the client must not send; if it does, nothing is stored.
    if (!body.consent.analytics) return refuse();
    if (!this.allowIp(caller.ip ?? 'unknown', total)) return refuse(body.sessionId ?? null);

    // Optional identity: a valid bearer attaches the user; a stale one degrades to anonymous.
    let userId: string | null = null;
    if (caller.authorization) {
      const r = await resolveBearer(this.prisma, this.config, caller.authorization).catch(
        () => null,
      );
      if (r?.ok) userId = r.session.userId;
    }
    let orgId: string | null = null;
    if (userId && caller.orgHeader) {
      const m = await this.prisma.membership.findFirst({
        where: { userId, organizationId: caller.orgHeader, status: 'ACTIVE' },
        select: { organizationId: true },
      });
      orgId = m?.organizationId ?? null;
    }

    const now = Date.now();
    const rows: Prisma.AnalyticsEventCreateManyInput[] = [];
    for (const e of body.events) {
      if (!isAnalyticsEventName(e.name)) continue;
      const def = eventDefinition(e.name);
      if (def.serverOnly) continue;
      if (!userId && !ANONYMOUS_EVENT_NAMES.includes(e.name)) continue;
      const at = Date.parse(e.occurredAt);
      if (!Number.isFinite(at) || now - at > MAX_EVENT_AGE_MS) continue;
      // Redact path-like props first, so an unredacted URL is reduced rather than dropped.
      const raw: Record<string, unknown> = { ...(e.properties ?? {}) };
      for (const k of ['path', 'href'])
        if (typeof raw[k] === 'string') raw[k] = redactPath(raw[k] as string);
      const { properties } = sanitizeEventProperties(e.name, raw);
      rows.push({
        eventId: `c:${e.id}`,
        name: e.name,
        category: def.category,
        source: body.platform,
        anonymousId: body.anonymousId,
        userId,
        orgId,
        path: e.path ? redactPath(e.path) : null,
        properties,
        catalogueVersion: ANALYTICS_CATALOGUE_VERSION,
        occurredAt: new Date(Math.min(at, now)),
      });
    }

    const session = await this.ensureSession(body, userId, orgId, caller.userAgent);
    for (const r of rows) r.sessionId = session.id;
    const inserted = rows.length
      ? (await this.prisma.analyticsEvent.createMany({ data: rows, skipDuplicates: true })).count
      : 0;

    if (userId) await this.attributionFallback(userId, body).catch(() => undefined);
    return { sessionId: session.id, accepted: inserted, rejected: total - rows.length };
  }

  private allowIp(ip: string, n: number): boolean {
    const now = Date.now();
    let slot = this.ipHits.get(ip);
    if (!slot || slot.reset <= now) {
      if (this.ipHits.size > 20_000) this.ipHits.clear();
      slot = { n: 0, reset: now + 3_600_000 };
      this.ipHits.set(ip, slot);
    }
    const limit = Math.round(EVENTS_PER_IP_PER_HOUR * this.config.RATE_LIMIT_MULTIPLIER);
    if (slot.n + n > limit) return false;
    slot.n += n;
    return true;
  }

  /** Reuse the client's session while fresh and theirs; otherwise open a new one (the earlier app ensureSession). */
  private async ensureSession(
    body: IngestEventsRequest,
    userId: string | null,
    orgId: string | null,
    ua: string | undefined,
  ): Promise<{ id: string }> {
    const now = new Date();
    if (body.sessionId) {
      const s = await this.prisma.analyticsSession.findUnique({
        where: { id: body.sessionId },
        select: { id: true, anonymousId: true, userId: true, orgId: true, lastSeenAt: true },
      });
      const fresh = s && now.getTime() - s.lastSeenAt.getTime() < SESSION_REUSE_MS;
      // A session belongs to one visitor and, once signed in, to one user.
      if (s && fresh && s.anonymousId === body.anonymousId && (!s.userId || s.userId === userId)) {
        const data: Prisma.AnalyticsSessionUpdateInput = { lastSeenAt: now };
        if (userId && !s.userId) data.userId = userId;
        if (orgId && !s.orgId) data.orgId = orgId;
        await this.prisma.analyticsSession.update({ where: { id: s.id }, data });
        if (userId && !s.userId) await this.stitch(s.id, body.anonymousId, userId);
        return { id: s.id };
      }
    }
    const marketing = body.consent.marketing;
    const touch = body.meta?.touch ? TouchSchema.parse(body.meta.touch) : undefined;
    const ua2 = body.meta?.ua ?? uaBuckets(ua);
    const created = await this.prisma.analyticsSession.create({
      data: {
        anonymousId: body.anonymousId,
        userId,
        orgId,
        platform: body.platform,
        ...sessionTouch(touch, marketing),
        marketing,
        uaBrowser: cut(ua2.browser, 40),
        uaOs: cut(ua2.os, 40),
        uaDevice: cut(ua2.device, 20),
        appVersion: cut(body.meta?.appVersion, 40),
      },
      select: { id: true },
    });
    if (userId) await this.stitch(created.id, body.anonymousId, userId);
    return created;
  }

  /** Anonymous → signed-in: this visitor's earlier anonymous sessions and events become the user's. */
  private async stitch(sessionId: string, anonymousId: string, userId: string): Promise<void> {
    const since = new Date(Date.now() - 90 * DAY);
    await this.prisma.analyticsSession.updateMany({
      where: { anonymousId, userId: null, startedAt: { gte: since } },
      data: { userId },
    });
    await this.prisma.analyticsEvent.updateMany({
      where: { sessionId, userId: null },
      data: { userId },
    });
  }

  // ── Server-side emission (source of truth for conversions) ─────────

  /** Record a server event. Idempotent per (name, ctx.key). Never throws. */
  async emit<N extends AnalyticsEventName>(
    name: N,
    props: AnalyticsEventProps<N>,
    ctx: ServerEmitContext,
  ): Promise<void> {
    try {
      const def = eventDefinition(name);
      const { properties, dropped } = sanitizeEventProperties(
        name,
        props as Record<string, unknown>,
      );
      if (dropped.length)
        logger().event('warn', 'analytics: dropped server props', { name, dropped }, 'Analytics');
      await this.prisma.analyticsEvent.createMany({
        data: [
          {
            eventId: `srv:${name}:${ctx.key}`.slice(0, 190),
            name,
            category: def.category,
            source: 'server',
            userId: ctx.userId ?? null,
            orgId: ctx.orgId ?? null,
            properties,
            catalogueVersion: ANALYTICS_CATALOGUE_VERSION,
            occurredAt: ctx.occurredAt ?? new Date(),
          },
        ],
        skipDuplicates: true,
      });
    } catch (e) {
      logger().event(
        'warn',
        'analytics: server emit failed',
        { name, error: (e as Error).message },
        'Analytics',
      );
    }
  }

  // ── Attribution ─────────────────────────────────────────────────────

  /**
   * Persist first/last touch for a new account (first write wins). Reads the
   * visitor's sessions (by anonymousId and by the session the client named);
   * first touch = earliest non-direct session (else earliest session),
   * last touch = latest non-direct session (GA "last non-direct click").
   */
  async persistAttribution(
    userId: string,
    ids: { anonymousId?: string | null; sessionId?: string | null },
    platform: string,
    clientTouch?: { firstTouch?: Touch; lastTouch?: Touch; marketing?: boolean },
  ): Promise<boolean> {
    try {
      const existing = await this.prisma.marketingAttribution.findUnique({ where: { userId } });
      if (existing) return false;
      const or: Prisma.AnalyticsSessionWhereInput[] = [{ userId }];
      if (ids.anonymousId) or.push({ anonymousId: ids.anonymousId });
      if (ids.sessionId) or.push({ id: ids.sessionId });
      const sessions = await this.prisma.analyticsSession.findMany({
        where: { OR: or, startedAt: { gte: new Date(Date.now() - 180 * DAY) } },
        orderBy: { startedAt: 'asc' },
        take: 500,
      });
      const touches = sessions.map(touchOfSession);
      const nonDirect = touches.filter((t) => !isDirectTouch(t));
      const marketing = clientTouch?.marketing ?? false;
      const clean = (t?: Touch) => (t ? (marketing ? t : stripClickIds(t)) : undefined);
      const first =
        nonDirect[0] ??
        (clientTouch?.firstTouch && !isDirectTouch(clientTouch.firstTouch)
          ? clean(clientTouch.firstTouch)
          : undefined) ??
        touches[0] ??
        clean(clientTouch?.firstTouch);
      const last =
        nonDirect[nonDirect.length - 1] ??
        (clientTouch?.lastTouch && !isDirectTouch(clientTouch.lastTouch)
          ? clean(clientTouch.lastTouch)
          : undefined) ??
        first;
      if (!first && !last && !ids.anonymousId) return false;
      const m = await this.prisma.membership.findFirst({
        where: { userId, status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
        select: { organizationId: true },
      });
      const col = (prefix: 'first' | 'last', t?: Touch) => ({
        [`${prefix}Source`]: cut(t?.source, 100),
        [`${prefix}Medium`]: cut(t?.medium, 100),
        [`${prefix}Campaign`]: cut(t?.campaign, 150),
        [`${prefix}Term`]: cut(t?.term, 150),
        [`${prefix}Content`]: cut(t?.content, 150),
        [`${prefix}ReferrerHost`]: cut(t?.referrerHost, 120),
        [`${prefix}LandingPath`]: t?.landingPath ? redactPath(t.landingPath) : null,
        [`${prefix}Gclid`]: cut(t?.gclid, 200),
        [`${prefix}Fbclid`]: cut(t?.fbclid, 200),
        [`${prefix}At`]: t?.at ? new Date(t.at) : null,
      });
      await this.prisma.marketingAttribution.create({
        data: {
          userId,
          orgId: m?.organizationId ?? null,
          anonymousId: ids.anonymousId ?? null,
          signupPlatform: platform.slice(0, 16),
          ...col('first', first),
          ...col('last', last),
        } as Prisma.MarketingAttributionUncheckedCreateInput,
      });
      if (ids.anonymousId)
        await this.prisma.analyticsSession.updateMany({
          where: { anonymousId: ids.anonymousId, userId: null },
          data: { userId },
        });
      return true;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return false;
      logger().event(
        'warn',
        'analytics: attribution failed',
        { error: (e as Error).message },
        'Analytics',
      );
      return false;
    }
  }

  /** Sign-up hook (IdentityService.verifyLogin, new account). */
  async onSignup(input: {
    userId: string;
    platform: string;
    identifierType: 'PHONE' | 'EMAIL';
    countryCode?: string | null;
    analytics?: { anonymousId: string; sessionId?: string };
  }): Promise<void> {
    const platform = (['web', 'ios', 'android'] as const).find((p) => p === input.platform);
    await this.emit(
      'signup_completed',
      {
        identifier_type: input.identifierType,
        ...(input.countryCode ? { country: input.countryCode } : {}),
        ...(platform ? { platform } : {}),
      },
      { userId: input.userId, key: input.userId },
    );
    let marketing = false;
    if (input.analytics?.sessionId) {
      const s = await this.prisma.analyticsSession
        .findUnique({ where: { id: input.analytics.sessionId }, select: { marketing: true } })
        .catch(() => null);
      marketing = s?.marketing ?? false;
    }
    await this.persistAttribution(input.userId, input.analytics ?? {}, input.platform, {
      marketing,
    });
  }

  /**
   * Fallback when sign-up happened without the ids (older app, cleared
   * storage): the first authenticated batch within a day of account creation
   * persists attribution from the device's sessions and stored touches.
   */
  private async attributionFallback(userId: string, body: IngestEventsRequest): Promise<void> {
    if (this.attributionSettled.has(userId)) return;
    const settle = () => {
      if (this.attributionSettled.size > 50_000) this.attributionSettled.clear();
      this.attributionSettled.add(userId);
    };
    const has = await this.prisma.marketingAttribution.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (has) return settle();
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { createdAt: true },
    });
    if (!u || Date.now() - u.createdAt.getTime() > DAY) return settle();
    await this.persistAttribution(
      userId,
      { anonymousId: body.anonymousId, sessionId: body.sessionId },
      body.platform,
      {
        firstTouch: body.meta?.firstTouch,
        lastTouch: body.meta?.lastTouch,
        marketing: body.consent.marketing,
      },
    );
  }

  /** The user's first organisation inherits their sign-up attribution. */
  async linkOrg(userId: string, orgId: string): Promise<void> {
    await this.prisma.marketingAttribution
      .updateMany({ where: { userId, orgId: null }, data: { orgId } })
      .catch(() => undefined);
  }

  // ── Retention (hourly cron) ─────────────────────────────────────────

  async purge(): Promise<{ days: number; events: number; sessions: number }> {
    const days = await this.settings.get('retention.analyticsDays');
    const cutoff = new Date(Date.now() - days * DAY);
    let events = 0;
    for (let i = 0; i < 40; i++) {
      const n = await this.prisma.$executeRaw`
        DELETE FROM "AnalyticsEvent" WHERE ctid IN (
          SELECT ctid FROM "AnalyticsEvent" WHERE "occurredAt" < ${cutoff} LIMIT ${PURGE_CHUNK}
        )`;
      events += n;
      if (n < PURGE_CHUNK) break;
    }
    let sessions = 0;
    for (let i = 0; i < 40; i++) {
      const n = await this.prisma.$executeRaw`
        DELETE FROM "AnalyticsSession" WHERE ctid IN (
          SELECT ctid FROM "AnalyticsSession" WHERE "lastSeenAt" < ${cutoff} LIMIT ${PURGE_CHUNK}
        )`;
      sessions += n;
      if (n < PURGE_CHUNK) break;
    }
    if (events || sessions)
      logger().event('info', 'analytics retention', { days, events, sessions }, 'Analytics');
    return { days, events, sessions };
  }

  /** Request helpers for the controller. */
  static callerFromContext(headers: { authorization?: string; 'x-org-id'?: string }): IngestCaller {
    const ctx = currentContext();
    return {
      authorization: headers.authorization,
      orgHeader: headers['x-org-id'],
      userAgent: ctx?.userAgent,
      ip: ctx?.ip,
    };
  }
}
