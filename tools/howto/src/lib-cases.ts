/** Case helpers for the admin videos (shared by several flows). */
import { api, HOWTO_CLINIC, settle } from './lib-admin';
import { sleep } from './media';
import type { WebCtx } from './web/driver';

/** On /admin/cases: search for a reference and click its Open link. */
export async function openFromList(c: WebCtx, reference: string, typeIt = true, id?: string): Promise<void> {
  const search = c.page.getByRole('textbox', { name: 'Search' });
  if (typeIt) await c.type(search, reference);
  else await search.fill(reference);
  await sleep(500);
  const row = c.page.getByRole('row').filter({ hasText: reference });
  const found = await row.first().waitFor({ timeout: id ? 6_000 : 20_000 }).then(() => true, () => false);
  if (!found && id) {
    // App bug: the admin list only holds designer-queue statuses (no Draft, Intake
    // review, Awaiting payment...). Open such a case by its address instead.
    await sleep(600);
    await c.page.goto(new URL(`/admin/cases/${id}`, c.page.url()).toString());
    await settle(c);
    return;
  }
  if (!found) throw new Error(`Case ${reference} is not in the admin list`);
  await c.click(row.first().getByRole('link', { name: 'Open' }));
  await c.page.waitForURL(/\/admin\/cases\/[^/]+$/, { timeout: 30_000 });
  await settle(c);
}

/**
 * Paying dentist for payment demos: the throwaway clinic has no plan or credits,
 * so approved cases really wait for payment (the seeded demo clinics have credits).
 */
export const PAYGO_DENTIST = HOWTO_CLINIC.email;

/** Start (and optionally submit) a bank transfer on an AWAITING_PAYMENT demo case, as the demo dentist. */
export async function bankTransfer(caseId: string, utr?: string): Promise<{ paymentId: string }> {
  const p = await api<{ id: string }>('POST', '/payments', {
    email: PAYGO_DENTIST,
    idem: true,
    body: { caseIds: [caseId], provider: 'BANK_TRANSFER' },
  });
  if (utr) await api('POST', `/payments/${p.id}/bank-transfer`, { email: PAYGO_DENTIST, body: { reference: utr } });
  return { paymentId: p.id };
}
