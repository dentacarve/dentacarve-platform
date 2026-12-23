/**
 * Team manuals, website part: opens every screen of the clinic portal, the
 * designer dashboard and the admin console with the demo accounts, saves a
 * screenshot and the position of every button, link and field on it.
 *
 *   pnpm --filter @dd/howto manual:web [dentist|designer|admin] [screen-id…]
 *
 * Output: tools/howto/.work/manual/<audience>/web-<id>.jpg + screens-web.json
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { CONSENT_STORAGE_KEY, makeConsent } from '../../../../packages/shared/src/analytics/consent';
import { WEB_URL, WORK } from '../config';
import { ensureDir, sleep } from '../media';
import type { Audience, CapturedScreen, Cta } from './types';

export const OUT = path.join(WORK, 'manual');
const VIEW = { w: 1440, h: 900 };
/** Tallest part of a long page kept in the manual. */
const MAX_H = 2400;

const EMAIL = {
  dentist: 'dr.demo@dentacarve.local',
  paygo: 'dr.paygo@dentacarve.local',
  designer: 'designer@dentacarve.local',
  qc: 'qc@dentacarve.local',
  admin: 'admin.demo@dentacarve.local',
} as const;
type Who = keyof typeof EMAIL | 'guest';

/** Case id by reference (demo data on the dev database). */
function caseId(ref: string): string {
  const id = execFileSync('psql', ['-d', 'dentacarve_dev', '-Atc', `select id from "Case" where reference='${ref}'`])
    .toString()
    .trim();
  if (!id) throw new Error(`No case ${ref}`);
  return id;
}
/** A pay-as-you-go demo clinic payment (method / status). */
function paymentId(where: string): string {
  return execFileSync('psql', [
    '-d',
    'dentacarve_dev',
    '-Atc',
    `select p.id from "Payment" p join "Membership" m on m."organizationId"=p."organizationId" join "UserIdentifier" u on u."userId"=m."userId" where u.value='${EMAIL.paygo}' and ${where} order by p."createdAt" desc limit 1`,
  ])
    .toString()
    .trim();
}

interface Spec {
  id: string;
  section: string;
  title: string;
  who: Who;
  path: string | (() => string);
  /** Do something first (open a dialog, go to step 2…). */
  open?: (p: Page) => Promise<void>;
  /** Only number the controls inside this part of the page. */
  scope?: string;
  /** Screenshot only the visible window instead of the whole page. */
  viewport?: boolean;
  /** Also capture each tab of the page as its own screen. */
  tabs?: boolean;
  /** Number the menu on the left too (only on the "getting around" screen). */
  withMenu?: boolean;
}

const click = (name: string | RegExp, role: 'button' | 'link' | 'tab' = 'button') => async (p: Page) => {
  await p.getByRole(role, { name }).first().click();
  await sleep(900);
};

/* ------------------------------------------------------------------ screens */

