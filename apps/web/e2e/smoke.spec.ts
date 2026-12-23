import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import path from 'node:path';

/**
 * Logs in as the seeded admin and designer with the dev OTP code (devCode
 * auto-fill), visits every page, fails on console errors / uncaught page
 * errors, and saves full-page screenshots to docs/screens/.
 */
const SCREENS = path.join(__dirname, '..', 'docs', 'screens');

const ADMIN_PAGES = [
  ['/admin', 'admin-overview'],
  ['/admin/monitoring', 'admin-monitoring'],
  ['/admin/cases', 'admin-cases'],
  ['/admin/designers', 'admin-designers'],
  ['/admin/payments', 'admin-payments'],
  ['/admin/invoices', 'admin-invoices'],
  ['/admin/config', 'admin-config'],
  ['/admin/case-types', 'admin-case-types'],
  ['/admin/tiers', 'admin-tiers'],
  ['/admin/pricing', 'admin-pricing'],
  ['/admin/workflow', 'admin-workflow'],
  ['/admin/plans', 'admin-plans'],
  ['/admin/templates', 'admin-templates'],
  ['/admin/releases', 'admin-releases'],
  ['/admin/orgs', 'admin-orgs'],
  ['/admin/users', 'admin-users'],
  ['/admin/roles', 'admin-roles'],
  ['/admin/audit', 'admin-audit'],
] as const;

const DESIGNER_PAGES = [
  ['/designer', 'designer-queue'],
  ['/designer/earnings', 'designer-earnings'],
] as const;

// Expected noise: 404s from Phase 2 routes not deployed yet (adapter falls back to preview data)
// and 403s for designer-only calls (self-check list), both handled in the UI.
const IGNORED = [/status of 40[34]/, /Download the React DevTools/, /\[Fast Refresh\]/, /\[HMR\]/];

function watch(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !IGNORED.some((r) => r.test(m.text()))) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

/** Email or phone (national number, country picker left on India +91). */
async function login(page: Page, identifier: string) {
  await page.goto('/login');
  await page.waitForLoadState('networkidle');
  if (identifier.includes('@')) {
    await page.getByRole('radio', { name: 'Email' }).click();
    await page.getByLabel('Email', { exact: true }).fill(identifier);
  } else {
    await page.getByLabel('Mobile number').fill(identifier);
  }
  // Back-to-back runs hit the OTP resend cooldown: wait it out and send again.
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByRole('button', { name: 'Send code' }).click();
    const wait = page.getByRole('alert').filter({ hasText: /wait \d+ ?s/i });
    const which = await Promise.race([
      page
        .getByTestId('fill-dev-code')
        .waitFor()
        .then(() => 'code' as const),
      wait.waitFor().then(() => 'wait' as const),
    ]);
    if (which === 'code') break;
    const secs = Number((await wait.innerText()).match(/(\d+) ?s/)?.[1] ?? 30);
    await page.waitForTimeout((secs + 1) * 1000);
    await expect(page.getByRole('button', { name: 'Send code' })).toBeEnabled({ timeout: 40_000 });
  }
  await page.getByTestId('fill-dev-code').click();
  const verify = page.getByRole('button', { name: 'Verify and sign in' });
  // The form auto-submits on the 6th digit; click only if it is still there.
  await page
    .waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 5_000 })
    .catch(async () => {
      if (await verify.isEnabled()) await verify.click();
    });
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

async function visit(page: Page, url: string, name: string, errors: string[]) {
  const before = errors.length;
  await page.goto(url);
  await expect(page.locator('main h1').first()).toBeVisible();
  // Let queries settle (skeletons → data / preview data).
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await expect(page.locator('[aria-busy="true"]'))
    .toHaveCount(0, { timeout: 20_000 })
    .catch(() => undefined);
  await page.waitForTimeout(400);
  await page.screenshot({
    path: path.join(SCREENS, `${name}.png`),
    fullPage: true,
    caret: 'initial',
  });
  expect(errors.slice(before), `console errors on ${url}`).toEqual([]);
}

