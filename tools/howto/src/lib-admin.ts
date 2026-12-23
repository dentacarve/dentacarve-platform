/**
 * Shared helpers for the admin console videos. The console is English only,
 * so labels are the literal English strings from apps/web/src/app/(admin).
 *
 * Safety: recordings run against the shared dev database. Case actions use
 * fresh demo cases; settings screens are shown and typed into, but the final
 * confirm is only pointed at (see `pointAt`) unless the flow restores the value.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Locator } from 'playwright';
import { ACCOUNTS, ROOT, type AccountKey } from './config';
import { session } from './fixtures';
import { sleep } from './media';
import type { WebCtx, WebFlow } from './web/driver';

const API = process.env.HOWTO_API_URL ?? 'http://localhost:4000';

/** Call the API as a demo account (default: the demo admin). */
export async function api<T = unknown>(
  method: string,
  url: string,
  opts: { as?: AccountKey; email?: string; body?: unknown; org?: string; idem?: boolean } = {},
): Promise<T> {
  const s = await session(opts.email ?? ACCOUNTS[opts.as ?? 'admin']);
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    authorization: `Bearer ${s.token}`,
  };
  const org = opts.org ?? s.orgId;
  if (org) headers['x-org-id'] = org;
  if (opts.idem) headers['idempotency-key'] = `howto-${Date.now()}-${Math.random()}`;
  const r = await fetch(`${API}/v1${url}`, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${url} → ${r.status} ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : null) as T;
}