const DENTIST: Spec[] = [
  { id: 'login', section: 'Signing in', title: 'Sign-in page', who: 'guest', path: '/login' },
  {
    id: 'login-code',
    section: 'Signing in',
    title: 'Sign-in page: entering the code',
    who: 'guest',
    path: '/login',
    open: async (p) => {
      await p.getByRole('radio', { name: 'Email' }).click();
      await p.getByRole('textbox').first().fill(EMAIL.dentist);
      await p.getByRole('button', { name: 'Send code' }).click();
      await p.locator('[data-dev-only]').first().waitFor({ state: 'attached', timeout: 20_000 });
      await sleep(800);
    },
  },
  { id: 'home', section: 'Getting around', title: 'Home (dashboard)', who: 'dentist', path: '/app', withMenu: true },
  { id: 'new-order', section: 'Ordering a design', title: 'New order', who: 'dentist', path: '/app/new' },
  { id: 'cases', section: 'Your cases', title: 'Cases list', who: 'dentist', path: '/app/cases' },
  { id: 'case-draft', section: 'Your cases', title: 'Case: draft (not sent yet)', who: 'dentist', path: () => `/app/cases/${caseId('DC-10169')}` },
  { id: 'case-in-design', section: 'Your cases', title: 'Case: in design', who: 'dentist', path: () => `/app/cases/${caseId('DC-10174')}` },
  { id: 'case-on-hold', section: 'Your cases', title: 'Case: designer needs information', who: 'dentist', path: () => `/app/cases/${caseId('DC-10128')}` },
  { id: 'case-preview', section: 'Checking and approving', title: 'Case: design ready to check', who: 'dentist', path: () => `/app/cases/${caseId('DC-10173')}` },
  { id: 'case-review', section: 'Checking and approving', title: '3D review page', who: 'dentist', path: () => `/app/cases/${caseId('DC-10173')}/review` },
  {
    id: 'case-review-changes',
    section: 'Checking and approving',
    title: '3D review: asking for changes',
    who: 'dentist',
    path: () => `/app/cases/${caseId('DC-10173')}/review`,
    open: click(/Request changes/i),
    viewport: true,
  },
  { id: 'case-revision', section: 'Your cases', title: 'Case: changes requested', who: 'dentist', path: () => `/app/cases/${caseId('DC-10139')}` },
  { id: 'case-pay', section: 'Paying', title: 'Case: waiting for payment', who: 'paygo', path: () => `/app/cases/${caseId('PAYGO-AWAITING-PAYMENT')}` },
  { id: 'pay', section: 'Paying', title: 'Payment page', who: 'paygo', path: () => `/app/cases/${caseId('PAYGO-AWAITING-PAYMENT')}/pay` },
  {
    id: 'payment-status',
    section: 'Paying',
    title: 'Payment status',
    who: 'paygo',
    path: () => `/app/payments/${paymentId(`p.method='test' and p.status='CAPTURED'`)}`,
  },
  {
    id: 'bank-transfer',
    section: 'Paying',
    title: 'Bank transfer details',
    who: 'paygo',
    path: () => `/app/payments/${paymentId(`p.method='bank_transfer'`)}/bank-transfer`,
  },
  { id: 'case-files', section: 'Downloading files', title: 'Case: paid, files ready', who: 'dentist', path: () => `/app/cases/${caseId('DC-10161')}` },
  { id: 'case-completed', section: 'Downloading files', title: 'Case: completed', who: 'dentist', path: () => `/app/cases/${caseId('DEMO-COMPLETED')}` },
  { id: 'case-cancelled', section: 'Your cases', title: 'Case: cancelled', who: 'dentist', path: () => `/app/cases/${caseId('DC-10127')}` },
  { id: 'scanners', section: 'Scanners', title: 'Connected scanners', who: 'dentist', path: '/app/scanners' },
  { id: 'billing', section: 'Plan, credits and bills', title: 'Plan and credits', who: 'dentist', path: '/app/billing' },
  { id: 'statements', section: 'Plan, credits and bills', title: 'Monthly statements', who: 'dentist', path: '/app/billing/statements' },
  { id: 'alerts', section: 'Alerts and account', title: 'Alerts', who: 'dentist', path: '/app/alerts' },
  { id: 'account', section: 'Alerts and account', title: 'Account', who: 'dentist', path: '/app/account' },
  { id: 'help', section: 'Help', title: 'Help centre', who: 'guest', path: '/help/dentist' },
];

const DESIGNER: Spec[] = [
  { id: 'queue', section: 'Getting around', title: 'My queue (designer home)', who: 'designer', path: '/designer', withMenu: true, tabs: true },
  { id: 'case-assigned', section: 'Working on a case', title: 'Case workbench: new case for you', who: 'designer', path: () => `/designer/cases/${caseId('DC-10122')}` },
  { id: 'case-in-design', section: 'Working on a case', title: 'Case workbench: designing', who: 'designer', path: () => `/designer/cases/${caseId('DC-10174')}` },
  { id: 'case-revision', section: 'Working on a case', title: 'Case workbench: dentist asked for changes', who: 'designer', path: () => `/designer/cases/${caseId('DC-10139')}` },
  { id: 'case-on-hold', section: 'Working on a case', title: 'Case workbench: waiting for the dentist', who: 'designer', path: () => `/designer/cases/${caseId('DC-10128')}` },
  { id: 'case-preview', section: 'Working on a case', title: 'Case workbench: sent to the dentist', who: 'designer', path: () => `/designer/cases/${caseId('DC-10173')}` },
  { id: 'qc', section: 'Quality check', title: 'Quality check list', who: 'qc', path: '/designer/qc', withMenu: true },
  { id: 'qc-review', section: 'Quality check', title: 'Quality check of one design', who: 'qc', path: () => `/designer/qc/${caseId('DC-10158')}` },
  { id: 'earnings', section: 'Earnings', title: 'Earnings', who: 'designer', path: '/designer/earnings', tabs: true },
];

const adminPage = (id: string, section: string, title: string, p: string, more: Partial<Spec> = {}): Spec => ({
  id,
  section,
  title,
  who: 'admin',
  path: p,
  tabs: true,
  ...more,
});

