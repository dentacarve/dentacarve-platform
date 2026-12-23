/**
 * Gate: nothing reaches main that quietly raises the database bill.
 *
 * Ported from the earlier app `scripts/check-db-cost.ts`. Changes:
 *   - scans EVERY vercel.json in the monorepo (node_modules etc. skipped),
 *     because apps/api, apps/web and workers/python all share one Neon database;
 *   - fails on the DentaCarve cron rule (minute 30 only, never more often than
 *     hourly) regardless of the total, not just on "always-on" cadences.
 *
 * Raising the cost ON PURPOSE means editing `.github/db-cost-baseline.json`
 * in the same commit, with a name, a date and a reason. That edit IS the
 * approval, recorded in the repo rather than in somebody's memory.
 *
 *   pnpm db:cost
 *   pnpm db:cost -- --json
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  collectCrons,
  cronCost,
  DEFAULT_SUSPEND_SECONDS,
  ruleViolations,
  type CronEntry,
} from './db-cost';

const BASELINE_REL = '.github/db-cost-baseline.json';
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  '.turbo',
  '.venv',
  '.vercel',
  'dist',
  'build',
  'coverage',
  'Pods',
  '.gradle',
]);

interface Baseline {
  awakeMinutesPerDay: number;
  suspendSeconds?: number;
  approvedBy: string;
  reviewedOn: string;
  reason: string;
}

function fail(lines: string[]): never {
  console.error('\n' + lines.join('\n') + '\n');
  process.exit(1);
}

/** Walk up from cwd to the workspace root, so the script works from any package. */
function findRoot(): string {
  let dir = process.cwd();
  for (;;) {
    if (existsSync(path.join(dir, 'pnpm-workspace.yaml'))) return dir;
    const up = path.dirname(dir);
    if (up === dir) throw new Error('pnpm-workspace.yaml not found above ' + process.cwd());
    dir = up;
  }
}

function findVercelConfigs(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (!SKIP_DIRS.has(ent.name)) walk(path.join(dir, ent.name));
      } else if (ent.isFile() && ent.name === 'vercel.json') {
        out.push(path.relative(root, path.join(dir, ent.name)));
      }
    }
  };
  walk(root);
  return out.sort();
}

function main() {
  const json = process.argv.includes('--json');
  const root = findRoot();
  const files = findVercelConfigs(root);
  const crons: CronEntry[] = collectCrons(
    files.map((p) => ({ path: p, json: JSON.parse(readFileSync(path.join(root, p), 'utf8')) })),
  );
  const baseline: Baseline = JSON.parse(readFileSync(path.join(root, BASELINE_REL), 'utf8'));

  for (const field of ['approvedBy', 'reviewedOn', 'reason'] as const) {
    if (!String(baseline[field] ?? '').trim()) {
      fail([
        `${BASELINE_REL} has an empty \`${field}\`.`,
        '',
        'The baseline is an approval record, not just a number. Whoever raises',
        'it says who they are, when, and why.',
      ]);
    }
  }

  const violations = ruleViolations(crons);
  // Unparseable schedules are reported as rule violations; only cost the rest.
  const parseable = crons.filter(
    (c) => !violations.some((v) => v.cron === c && v.reason.startsWith('cannot parse')),
  );
  const report = cronCost(parseable, baseline.suspendSeconds ?? DEFAULT_SUSPEND_SECONDS);

  if (json) {
    console.info(JSON.stringify({ files, crons, report, violations, baseline }, null, 2));
  } else {
    console.info('Database cost — scheduled work only\n');
    console.info(`  vercel.json files ......... ${files.length}`);
    for (const f of files) {
      const n = crons.filter((c) => c.source === f).length;
      console.info(`    ${f}  (${n} cron${n === 1 ? '' : 's'})`);
    }
    for (const c of crons)
      console.info(`  cron  ${c.schedule.padEnd(14)} ${c.path}  [${c.source}]`);
    console.info(`  invocations / day ......... ${report.invocationsPerDay}`);
    console.info(`  compute wakes / day ....... ${report.wakeEventsPerDay}`);
    console.info(
      `  AWAKE MINUTES / DAY ....... ${report.awakeMinutesPerDay}  (baseline ${baseline.awakeMinutesPerDay})`,
    );
    console.info(
      `  that is ................... ${(report.uptimeFraction * 100).toFixed(1)}% of the day`,
    );
    console.info(
      `  ~CU-hours / month ......... ${report.cuHoursPerMonth}  (at Neon's 0.25 CU floor)\n`,
    );
  }

  // ── The DentaCarve rule, called out regardless of the number ─────────
  if (violations.length > 0) {
    fail([
      'DATABASE COST GATE — cron rule broken',
      '',
      'DentaCarve rule: every cron fires on minute 30, none more often than hourly,',
      'so all scheduled work shares ONE Neon wake window an hour.',
      '',
      ...violations.map(
        (v) => `    ${v.cron.schedule}  ${v.cron.path}  [${v.cron.source}]\n      → ${v.reason}`,
      ),
      '',
      'Move the job onto "30 * * * *" (or a slower schedule still on :30).',
      'Need exact-time work? Use a QStash delayed message, not a tighter cron.',
    ]);
  }

  if (report.awakeMinutesPerDay > baseline.awakeMinutesPerDay) {
    const extra = report.awakeMinutesPerDay - baseline.awakeMinutesPerDay;
    const extraCu = ((extra / 60) * 0.25 * 30).toFixed(1);
    fail([
      'DATABASE COST GATE — this change keeps the database awake longer',
      '',
      `    baseline   ${baseline.awakeMinutesPerDay} min/day`,
      `    this       ${report.awakeMinutesPerDay} min/day   (+${extra})`,
      `    roughly    +${extraCu} CU-hours a month, before any real traffic`,
      '',
      'If you want this, approve it on purpose: set `awakeMinutesPerDay` to',
      `${report.awakeMinutesPerDay} in ${BASELINE_REL}, in this commit, with your`,
      'name, the date and the reason. That edit IS the approval.',
    ]);
  }

  if (report.awakeMinutesPerDay < baseline.awakeMinutesPerDay) {
    console.info(
      `↓ ${baseline.awakeMinutesPerDay - report.awakeMinutesPerDay} min/day CHEAPER than the baseline.\n` +
        `  Ratchet \`awakeMinutesPerDay\` down to ${report.awakeMinutesPerDay} in ${BASELINE_REL}\n` +
        `  so the saving is locked in and cannot be given back silently.\n`,
    );
  }

  console.info(`✓ within the approved baseline (${baseline.approvedBy}, ${baseline.reviewedOn})`);
}

main();