test('admin can sign in and open every admin page', async ({ page }) => {
  const errors = watch(page);
  await login(page, 'admin@dentacarve.local');
  await expect(page).toHaveURL(/\/admin/);
  for (const [url, name] of ADMIN_PAGES) await visit(page, url, name, errors);
  // Drill into the first case if there is one.
  await page.goto('/admin/cases');
  const open = page.getByRole('link', { name: 'Open' }).first();
  if (await open.count()) {
    await open.click();
    await expect(page.locator('main h1').first()).toBeVisible();
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.screenshot({
      path: path.join(SCREENS, 'admin-case-detail.png'),
      fullPage: true,
      caret: 'initial',
    });
  }
  expect(errors).toEqual([]);
});

test('designer can sign in and open the workspace', async ({ page }) => {
  const errors = watch(page);
  await login(page, 'designer@dentacarve.local');
  await expect(page).toHaveURL(/\/designer/);
  for (const [url, name] of DESIGNER_PAGES) await visit(page, url, name, errors);
  // Workbench for the first case in the queue (real or preview).
  await page.goto('/designer');
  const open = page.getByRole('link', { name: 'Open' }).first();
  await expect(open).toBeVisible();
  await open.click();
  await expect(page.getByTestId('model-viewer')).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.waitForTimeout(800);
  await page.screenshot({
    path: path.join(SCREENS, 'designer-workbench.png'),
    fullPage: true,
    caret: 'initial',
  });
  expect(errors).toEqual([]);
});

// ── Customer portal ──────────────────────────────────────────────────────

/** Wait until the cases list shows rows or its empty state, then return the first row link. */
async function firstCaseLink(page: Page, filter: string) {
  await page.goto(`/app/cases?filter=${filter}`);
  await page
    .locator(
      'tbody tr a, main p:has-text("Nothing to approve"), main p:has-text("No active cases")',
    )
    .first()
    .waitFor({ timeout: 30_000 });
  return page.locator('tbody tr a').first();
}

const FIXTURES = path.join(__dirname, '..', '..', 'api', 'prisma', 'fixtures');
const CUSTOMER_PAGES = [
  ['/app', 'customer-dashboard'],
  ['/app/cases', 'customer-cases'],
  ['/app/new', 'customer-new-order'],
  ['/app/billing', 'customer-billing'],
  ['/app/alerts', 'customer-alerts'],
  ['/app/account', 'customer-account'],
] as const;

test('public landing and legal pages render without a session', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Scan in');
  await expect(page.locator('#services li').first()).toBeVisible();
  // Plans and per-design prices live on /pricing (GET /v1/public/plans + /v1/public/catalog):
  // the seeded "indicative" fallback only shows when the API fails.
  await page.goto('/pricing');
  await expect(page.locator('#plans li').first()).toBeVisible();
  await expect(page.getByTestId('plans-indicative')).toHaveCount(0);
  await expect(page.locator('#per-case table')).toBeVisible();
  await page.goto('/');
  await page.screenshot({
    path: path.join(SCREENS, 'customer-landing.png'),
    fullPage: true,
    caret: 'initial',
  });
  await page.getByRole('contentinfo').getByRole('link', { name: 'Delete account' }).click();
  await expect(page).toHaveURL(/\/delete-account$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Delete your DentaCarve account',
  );
  await expect(page.getByRole('heading', { name: 'What we keep, and why' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sign in to delete your account' })).toBeVisible();
  await page.screenshot({
    path: path.join(SCREENS, 'customer-delete-account.png'),
    fullPage: true,
    caret: 'initial',
  });
  for (const [url, name] of [
    ['/privacy', 'customer-privacy'],
    ['/terms', 'customer-terms'],
  ] as const) {
    await page.goto(url);
    await expect(page.getByText('DRAFT', { exact: false }).first()).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENS, `${name}.png`),
      fullPage: true,
      caret: 'initial',
    });
  }
  expect(errors).toEqual([]);
});

test('phone login sends the E.164 number with the picked country (SMS intercepted)', async ({
  page,
}) => {
  // MSG91 may be configured locally: never let the smoke run text a real phone.
  let sent: Record<string, unknown> | null = null;
  await page.route('**/api/auth/otp/send', async (route) => {
    sent = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      json: {
        challengeId: 'smoke',
        channel: 'SMS',
        destination: '+91•••••43210',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        resendAfterSeconds: 30,
      },
    });
  });
  await page.goto('/login');
  await expect(page.getByLabel('Country code')).toHaveValue('IN');
  await page.getByLabel('Mobile number').fill('98765 43210');
  await page.screenshot({
    path: path.join(SCREENS, 'login.png'),
    fullPage: true,
    caret: 'initial',
  });
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByRole('heading', { name: 'Enter the code' })).toBeVisible();
  expect(sent).toMatchObject({
    identifier: '+919876543210',
    type: 'PHONE',
    countryCode: 'IN',
    purpose: 'LOGIN',
  });
});