const ADMIN: Spec[] = [
  adminPage('overview', 'Getting around', 'Overview (admin home)', '/admin', { withMenu: true }),
  adminPage('monitoring', 'Daily operations', 'Monitoring', '/admin/monitoring'),
  adminPage('cases', 'Daily operations', 'All cases', '/admin/cases'),
  { id: 'case', section: 'Daily operations', title: 'One case (admin view)', who: 'admin', path: () => `/admin/cases/${caseId('DC-10174')}` },
  adminPage('designers', 'Daily operations', 'Designers', '/admin/designers'),
  adminPage('chats', 'Daily operations', 'Chats', '/admin/chats'),
  { id: 'chat', section: 'Daily operations', title: 'One chat', who: 'admin', path: () => `/admin/chats/${caseId('DC-10174')}` },
  adminPage('payments', 'Money', 'Payments', '/admin/payments'),
  adminPage('invoices', 'Money', 'Invoices', '/admin/invoices'),
  adminPage('payment-routing', 'Money', 'Payment routing', '/admin/payment-routing'),
  adminPage('credit-packs', 'Money', 'Credit packs', '/admin/credit-packs'),
  adminPage('reports', 'Money', 'Reports', '/admin/reports'),
  adminPage('expenses', 'Money', 'Expenses', '/admin/expenses'),
  adminPage('analytics', 'Money', 'Analytics', '/admin/analytics'),
  adminPage('config', 'Setup', 'Config centre', '/admin/config'),
  adminPage('case-types', 'Setup', 'Case types', '/admin/case-types'),
  adminPage('tiers', 'Setup', 'Turnaround tiers', '/admin/tiers'),
  adminPage('pricing', 'Setup', 'Pricing', '/admin/pricing'),
  adminPage('workflow', 'Setup', 'Workflow', '/admin/workflow'),
  adminPage('plans', 'Setup', 'Plans & credits', '/admin/plans'),
  adminPage('templates', 'Messages', 'Notification templates', '/admin/templates'),
  adminPage('whatsapp', 'Messages', 'WhatsApp', '/admin/whatsapp'),
  adminPage('push', 'Messages', 'Push notifications', '/admin/push'),
  adminPage('integrations', 'Connections', 'Scanner integrations', '/admin/integrations'),
  adminPage('ai', 'Connections', 'AI & scan checks', '/admin/ai'),
  adminPage('releases', 'Connections', 'App releases', '/admin/releases'),
  adminPage('orgs', 'People and access', 'Customers', '/admin/orgs'),
  adminPage('users', 'People and access', 'Users', '/admin/users'),
  adminPage('roles', 'People and access', 'Roles & permissions', '/admin/roles'),
  adminPage('audit', 'People and access', 'Audit log', '/admin/audit'),
];

export const SPECS: Record<Audience, Spec[]> = { dentist: DENTIST, designer: DESIGNER, admin: ADMIN };

/* ------------------------------------------------------------------ capture */

const HIDE = '[data-dev-only],nextjs-portal,[data-nextjs-toast]{display:none!important} *{caret-color:transparent!important}';