/** Run SQL on the dev database (psql). Only for throwaway demo rows. */
export function sql(query: string): string {
  const env = readFileSync(path.join(ROOT, 'apps/api/.env'), 'utf8');
  const url = /^DATABASE_URL=(.*)$/m.exec(env)?.[1]?.replace(/^["']|["']$/g, '');
  if (!url || !/localhost|127\.0\.0\.1/.test(url)) throw new Error('No local DATABASE_URL');
  return execFileSync('psql', [url.replace(/\?.*$/, ''), '-At', '-c', query], { encoding: 'utf8' }).trim();
}

/** The visible sidebar link. */
export function sideLink(c: WebCtx, name: string): Locator {
  return c.page.locator('aside nav').getByRole('link', { name, exact: true }).filter({ visible: true }).first();
}

/** Wait for the page's data to load. */
export async function settle(c: WebCtx, ms = 700): Promise<void> {
  await c.page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
  // Wait for loading skeletons (LoadingBlock, role=status "Loading…") to go.
  await c.page
    .waitForFunction(() => !document.querySelector('main [role="status"][aria-label^="Loading"]'), undefined, { timeout: 15_000 })
    .catch(() => undefined);
  await sleep(ms);
}

/** Click a sidebar item and wait for the page. */
export async function nav(c: WebCtx, name: string, url?: RegExp): Promise<void> {
  await c.click(sideLink(c, name));
  if (url) await c.page.waitForURL(url, { timeout: 30_000 });
  await settle(c);
}

/** Ripple at an element without a real click (e.g. before choosing in a native select). */
async function ripple(c: WebCtx, target: Locator): Promise<void> {
  await c.hover(target);
  const box = await target.boundingBox();
  if (!box) return;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await c.page.evaluate(
    ([px, py]) => {
      window.dispatchEvent(new MouseEvent('mousedown', { clientX: px, clientY: py }));
      setTimeout(() => window.dispatchEvent(new MouseEvent('mouseup', { clientX: px, clientY: py })), 90);
    },
    [x, y] as const,
  );
  await sleep(350);
}

/** Choose an option in a native <select> (by visible label). */
export async function pick(c: WebCtx, select: Locator, option: string | RegExp | { index: number }): Promise<void> {
  await ripple(c, select);
  if (typeof option === 'string') await select.selectOption({ label: option });
  else if (option instanceof RegExp) {
    const labels = await select.locator('option').allTextContents();
    const hit = labels.find((l) => option.test(l));
    if (!hit) throw new Error(`No option ${option} in [${labels.join(' | ')}]`);
    await select.selectOption({ label: hit });
  } else await select.selectOption({ index: option.index });
  await sleep(500);
}

/** Point at a button and press it visually, without firing it (for final Save/Publish on shared settings). */
export async function pointAt(c: WebCtx, target: Locator): Promise<void> {
  await ripple(c, target);
}

/** The open dialog. */
export function dialog(c: WebCtx): Locator {
  return c.page.getByRole('dialog').last();
}

/** Type the audit reason in the open confirm dialog. */
export async function reason(c: WebCtx, text = 'How-to video demo'): Promise<void> {
  const box = dialog(c).getByLabel(/Reason|What is changing/).first();
  await box.waitFor({ state: 'visible', timeout: 10_000 });
  await c.type(box, text);
}

/** Close the open dialog with its Cancel button. */
export async function cancel(c: WebCtx): Promise<void> {
  const d = dialog(c);
  const b = d.getByRole('button', { name: 'Cancel', exact: true });
  if (await b.count()) await c.click(b.first());
  else await c.click(d.getByRole('button', { name: 'Close' }).first());
  await d.waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => undefined);
}

/** Smoothly scroll the page so `target` sits near the top (mouse wheel, like a person). */
export async function scrollTo(c: WebCtx, target: Locator, top = 110): Promise<void> {
  await target.waitFor({ state: 'attached', timeout: 15_000 });
  await keepMouseOnContent(c);
  for (let i = 0; i < 40; i++) {
    const box = await target.boundingBox();
    if (!box) break;
    const d = box.y - top;
    if (Math.abs(d) < 30) break;
    const before = await c.page.evaluate(() => window.scrollY);
    await c.page.mouse.wheel(0, Math.sign(d) * Math.min(Math.abs(d), 140));
    await sleep(45);
    if ((await c.page.evaluate(() => window.scrollY)) === before) {
      // Not the window: let Playwright bring it into view.
      await target.scrollIntoViewIfNeeded();
      break;
    }
  }
  await sleep(300);
}

/** Scroll by a number of pixels, smoothly. */
export async function scrollBy(c: WebCtx, dy: number): Promise<void> {
  await keepMouseOnContent(c);
  const steps = Math.max(1, Math.round(Math.abs(dy) / 120));
  for (let i = 0; i < steps; i++) {
    await c.page.mouse.wheel(0, dy / steps);
    await sleep(45);
  }
  await sleep(300);
}

async function keepMouseOnContent(c: WebCtx): Promise<void> {
  // The sidebar has its own scroll: keep the pointer over the page content.
  await c.page.mouse.move(900, 500, { steps: 8 });
}

/** Run something after the visible step without failing the recording. */
export async function quietly(fn: () => Promise<unknown>): Promise<void> {
  await fn().catch((e) => console.warn(`cleanup: ${(e as Error).message}`));
}

const afterTasks: (() => Promise<unknown>)[] = [];
let hooked = false;
/**
 * Undo/cleanup that must happen after the recording (the page must not change
 * on camera). Runs when the recorder process is about to exit.
 */
export function afterRecording(fn: () => Promise<unknown>): void {
  afterTasks.push(fn);
  if (hooked) return;
  hooked = true;
  process.once('beforeExit', () => {
    void (async () => {
      while (afterTasks.length) await quietly(afterTasks.shift()!);
    })();
  });
}

/** Throwaway clinic + owner (dev only) for suspend / role / credit demos. */
export const HOWTO_CLINIC = { email: 'howto.clinic@dentacarve.local', name: 'Dr. Howto Demo', org: 'Howto Demo Clinic' };
export async function throwawayClinic(): Promise<{ userId: string; orgId: string }> {
  // Look it up in the database first: its API sign-in may have been revoked by a suspension demo.
  const known = sql(
    `select m."userId"||'|'||m."organizationId" from "Membership" m join "Organization" o on o.id=m."organizationId" ` +
      `join "UserIdentifier" i on i."userId"=m."userId" where o."displayName"='${HOWTO_CLINIC.org}' and lower(i.value)='${HOWTO_CLINIC.email}' limit 1`,
  );
  if (known) {
    const [userId, orgId] = known.split('|');
    return { userId: userId!, orgId: orgId! };
  }
  const s = await session(HOWTO_CLINIC.email);
  const h = { authorization: `Bearer ${s.token}`, 'content-type': 'application/json' };
  const get = async <T>(u: string) => (await (await fetch(`${API}/v1${u}`, { headers: h })).json()) as T;
  await fetch(`${API}/v1/me`, { method: 'PATCH', headers: h, body: JSON.stringify({ name: HOWTO_CLINIC.name }) });
  let orgs = await get<{ id: string; displayName: string }[]>('/orgs');
  if (!orgs.some((o) => o.displayName === HOWTO_CLINIC.org)) {
    const r = await fetch(`${API}/v1/orgs`, {
      method: 'POST',
      headers: h,
      body: JSON.stringify({ typeCode: 'CLINIC', displayName: HOWTO_CLINIC.org, countryCode: 'IN', billingCurrency: 'INR' }),
    });
    if (!r.ok) throw new Error(`create clinic → ${r.status} ${await r.text()}`);
    orgs = await get('/orgs');
  }
  const org = orgs.find((o) => o.displayName === HOWTO_CLINIC.org)!;
  return { userId: s.userId, orgId: org.id };
}

/** Replace a field's value by typing (select all first). */
export async function retype(c: WebCtx, target: Locator, text: string): Promise<void> {
  await c.hover(target);
  await target.click();
  await target.press('ControlOrMeta+a');
  await target.pressSequentially(text, { delay: 60 });
}

/**
 * Settings pages save through a confirm dialog ("Save setting"). Open it, type
 * the reason, point at the confirm button, then Cancel and Discard the local
 * edits: nothing is written to the shared settings.
 */
export async function saveButNotReally(c: WebCtx, saveLabel: string, why: string): Promise<void> {
  await c.click(c.page.getByRole('button', { name: saveLabel, exact: true }).first());
  await dialog(c).waitFor();
  await reason(c, why);
  const confirm = dialog(c).getByRole('button').filter({ hasNotText: /^(Cancel|Close)$/ }).last();
  await pointAt(c, confirm);
  await sleep(1100);
  await cancel(c);
  const discard = c.page.getByRole('button', { name: 'Discard', exact: true });
  for (const b of await discard.all()) if (await b.isEnabled().catch(() => false)) await b.click().catch(() => undefined);
}

/** Notes marker on every expense a video creates; those rows are removed after recording. */
export const DEMO_EXPENSE_NOTE = 'How-to video demo';
const REAL_EXPENSES = ['Domain registration', 'Dental Expo stall (3x3 m)'];

/** Delete (API, audited) then purge every demo expense. Never touches the real rows. */
export async function purgeDemoExpenses(): Promise<string[]> {
  const rows = sql(
    `select id||'|'||item from "Expense" where notes like '${DEMO_EXPENSE_NOTE}%' ` +
      `and item not in (${REAL_EXPENSES.map((x) => `'${x}'`).join(',')})`,
  )
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('|') as [string, string]);
  for (const [id] of rows) await api('DELETE', `/admin/expenses/${id}`).catch(() => undefined);
  if (rows.length) {
    const ids = rows.map(([id]) => `'${id}'`).join(',');
    sql(`delete from "ExpenseEditHistory" where "expenseId" in (${ids}); delete from "Expense" where id in (${ids});`);
  }
  return rows.map(([, item]) => item);
}

/**
 * Wrap a flow: actions time out instead of hanging the recorder, and each
 * step is logged so a failure names its step.
 */
export function adminFlow(f: WebFlow): WebFlow {
  const steps: WebFlow['steps'] = {};
  for (const [id, fn] of Object.entries(f.steps)) {
    steps[id] = async (c) => {
      c.page.setDefaultTimeout(20_000);
      c.page.setDefaultNavigationTimeout(30_000);
      if (process.env.HOWTO_DEBUG) console.log(`  · ${f.article} ${id}`);
      try {
        await fn(c);
      } catch (e) {
        throw new Error(`step "${id}": ${(e as Error).message.split('\n')[0]}`);
      }
    };
  }
  return { ...f, steps };
}

/** Drop a cached API sign-in (e.g. after a suspension revoked it) so the next run signs in again. */
export function forgetApiSession(email: string): void {
  const f = path.join(ROOT, 'tools/howto/.work/api-sessions.json');
  try {
    const all = JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>;
    delete all[email];
    writeFileSync(f, JSON.stringify(all));
  } catch {
    /* nothing cached */
  }
}
