/**
 * Admin analytics queries (the earlier app actions/admin-insights.ts `getFunnel` /
 * `listAnalyticsEvents`, adapted). Funnels count distinct visitors / accounts
 * / cases rather than raw events; server conversions are the source of truth
 * for every step after "visitors". Staff areas (/admin, /designer) are left
 * out of visitor and page counts so internal use doesn't inflate the site.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  type AnalyticsAcquisition,
  type AnalyticsEventRow,
  type AnalyticsEventsPage,
  type AnalyticsEventsQuery,
  type AnalyticsOverview,
  type AnalyticsRangeQuery,
  type AnalyticsTop,
  FUNNEL_STEPS,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { csvSafe } from '../reports/report-render';

const EXPORT_MAX = 50_000;

function bounds(q: { from: string; to: string }) {
  return {
    from: new Date(`${q.from}T00:00:00.000Z`),
    to: new Date(`${q.to}T23:59:59.999Z`),
  };
}

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

/** SQL fragment: client events not on staff pages. */
const PUBLIC_PATH = Prisma.sql`(e."path" IS NULL OR (e."path" NOT LIKE '/admin%' AND e."path" NOT LIKE '/designer%'))`;

function csvField(v: string): string {
  const s = csvSafe(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

@Injectable()
export class AnalyticsAdminService {
  constructor(@Inject(PRISMA) private readonly prisma: Db) {}

  private platformSql(q: AnalyticsRangeQuery) {
    return q.platform ? Prisma.sql`AND e."source" = ${q.platform}` : Prisma.empty;
  }

  /**
   * Server conversions carry no device platform: with a platform filter they
   * count for accounts that signed up on that platform.
   */
  private signupPlatformSql(q: AnalyticsRangeQuery, alias = 'e') {
    if (!q.platform) return Prisma.empty;
    const col = Prisma.raw(`${alias}."userId"`);
    return Prisma.sql`AND ${col} IN (SELECT a2."userId" FROM "MarketingAttribution" a2 WHERE a2."signupPlatform" = ${q.platform})`;
  }

  async overview(q: AnalyticsRangeQuery): Promise<AnalyticsOverview> {
    const { from, to } = bounds(q);
    const plat = this.platformSql(q);
    const [visitors] = await this.prisma.$queryRaw<{ v: bigint; pv: bigint }[]>`
      SELECT COUNT(DISTINCT e."anonymousId") AS v, COUNT(*) AS pv
      FROM "AnalyticsEvent" e
      WHERE e."name" = 'page_view' AND e."occurredAt" BETWEEN ${from} AND ${to}
        AND ${PUBLIC_PATH} ${plat}`;
    const [conv] = await this.prisma.$queryRaw<
      { signups: bigint; first_orders: bigint; approved: bigint; paid: bigint; events: bigint }[]
    >`
      SELECT
        COUNT(DISTINCT e."userId") FILTER (WHERE e."name" = 'signup_completed') AS signups,
        COUNT(*) FILTER (WHERE e."name" = 'order_submitted' AND e."properties"->>'first_order' = 'true') AS first_orders,
        COUNT(DISTINCT e."properties"->>'case_id') FILTER (WHERE e."name" = 'design_approved') AS approved,
        COUNT(DISTINCT e."properties"->>'payment_id') FILTER (WHERE e."name" = 'payment_captured' AND e."properties"->>'purpose' = 'CASES') AS paid,
        COUNT(*) AS events
      FROM "AnalyticsEvent" e
      WHERE e."occurredAt" BETWEEN ${from} AND ${to}
      ${
        q.platform
          ? Prisma.sql`AND (e."source" = ${q.platform} OR (e."source" = 'server' ${this.signupPlatformSql(q)}))`
          : Prisma.empty
      }`;
    const counts: Record<string, number> = {
      visitors: n(visitors?.v),
      signups: n(conv?.signups),
      first_orders: n(conv?.first_orders),
      approved: n(conv?.approved),
      paid: n(conv?.paid),
    };
    const first = counts.visitors ?? 0;
    const funnel = FUNNEL_STEPS.map((s, i) => {
      const count = counts[s.key] ?? 0;
      const prev = i === 0 ? count : (counts[FUNNEL_STEPS[i - 1]!.key] ?? 0);
      return {
        key: s.key,
        label: s.label,
        count,
        ratePct: i === 0 ? (count > 0 ? 100 : 0) : pct(count, first),
        dropOffPct: i === 0 || prev === 0 ? 0 : Math.max(0, pct(prev - count, prev)),
      };
    });

    const daily = await this.prisma.$queryRaw<
      { d: string; visitors: bigint; pv: bigint; signups: bigint; orders: bigint; paid: bigint }[]
    >`
      SELECT to_char(date_trunc('day', e."occurredAt"), 'YYYY-MM-DD') AS d,
        COUNT(DISTINCT e."anonymousId") FILTER (WHERE e."name" = 'page_view' AND ${PUBLIC_PATH}) AS visitors,
        COUNT(*) FILTER (WHERE e."name" = 'page_view' AND ${PUBLIC_PATH}) AS pv,
        COUNT(*) FILTER (WHERE e."name" = 'signup_completed') AS signups,
        COUNT(*) FILTER (WHERE e."name" = 'order_submitted') AS orders,
        COUNT(*) FILTER (WHERE e."name" = 'payment_captured' AND e."properties"->>'purpose' = 'CASES') AS paid
      FROM "AnalyticsEvent" e
      WHERE e."occurredAt" BETWEEN ${from} AND ${to}
        AND e."name" IN ('page_view', 'signup_completed', 'order_submitted', 'payment_captured')
        ${
          q.platform
            ? Prisma.sql`AND (e."source" = ${q.platform} OR (e."source" = 'server' ${this.signupPlatformSql(q)}))`
            : Prisma.empty
        }
      GROUP BY 1 ORDER BY 1`;
    const byDay = new Map(daily.map((r) => [r.d, r]));
    const days: AnalyticsOverview['daily'] = [];
    for (let t = from.getTime(); t <= to.getTime(); t += 86_400_000) {
      const d = new Date(t).toISOString().slice(0, 10);
      const r = byDay.get(d);
      days.push({
        date: d,
        visitors: n(r?.visitors),
        pageViews: n(r?.pv),
        signups: n(r?.signups),
        orders: n(r?.orders),
        paid: n(r?.paid),
      });
    }

    const [sessions] = await this.prisma.$queryRaw<{ s: bigint }[]>`
      SELECT COUNT(*) AS s FROM "AnalyticsSession" s
      WHERE s."startedAt" BETWEEN ${from} AND ${to}
        AND (s."landingPath" IS NULL OR (s."landingPath" NOT LIKE '/admin%' AND s."landingPath" NOT LIKE '/designer%'))
      ${q.platform ? Prisma.sql`AND s."platform" = ${q.platform}` : Prisma.empty}`;
    const revenue = await this.prisma.$queryRaw<{ currency: string; v: bigint }[]>`
      SELECT e."properties"->>'currency' AS currency,
             SUM((e."properties"->>'value_minor')::bigint) AS v
      FROM "AnalyticsEvent" e
      WHERE e."name" = 'payment_captured' AND e."occurredAt" BETWEEN ${from} AND ${to}
        AND e."properties" ? 'currency' AND e."properties" ? 'value_minor'
        ${this.signupPlatformSql(q)}
      GROUP BY 1 ORDER BY 2 DESC`;

    return {
      from: q.from,
      to: q.to,
      funnel,
      daily: days,
      totals: {
        sessions: n(sessions?.s),
        visitors: counts.visitors ?? 0,
        pageViews: n(visitors?.pv),
        events: n(conv?.events),
        revenue: revenue.map((r) => ({ currency: r.currency, valueMinor: n(r.v) })),
      },
    };
  }

  async acquisition(q: AnalyticsRangeQuery): Promise<AnalyticsAcquisition> {
    const { from, to } = bounds(q);
    const sessions = await this.prisma.$queryRaw<
      { source: string; medium: string; campaign: string; sessions: bigint; visitors: bigint }[]
    >`
      SELECT COALESCE(s."utmSource", '(direct)') AS source,
             COALESCE(s."utmMedium", '(none)') AS medium,
             COALESCE(s."utmCampaign", '(not set)') AS campaign,
             COUNT(*) AS sessions, COUNT(DISTINCT s."anonymousId") AS visitors
      FROM "AnalyticsSession" s
      WHERE s."startedAt" BETWEEN ${from} AND ${to}
      ${q.platform ? Prisma.sql`AND s."platform" = ${q.platform}` : Prisma.empty}
      GROUP BY 1, 2, 3`;
    const signups = await this.prisma.$queryRaw<
      { source: string; medium: string; campaign: string; signups: bigint }[]
    >`
      SELECT COALESCE(a."firstSource", '(direct)') AS source,
             COALESCE(a."firstMedium", '(none)') AS medium,
             COALESCE(a."firstCampaign", '(not set)') AS campaign,
             COUNT(*) AS signups
      FROM "MarketingAttribution" a
      WHERE a."createdAt" BETWEEN ${from} AND ${to}
      ${q.platform ? Prisma.sql`AND a."signupPlatform" = ${q.platform}` : Prisma.empty}
      GROUP BY 1, 2, 3`;
    const orders = await this.prisma.$queryRaw<
      { source: string; medium: string; campaign: string; orders: bigint }[]
    >`
      SELECT COALESCE(a."firstSource", '(direct)') AS source,
             COALESCE(a."firstMedium", '(none)') AS medium,
             COALESCE(a."firstCampaign", '(not set)') AS campaign,
             COUNT(*) AS orders
      FROM "AnalyticsEvent" e
      JOIN "MarketingAttribution" a ON a."userId" = e."userId"
      WHERE e."name" = 'order_submitted' AND e."occurredAt" BETWEEN ${from} AND ${to}
      ${q.platform ? Prisma.sql`AND a."signupPlatform" = ${q.platform}` : Prisma.empty}
      GROUP BY 1, 2, 3`;
    const key = (r: { source: string; medium: string; campaign: string }) =>
      `${r.source}\u0000${r.medium}\u0000${r.campaign}`;
    const rows = new Map<string, AnalyticsAcquisition['rows'][number]>();
    const row = (r: { source: string; medium: string; campaign: string }) => {
      let x = rows.get(key(r));
      if (!x) {
        x = {
          source: r.source,
          medium: r.medium,
          campaign: r.campaign,
          sessions: 0,
          visitors: 0,
          signups: 0,
          orders: 0,
        };
        rows.set(key(r), x);
      }
      return x;
    };
    for (const r of sessions)
      Object.assign(row(r), { sessions: n(r.sessions), visitors: n(r.visitors) });
    for (const r of signups) row(r).signups = n(r.signups);
    for (const r of orders) row(r).orders = n(r.orders);
    const lastTouch = await this.prisma.$queryRaw<
      { source: string; medium: string; signups: bigint }[]
    >`
      SELECT COALESCE(a."lastSource", '(direct)') AS source,
             COALESCE(a."lastMedium", '(none)') AS medium, COUNT(*) AS signups
      FROM "MarketingAttribution" a
      WHERE a."createdAt" BETWEEN ${from} AND ${to}
      ${q.platform ? Prisma.sql`AND a."signupPlatform" = ${q.platform}` : Prisma.empty}
      GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 50`;
    return {
      rows: [...rows.values()]
        .sort((a, b) => b.signups - a.signups || b.sessions - a.sessions)
        .slice(0, 200),
      lastTouch: lastTouch.map((r) => ({
        source: r.source,
        medium: r.medium,
        signups: n(r.signups),
      })),
    };
  }

  async top(q: AnalyticsRangeQuery): Promise<AnalyticsTop> {
    const { from, to } = bounds(q);
    const plat = this.platformSql(q);
    const pages = await this.prisma.$queryRaw<{ key: string; c: bigint; v: bigint }[]>`
      SELECT COALESCE(e."path", '(unknown)') AS key, COUNT(*) AS c, COUNT(DISTINCT e."anonymousId") AS v
      FROM "AnalyticsEvent" e
      WHERE e."name" = 'page_view' AND e."occurredAt" BETWEEN ${from} AND ${to}
        AND ${PUBLIC_PATH} ${plat}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 25`;
    const ctas = await this.prisma.$queryRaw<
      { key: string; placement: string; c: bigint; v: bigint }[]
    >`
      SELECT COALESCE(e."properties"->>'cta', e."name") AS key,
             COALESCE(e."properties"->>'placement', '(any)') AS placement,
             COUNT(*) AS c, COUNT(DISTINCT e."anonymousId") AS v
      FROM "AnalyticsEvent" e
      WHERE e."name" IN ('cta_click', 'contact_click', 'outbound_click', 'pricing_view')
        AND e."occurredAt" BETWEEN ${from} AND ${to} ${plat}
      GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 25`;
    const events = await this.prisma.$queryRaw<{ key: string; c: bigint; v: bigint }[]>`
      SELECT e."name" AS key, COUNT(*) AS c,
             COUNT(DISTINCT COALESCE(e."userId", e."anonymousId")) AS v
      FROM "AnalyticsEvent" e
      WHERE e."occurredAt" BETWEEN ${from} AND ${to}
        ${q.platform ? Prisma.sql`AND (e."source" = ${q.platform} OR e."source" = 'server')` : Prisma.empty}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 50`;
    const map = (r: { key: string; c: bigint; v: bigint }) => ({
      key: r.key,
      count: n(r.c),
      visitors: n(r.v),
    });
    return {
      pages: pages.map(map),
      ctas: ctas.map((r) => ({ ...map(r), placement: r.placement })),
      events: events.map(map),
    };
  }

  private where(q: AnalyticsEventsQuery): Prisma.AnalyticsEventWhereInput {
    const { from, to } = bounds(q);
    return {
      occurredAt: { gte: from, lte: to },
      ...(q.name ? { name: q.name } : {}),
      ...(q.category ? { category: q.category } : {}),
      ...(q.source ? { source: q.source } : {}),
      ...(q.userId ? { userId: q.userId } : {}),
      ...(q.orgId ? { orgId: q.orgId } : {}),
      ...(q.sessionId ? { sessionId: q.sessionId } : {}),
      ...(q.path ? { path: { startsWith: q.path } } : {}),
    };
  }

  private toRow(e: Prisma.AnalyticsEventGetPayload<object>): AnalyticsEventRow {
    return {
      id: e.id,
      name: e.name,
      category: e.category,
      source: e.source,
      userId: e.userId,
      orgId: e.orgId,
      sessionId: e.sessionId,
      path: e.path,
      properties: (e.properties ?? {}) as Record<string, unknown>,
      occurredAt: e.occurredAt.toISOString(),
    };
  }

  /** Keyset paging on (occurredAt desc, id desc); cursor = "<iso>|<id>". */
  async events(q: AnalyticsEventsQuery & { limit: number }): Promise<AnalyticsEventsPage> {
    const where = this.where(q);
    if (q.cursor) {
      const [iso, id] = q.cursor.split('|');
      const at = iso ? new Date(iso) : null;
      if (!at || Number.isNaN(at.getTime()) || !id)
        throw new AppError('VALIDATION_FAILED', 'Invalid cursor');
      where.AND = [{ OR: [{ occurredAt: { lt: at } }, { occurredAt: at, id: { lt: id } }] }];
    }
    const rows = await this.prisma.analyticsEvent.findMany({
      where,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
    });
    const page = rows.slice(0, q.limit);
    const last = page[page.length - 1];
    return {
      rows: page.map((e) => this.toRow(e)),
      nextCursor:
        rows.length > q.limit && last ? `${last.occurredAt.toISOString()}|${last.id}` : null,
    };
  }

  async exportCsv(q: AnalyticsEventsQuery): Promise<{ csv: Buffer; rows: number }> {
    const where = this.where(q);
    const header = [
      'occurred_at',
      'name',
      'category',
      'source',
      'user_id',
      'org_id',
      'session_id',
      'path',
      'properties',
    ];
    const lines = [header.join(',')];
    let cursor: { id: string } | undefined;
    let count = 0;
    while (count < EXPORT_MAX) {
      const batch = await this.prisma.analyticsEvent.findMany({
        where,
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take: Math.min(2000, EXPORT_MAX - count),
        ...(cursor ? { cursor, skip: 1 } : {}),
      });
      if (!batch.length) break;
      for (const e of batch)
        lines.push(
          [
            e.occurredAt.toISOString(),
            e.name,
            e.category,
            e.source,
            e.userId ?? '',
            e.orgId ?? '',
            e.sessionId ?? '',
            e.path ?? '',
            JSON.stringify(e.properties ?? {}),
          ]
            .map((v) => csvField(String(v)))
            .join(','),
        );
      count += batch.length;
      cursor = { id: batch[batch.length - 1]!.id };
      if (batch.length < 2000) break;
    }
    return { csv: Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8'), rows: count };
  }
}