/** Runs in the page: every visible control with its name and box. */
function collect(args: { scope: string | null; withMenu: boolean; maxH: number }) {
  const root = (args.scope && document.querySelector(args.scope)) || document.body;
  const SEL =
    'a[href],button,[role=button],[role=tab],[role=switch],[role=checkbox],[role=radio],[role=combobox],[role=menuitem],input:not([type=hidden]),select,textarea,summary';
  const all = Array.from(root.querySelectorAll<HTMLElement>(SEL));
  const out: {
    label: string;
    kind: string;
    x: number;
    y: number;
    w: number;
    h: number;
    href?: string;
    repeats?: number;
  }[] = [];
  const firstRowOf = new Map<Element, Element>();
  const nameOf = (el: HTMLElement): string => {
    const aria = el.getAttribute('aria-label');
    if (aria) return aria;
    const by = el.getAttribute('aria-labelledby');
    if (by) {
      const t = by
        .split(' ')
        .map((i) => document.getElementById(i)?.innerText ?? '')
        .join(' ')
        .trim();
      if (t) return t;
    }
    if (el.id) {
      const l = document.querySelector<HTMLElement>(`label[for="${CSS.escape(el.id)}"]`);
      if (l?.innerText.trim()) return l.innerText.trim();
    }
    const wrap = el.closest('label');
    if (wrap && wrap !== el && wrap.innerText.trim()) return wrap.innerText.trim();
    const text = (el.innerText || el.querySelector('img')?.alt || '').trim();
    if (text) return text;
    const ph = el.getAttribute('placeholder') || el.getAttribute('title') || (el as HTMLInputElement).value;
    return ph || '';
  };
  for (const el of all) {
    if (el.closest('[data-dev-only],nextjs-portal')) continue;
    if (!args.withMenu && !args.scope && el.closest('aside')) continue;
    // A control inside another collected control (e.g. an input inside a styled label) counts once.
    if (el.parentElement?.closest(SEL) && all.includes(el.parentElement.closest(SEL) as HTMLElement)) continue;
    const st = getComputedStyle(el);
    if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) === 0) continue;
    let r = el.getBoundingClientRect();
    // Hidden native inputs behind a custom control: use the visible label instead.
    if ((r.width < 4 || r.height < 4) && el.closest('label')) r = el.closest('label')!.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const y = r.top + scrollY;
    if (y > args.maxH - 10) continue;
    // Lists: number the first row only, and say how many rows repeat it.
    const row = el.closest('tbody tr, ul > li, ol > li, [role=row], [data-row]');
    if (row && row.parentElement && row.parentElement.children.length >= 3) {
      const first = row.parentElement.firstElementChild!;
      if (row !== first) {
        firstRowOf.set(row.parentElement, first);
        const twin = out.find((o) => (o as { _row?: Element })._row === first && o.kind === kindOf(el));
        if (twin) twin.repeats = row.parentElement.children.length;
        continue;
      }
    }
    const label = nameOf(el).replace(/\s+/g, ' ').trim().slice(0, 90);
    const item = {
      label: label || '(icon)',
      kind: kindOf(el),
      x: Math.round(r.left + scrollX),
      y: Math.round(y),
      w: Math.round(r.width),
      h: Math.round(r.height),
      href: el instanceof HTMLAnchorElement ? el.getAttribute('href') ?? undefined : undefined,
      _row: row && row.parentElement && row.parentElement.children.length >= 3 ? row : undefined,
    };
    out.push(item);
  }
  function kindOf(el: HTMLElement): string {
    const role = el.getAttribute('role');
    const tag = el.tagName.toLowerCase();
    const type = (el as HTMLInputElement).type;
    if (role === 'tab') return 'tab';
    if (role === 'switch') return 'switch';
    if (role === 'menuitem') return 'menu';
    if (role === 'radio' || role === 'checkbox' || type === 'radio' || type === 'checkbox') return 'choice';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || role === 'combobox') return 'field';
    if (tag === 'a') return 'link';
    return 'button';
  }
  return out.map(({ _row, ...o }: { _row?: Element } & (typeof out)[number]) => o);
}

async function signIn(browser: Browser, email: string): Promise<BrowserContext['storageState'] extends () => Promise<infer S> ? S : never> {
  const cache = path.join(OUT, 'sessions', `${email}.json`);
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'));
  const ctx = await browser.newContext({ viewport: { width: VIEW.w, height: VIEW.h } });
  await ctx.addCookies([{ name: 'dc_locale', value: 'en', url: WEB_URL }]);
  const page = await ctx.newPage();
  for (let i = 0; ; i++) {
    await page.goto(`${WEB_URL}/login?lang=en`);
    await page.getByRole('radio', { name: 'Email' }).click();
    await page.getByRole('textbox').first().fill(email);
    await page.getByRole('button', { name: 'Send code' }).click();
    const fill = page.getByRole('button', { name: 'Fill' });
    if (await fill.waitFor({ timeout: 8_000 }).then(() => true, () => false)) {
      await fill.click();
      break;
    }
    if (i > 4) throw new Error(`Could not sign in ${email}`);
    await sleep(31_000); // one code per 30 s
  }
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30_000 });
  const state = await ctx.storageState();
  ensureDir(path.dirname(cache));
  writeFileSync(cache, JSON.stringify(state));
  await ctx.close();
  return state;
}

async function shoot(page: Page, spec: Spec, audience: Audience, id: string, title: string, at: string): Promise<CapturedScreen> {
  await page.evaluate(() => scrollTo(0, 0));
  await sleep(300);
  const full = await page.evaluate(() => document.documentElement.scrollHeight);
  // A tall screenshot resizes the page, which makes charts draw themselves in again:
  // resize first and wait, so they are complete in the picture.
  const charts = !spec.viewport && (await page.locator('.recharts-surface').count()) > 0;
  if (charts) {
    await page.setViewportSize({ width: VIEW.w, height: Math.min(MAX_H, Math.max(VIEW.h, full)) });
    await sleep(2500);
  }
  const height = spec.viewport ? VIEW.h : Math.min(MAX_H, Math.max(VIEW.h, full));
  const ctas = (await page.evaluate(collect, {
    scope: spec.scope ?? (spec.viewport ? '[role=dialog]' : null),
    withMenu: !!spec.withMenu,
    maxH: height,
  })) as Omit<Cta, 'n'>[];
  // Dialog open: number the dialog's controls only (when there is one).
  const file = path.join(OUT, audience, `web-${id}.jpg`);
  ensureDir(path.dirname(file));
  await page.screenshot({
    path: file,
    type: 'jpeg',
    quality: 82,
    fullPage: !spec.viewport,
    clip: { x: 0, y: 0, width: VIEW.w, height },
  });
  return {
    id: `web-${id}`,
    audience,
    platform: 'web',
    section: spec.section,
    title,
    at,
    image: path.relative(OUT, file),
    width: VIEW.w,
    height,
    ctas: ctas
      .sort((a, b) => (Math.abs(a.y - b.y) < 12 ? a.x - b.x : a.y - b.y))
      .map((c, i) => ({ ...c, n: i + 1 }) as Cta),
  };
}

