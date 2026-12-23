/**
 * How much the cron schedule costs us in database compute — and whether it
 * follows the DentaCarve cron rule.
 *
 * Ported from the earlier app `lib/db-cost.ts` (see the internal reuse notes,
 * "Neon cost rules"). Pure functions only: no file system, no process — the CLI
 * (`scripts/check-db-cost.ts`) does the I/O, the unit test
 * (`apps/api/test/db-cost.test.ts`) exercises this file directly.
 *
 * ── WHY THIS EXISTS ───────────────────────────────────────────────────
 * Neon bills COMPUTE TIME, and an idle compute suspends only after ~5 minutes
 * without a query. In one case two crons moved to a one-minute
 * schedule and the production database never slept again — the bill doubled
 * with no change in traffic, from a change that looked small and was correct
 * on its own terms. Nothing caught it.
 *
 * This module turns that cost into a NUMBER (`awakeMinutesPerDay`) that CI
 * compares against a committed baseline (`.github/db-cost-baseline.json`).
 *
 * ── WHAT WE CHANGED FROM the earlier app ───────────────────────────────────────────
 *   - Crons are collected from EVERY `vercel.json` in the monorepo (apps/api,
 *     apps/web, workers/python, …), not one root file: they all share one
 *     Neon database, so their wake windows are merged before costing.
 *   - The DentaCarve cron RULE is enforced on its own terms, independent of
 *     the number: every schedule fires on minute 30, and none more often than
 *     hourly. (the earlier app only flagged cadences tighter than the suspend window.)
 *
 * ── WHAT IT DOES AND DOES NOT COVER ───────────────────────────────────
 * Scheduled work only (declared in the repo, therefore reviewable). It cannot
 * see real traffic, query weight above the 0.25 CU floor, QStash exact-time
 * wake-ups (those are data-driven — one per SLA deadline, not a schedule), a
 * new Neon branch/endpoint created in the console, or connections held open by
 * something outside vercel.json. A green check is not proof the bill cannot
 * rise; it is proof THE THING THAT ACTUALLY HAPPENED cannot happen unnoticed.
 */

/** Neon suspends an idle compute after this long. */
export const DEFAULT_SUSPEND_SECONDS = 300;

/** DentaCarve rule: every cron fires on this minute of the hour… */
export const REQUIRED_CRON_MINUTE = 30;
/** …and never more often than this (minutes between fires). */
export const MIN_CRON_INTERVAL_MINUTES = 60;

export interface CronEntry {
  path: string;
  schedule: string;
  /** Which vercel.json declared it (repo-relative). Informational. */
  source?: string;
}

export interface CostReport {
  /** Minutes per day the compute is held awake by scheduled work. */
  awakeMinutesPerDay: number;
  /** Share of the day, 0–1. */
  uptimeFraction: number;
  /** CU-hours a month at Neon's 0.25 CU floor, 30-day month. */
  cuHoursPerMonth: number;
  /** Distinct moments in the day something fires. */
  wakeEventsPerDay: number;
  /** Total cron invocations a day across every entry. */
  invocationsPerDay: number;
  /** Entries whose own cadence is tighter than the suspend window. */
  alwaysOn: string[];
}

export interface RuleViolation {
  cron: CronEntry;
  reason: string;
}

/**
 * Expand one field of a cron expression into the values it matches.
 *
 * Handles `*`, `*​/n`, `a`, `a-b`, `a-b/n` and comma lists of those. Anything
 * else THROWS rather than returning a guess: an unparsed field silently treated
 * as "fires rarely" would make this check lie in the one direction that matters.
 */