// One sign-in for all customer flows: the OTP send limit (5 per 15 min) would trip on a login per test.
test.describe.serial('customer portal (dr.demo)', () => {
  let page: Page;
  let ctx: BrowserContext;
  const handlers: string[][] = [];
  /** Fresh error list per test on the shared page. */
  function watchOnce(p: Page) {
    const errors: string[] = [];
    handlers.push(errors);
    p.removeAllListeners('console');
    p.removeAllListeners('pageerror');
    p.on('console', (m) => {
      if (m.type() === 'error' && !IGNORED.some((r) => r.test(m.text()))) errors.push(m.text());
    });
    p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    return errors;
  }

  test.beforeAll(async ({ browser }, info) => {
    ctx = await browser.newContext({
      baseURL: info.project.use.baseURL,
      viewport: info.project.use.viewport ?? undefined,
      colorScheme: 'light',
    });
    page = await ctx.newPage();
    await login(page, 'dr.demo@dentacarve.local');
    // Terms / privacy gate (GET /v1/me/consents → needsAcceptance): accept once if shown.
    await page.goto('/app');
    await page.waitForLoadState('networkidle').catch(() => undefined);
    const accept = page.getByTestId('accept-terms');
    if (await accept.isVisible().catch(() => false)) {
      await page.screenshot({
        path: path.join(SCREENS, 'customer-consent-gate.png'),
        caret: 'initial',
      });
      await page.getByRole('checkbox', { name: /I accept the/ }).check();
      await accept.click();
      await expect(accept).toBeHidden();
    }
  });
  test.afterAll(async () => {
    await ctx?.close();
  });

  test('dentist signs in and walks every customer page', async () => {
    const errors = watchOnce(page);
    await expect(page).toHaveURL(/\/app/);
    for (const [url, name] of CUSTOMER_PAGES) await visit(page, url, name, errors);
    // Case detail + review for a real case when there is one.
    await page.goto('/app/cases?filter=all');
    const first = page.locator('tbody tr a').first();
    if (await first.count()) {
      await first.click();
      await expect(page.locator('main h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle').catch(() => undefined);
      await page.screenshot({
        path: path.join(SCREENS, 'customer-case-detail.png'),
        fullPage: true,
        caret: 'initial',
      });
    }
    expect(errors).toEqual([]);
  });

  test('dentist places a crown order with real STL uploads', async () => {
    const errors = watchOnce(page);
    await page.goto('/app/new');
    // Step 1: upload first — the draft is created with the first file.
    await expect(page.getByTestId('file-scan')).toBeAttached({ timeout: 30_000 });
    await page
      .getByTestId('file-scan')
      .setInputFiles([
        path.join(FIXTURES, 'sample-prep-scan.stl'),
        path.join(FIXTURES, 'sample-opposing-scan.stl'),
        path.join(FIXTURES, 'sample-bite-scan.stl'),
      ]);
    await page.getByLabel('Comment for the designer (optional)').fill('Smoke test order');
    await expect(page.getByTestId('wizard-next')).toBeEnabled({ timeout: 60_000 });
    await page.screenshot({
      path: path.join(SCREENS, 'customer-new-order-files.png'),
      fullPage: true,
      caret: 'initial',
    });
    await page.getByTestId('wizard-next').click(); // → details (one page)
    await page.getByTestId('type-CROWN').click();
    await page.getByRole('button', { name: 'Tooth 16' }).click();
    // Required Rx fields: pick the first real option of each required select.
    for (const label of ['Material', 'Manufacturing method']) {
      await page.getByLabel(label).selectOption({ index: 1 });
    }
    await expect(page.getByTestId('tier-STANDARD')).toBeVisible();
    await page.getByTestId('tier-STANDARD').click();
    await page.screenshot({
      path: path.join(SCREENS, 'customer-new-order-rx.png'),
      fullPage: true,
      caret: 'initial',
    });
    await page.getByTestId('wizard-next').click(); // → review
    await expect(page.getByTestId('wizard-next')).toHaveText(/Submit/);
    await expect(page.getByTestId('wizard-next')).toBeEnabled();
    await page.screenshot({
      path: path.join(SCREENS, 'customer-new-order-review.png'),
      fullPage: true,
      caret: 'initial',
    });
    await page.getByTestId('wizard-next').click();
    await expect(page.getByRole('heading', { name: /is in|cases are in/ })).toBeVisible({
      timeout: 30_000,
    });
    await page.screenshot({
      path: path.join(SCREENS, 'customer-order-sent.png'),
      fullPage: true,
      caret: 'initial',
    });
    expect(errors).toEqual([]);
  });

  test('dentist reviews and approves a preview-ready case (credits or test payment)', async () => {
    const errors = watchOnce(page);
    await firstCaseLink(page, 'review');
    const row = page.locator('tbody tr', { hasText: 'Preview ready' }).locator('a').first();
    test.skip(
      !(await row.count()),
      'No preview-ready case left — demo seed only creates DEMO-PREVIEW-READY once',
    );
    await row.click();
    await page.getByRole('link', { name: 'View design' }).click();
    await expect(page.getByTestId('approve')).toBeVisible();
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.waitForTimeout(1200);
    await page.screenshot({
      path: path.join(SCREENS, 'customer-case-review.png'),
      fullPage: true,
      caret: 'initial',
    });
    await page.getByTestId('approve').click();
    await expect(page).toHaveURL(/\/pay$/);
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.screenshot({
      path: path.join(SCREENS, 'customer-pay.png'),
      fullPage: true,
      caret: 'initial',
    });
    const pay = page.getByTestId('pay');
    if (await pay.isVisible().catch(() => false)) {
      // Pay-per-case org: Card / UPI runs on the TEST provider locally.
      await pay.click();
      await expect(page.getByTestId('payment-title')).toHaveText(/Payment received/, {
        timeout: 30_000,
      });
      await expect(page.getByRole('link', { name: 'Download files' })).toBeVisible({
        timeout: 30_000,
      });
      await page.screenshot({
        path: path.join(SCREENS, 'customer-payment-status.png'),
        fullPage: true,
        caret: 'initial',
      });
    } else {
      await expect(
        page.getByRole('heading', { name: 'Covered by your plan credits' }),
      ).toBeVisible();
    }
    // Released files on the case.
    await page.goto(page.url().replace(/\/pay$/, ''));
    await expect(page.getByRole('heading', { name: 'Final files' })).toBeVisible({
      timeout: 30_000,
    });
    await page.screenshot({
      path: path.join(SCREENS, 'customer-final-files.png'),
      fullPage: true,
      caret: 'initial',
    });
    expect(errors).toEqual([]);
  });

  test('bank transfer: UTR flow, or the verifying state of a submitted transfer', async () => {
    const errors = watchOnce(page);
    await firstCaseLink(page, 'all');
    const awaiting = page
      .locator('tbody tr', { hasText: /Awaiting payment/i })
      .locator('a')
      .first();
    if (await awaiting.count()) {
      await awaiting.click();
      await page.getByRole('link', { name: /^Pay / }).first().click();
      await page.getByTestId('method-bank').click();
      await page.getByTestId('pay').click();
      await expect(page.getByTestId('bank-reference')).toBeVisible({ timeout: 30_000 });
      await page.screenshot({
        path: path.join(SCREENS, 'customer-bank-transfer.png'),
        fullPage: true,
        caret: 'initial',
      });
      await page.getByTestId('utr').fill(`4${Date.now().toString().slice(-11)}`);
      await page.getByTestId('submit-utr').click();
      await expect(page.getByTestId('payment-title')).toHaveText(/Verifying your transfer/, {
        timeout: 30_000,
      });
    } else {
      const verifying = page
        .locator('tbody tr', { hasText: /Verifying|Payment verification/i })
        .locator('a')
        .first();
      test.skip(!(await verifying.count()), 'No case awaiting or verifying payment');
      await verifying.click();
      await page.getByRole('link', { name: 'View payment status' }).click();
      await expect(page.getByTestId('payment-title')).toHaveText(/Verifying your transfer/, {
        timeout: 30_000,
      });
    }
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.screenshot({
      path: path.join(SCREENS, 'customer-payment-verifying.png'),
      fullPage: true,
      caret: 'initial',
    });
    expect(errors).toEqual([]);
  });
});

// Pay-per-case clinic (seeded, no plan / credits): approve → card/UPI (Test provider), and bank transfer.
// Run `pnpm --filter @dd/api db:seed:demo-reset` first so PAYGO-PREVIEW-READY / -AWAITING-PAYMENT-BANK exist.
test.describe.serial('pay-per-case clinic (dr.paygo)', () => {
  let page: Page;
  let ctx: BrowserContext;

  test.beforeAll(async ({ browser }, info) => {
    ctx = await browser.newContext({
      baseURL: info.project.use.baseURL,
      viewport: info.project.use.viewport ?? undefined,
      colorScheme: 'light',
    });
    page = await ctx.newPage();
    await login(page, 'dr.paygo@dentacarve.local');
    await page.goto('/app');
    await page.waitForLoadState('networkidle').catch(() => undefined);
    const accept = page.getByTestId('accept-terms');
    if (await accept.isVisible().catch(() => false)) {
      await page.getByRole('checkbox', { name: /I accept the/ }).check();
      await accept.click();
      await expect(accept).toBeHidden();
    }
  });
  test.afterAll(async () => {
    await ctx?.close();
  });

  test('approve and pay a preview-ready case by card / UPI', async () => {
    const errors = watch(page);
    await firstCaseLink(page, 'review');
    const row = page.locator('tbody tr', { hasText: 'Preview ready' }).locator('a').first();
    expect(await row.count(), 'run the demo reset: no preview-ready PAYGO case').toBeGreaterThan(0);
    await row.click();
    await page.getByRole('link', { name: 'View design' }).click();
    await expect(page.getByTestId('approve')).toBeVisible();
    await page.getByTestId('approve').click();
    await expect(page).toHaveURL(/\/pay$/);
    await page.waitForLoadState('networkidle').catch(() => undefined);
    // No credits: the online (card / UPI) method is offered and runs on the Test provider locally.
    await expect(page.getByTestId('method-online')).toBeVisible();
    await page.getByTestId('method-online').click();
    await page.screenshot({
      path: path.join(SCREENS, 'customer-pay-card-upi.png'),
      fullPage: true,
      caret: 'initial',
    });
    await page.getByTestId('pay').click();
    await expect(page.getByTestId('payment-title')).toHaveText(/Payment received/, {
      timeout: 30_000,
    });
    await expect(page.getByRole('link', { name: 'Download files' })).toBeVisible({
      timeout: 30_000,
    });
    await page.screenshot({
      path: path.join(SCREENS, 'customer-payment-status.png'),
      fullPage: true,
      caret: 'initial',
    });
    expect(errors).toEqual([]);
  });

  test('pay an awaiting-payment case by bank transfer (UTR)', async () => {
    const errors = watch(page);
    await firstCaseLink(page, 'review');
    const row = page
      .locator('tbody tr', { hasText: /Awaiting payment/i })
      .locator('a')
      .first();
    expect(await row.count(), 'run the demo reset: no awaiting-payment PAYGO case').toBeGreaterThan(
      0,
    );
    await row.click();
    await page.getByRole('link', { name: /^Pay / }).first().click();
    await page.getByTestId('method-bank').click();
    await page.getByTestId('pay').click();
    await expect(page.getByTestId('bank-reference')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('utr').fill(`4${Date.now().toString().slice(-11)}`);
    await page.getByTestId('submit-utr').click();
    await expect(page.getByTestId('payment-title')).toHaveText(/Verifying your transfer/, {
      timeout: 30_000,
    });
    expect(errors).toEqual([]);
  });
});

test('new clinic signs up: onboarding records consent and lands in the portal', async ({
  page,
}) => {
  const errors = watch(page);
  // Fresh local account each run (dev OTP channel; nothing is sent).
  await login(page, `smoke+${Date.now()}@dentacarve.local`);
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel('Your name').fill('Dr. Smoke Test');
  await page.getByLabel('Clinic name').fill('Smoke Test Dental');
  await page.screenshot({
    path: path.join(SCREENS, 'customer-onboarding.png'),
    fullPage: true,
    caret: 'initial',
  });
  await page.getByTestId('ob-accept').check();
  await page.getByRole('button', { name: 'Start ordering' }).click();
  await expect(page).toHaveURL(/\/app$/, { timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => undefined);
  // Consent was recorded at sign-up, so the portal's terms gate stays closed.
  await expect(page.getByTestId('accept-terms')).toHaveCount(0);
  await expect(page.locator('main h1').first()).toContainText('Dr. Smoke');
  expect(errors).toEqual([]);
});