export async function captureWeb(audience: Audience, only: string[] = []): Promise<CapturedScreen[]> {
  const browser = await chromium.launch({ channel: 'chrome' });
  const results: CapturedScreen[] = [];
  const store = path.join(OUT, audience, 'screens-web.json');
  const previous: CapturedScreen[] = existsSync(store) ? JSON.parse(readFileSync(store, 'utf8')) : [];
  const contexts = new Map<Who, BrowserContext>();
  const ctxFor = async (who: Who) => {
    let ctx = contexts.get(who);
    if (ctx) return ctx;
    ctx = await browser.newContext({
      viewport: { width: VIEW.w, height: VIEW.h },
      locale: 'en-IN',
      colorScheme: 'light',
      ...(who === 'guest' ? {} : { storageState: await signIn(browser, EMAIL[who]) }),
    });
    await ctx.addCookies([{ name: 'dc_locale', value: 'en', url: WEB_URL }]);
    // tsx keeps function names with a __name() helper the page does not have.
    await ctx.addInitScript('window.__name = (f) => f;');
    await ctx.addInitScript(
      ([k, v]) => localStorage.setItem(k, v),
      [CONSENT_STORAGE_KEY, JSON.stringify(makeConsent({ analytics: false, marketing: false }))] as const,
    );
    contexts.set(who, ctx);
    return ctx;
  };
  for (const spec of SPECS[audience]) {
    if (only.length && !only.includes(spec.id)) {
      results.push(...previous.filter((s) => s.id === `web-${spec.id}` || s.id.startsWith(`web-${spec.id}--`)));
      continue;
    }
    const ctx = await ctxFor(spec.who);
    const page = await ctx.newPage();
    let at = '';
    try {
      at = typeof spec.path === 'function' ? spec.path() : spec.path;
      await page.goto(`${WEB_URL}${at}`, { waitUntil: 'networkidle', timeout: 45_000 }).catch(() => undefined);
      await page.addStyleTag({ content: HIDE });
      await page.evaluate(() => document.fonts.ready);
      await sleep(1200);
      // Charts draw themselves in; wait until they are complete.
      if (await page.locator('.recharts-surface').count()) await sleep(2500);
      if (spec.who !== 'guest' && new URL(page.url()).pathname.startsWith('/login')) {
        throw new Error('signed out (delete .work/manual/sessions and run again)');
      }
      if (spec.open) await spec.open(page);
      await sleep(500);
      results.push(await shoot(page, spec, audience, spec.id, spec.title, at));
      console.log(`✓ ${audience} ${spec.id}`);
      if (spec.tabs) {
        const tabs = page.locator('main [role=tab]');
        const n = await tabs.count();
        for (let i = 1; i < n; i++) {
          const tab = tabs.nth(i);
          const name = ((await tab.innerText()).trim() || `Tab ${i + 1}`).replace(/\s+/g, ' ');
          await tab.click();
          await page.waitForLoadState('networkidle').catch(() => undefined);
          await sleep(1000);
          const tid = `${spec.id}--${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
          results.push(await shoot(page, spec, audience, tid, `${spec.title}: ${name} tab`, at));
          console.log(`  ✓ tab ${name}`);
        }
      }
    } catch (e) {
      console.error(`✗ ${audience} ${spec.id}: ${(e as Error).message.split('\n')[0]}`);
    } finally {
      await page.close();
    }
  }
  await browser.close();
  ensureDir(path.dirname(store));
  writeFileSync(store, JSON.stringify(results, null, 1));
  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [aud, ...only] = process.argv.slice(2);
  const list = (aud ? [aud] : ['dentist', 'designer', 'admin']) as Audience[];
  for (const a of list) await captureWeb(a, only);
}