export function expandField(field: string, min: number, max: number): number[] {
  const out = new Set<number>();
  for (const part of field.split(',')) {
    const [range = '', stepStr, ...rest] = part.split('/');
    if (rest.length > 0) throw new Error(`Unsupported cron step in "${field}"`);
    const step = stepStr === undefined ? 1 : Number(stepStr);
    if (!Number.isInteger(step) || step < 1) {
      throw new Error(`Unsupported cron step in "${field}"`);
    }
    let lo = min;
    let hi = max;
    if (range !== '*') {
      const bounds = range.split('-');
      if (bounds.length === 1) {
        lo = hi = toInt(bounds[0], field);
      } else if (bounds.length === 2) {
        lo = toInt(bounds[0], field);
        hi = toInt(bounds[1], field);
      } else {
        throw new Error(`Unsupported cron range in "${field}"`);
      }
      if (lo < min || hi > max || lo > hi) {
        throw new Error(`Cron field out of bounds: "${field}"`);
      }
      // `a/n` (no range) means "from a to max every n", as in Vixie cron.
      if (bounds.length === 1 && stepStr !== undefined) hi = max;
    }
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return [...out].sort((a, b) => a - b);
}

function toInt(s: string | undefined, field: string): number {
  if (s === undefined || !/^\d+$/.test(s)) {
    throw new Error(`Unsupported cron value in "${field}"`);
  }
  return Number(s);
}

function splitSchedule(schedule: string): string[] {
  const f = schedule.trim().split(/\s+/);
  if (f.length !== 5) {
    throw new Error(`Expected a 5-field cron expression, got "${schedule}"`);
  }
  return f;
}

/**
 * Every minute-of-day (0–1439) at which a schedule fires.
 *
 * Day-of-month / month / day-of-week are deliberately IGNORED, so a weekly job
 * counts as daily. That over-estimates, which is the safe direction for a cost
 * ceiling: the check can be too cautious, never too permissive.
 */
export function fireMinutes(schedule: string): number[] {
  const f = splitSchedule(schedule);
  const minutes = expandField(f[0]!, 0, 59);
  const hours = expandField(f[1]!, 0, 23);
  const out: number[] = [];
  for (const h of hours) for (const m of minutes) out.push(h * 60 + m);
  return out.sort((a, b) => a - b);
}

/** Largest/smallest gaps between consecutive fires, wrapping round midnight. */
function gaps(mins: number[]): number[] {
  if (mins.length < 2) return [1440];
  const g = mins.slice(1).map((m, i) => m - mins[i]!);
  g.push(1440 - mins[mins.length - 1]! + mins[0]!);
  return g;
}

/**
 * The DentaCarve cron rule, checked per entry, independent of total cost:
 *   1. the minute field is exactly `30` (everything shares one wake window), and
 *   2. no two fires are closer than an hour.
 * Unparseable schedules are violations too (never silently passed).
 */
export function ruleViolations(crons: CronEntry[]): RuleViolation[] {
  const out: RuleViolation[] = [];
  for (const cron of crons) {
    let mins: number[];
    let minuteField: string;
    try {
      minuteField = splitSchedule(cron.schedule)[0]!;
      mins = fireMinutes(cron.schedule);
    } catch (e) {
      out.push({ cron, reason: `cannot parse schedule: ${(e as Error).message}` });
      continue;
    }
    if (minuteField !== String(REQUIRED_CRON_MINUTE)) {
      out.push({
        cron,
        reason: `minute field is "${minuteField}" — every DentaCarve cron must fire on minute ${REQUIRED_CRON_MINUTE} only`,
      });
    }
    const tightest = Math.min(...gaps(mins));
    if (tightest < MIN_CRON_INTERVAL_MINUTES) {
      out.push({
        cron,
        reason: `fires every ${tightest} min — no DentaCarve cron may run more often than hourly`,
      });
    }
  }
  return out;
}

/**
 * What the schedule costs, in compute the database cannot suspend.
 *
 * Each fire holds the compute awake for `suspendSeconds` afterwards.
 * Overlapping holds are merged — four crons on the same minute cost ONE window,
 * which is why clustering them on :30 is the whole fix. The day wraps: a 23:58
 * fire with a 5-minute window still holds 00:00–00:02.
 */
export function cronCost(
  crons: CronEntry[],
  suspendSeconds: number = DEFAULT_SUSPEND_SECONDS,
): CostReport {
  const hold = Math.max(1, Math.ceil(suspendSeconds / 60));
  const DAY = 1440;

  const awake = new Array<boolean>(DAY).fill(false);
  const fires = new Set<number>();
  let invocations = 0;
  const alwaysOn: string[] = [];

  for (const c of crons) {
    const mins = fireMinutes(c.schedule);
    invocations += mins.length;
    for (const m of mins) {
      fires.add(m);
      for (let i = 0; i < hold; i++) awake[(m + i) % DAY] = true;
    }
    // A cadence tighter than the suspend window never lets the compute go.
    if (mins.length > 1 && Math.max(...gaps(mins)) <= hold) alwaysOn.push(c.path);
  }

  const awakeMinutesPerDay = awake.filter(Boolean).length;
  return {
    awakeMinutesPerDay,
    uptimeFraction: awakeMinutesPerDay / DAY,
    cuHoursPerMonth: Number(((awakeMinutesPerDay / 60) * 0.25 * 30).toFixed(1)),
    wakeEventsPerDay: fires.size,
    invocationsPerDay: invocations,
    alwaysOn,
  };
}

/** Pull `crons` out of parsed vercel.json files, tagging each with its source. */
export function collectCrons(files: { path: string; json: unknown }[]): CronEntry[] {
  const out: CronEntry[] = [];
  for (const f of files) {
    const crons = (f.json as { crons?: unknown } | null)?.crons;
    if (crons === undefined) continue;
    if (!Array.isArray(crons)) throw new Error(`${f.path}: "crons" must be an array`);
    for (const c of crons as { path?: unknown; schedule?: unknown }[]) {
      if (typeof c?.path !== 'string' || typeof c?.schedule !== 'string') {
        throw new Error(`${f.path}: every cron needs a string "path" and "schedule"`);
      }
      out.push({ path: c.path, schedule: c.schedule, source: f.path });
    }
  }
  return out;
}
