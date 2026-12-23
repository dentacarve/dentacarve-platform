/**
 * Printable guides: saves /help-print/<audience>?lang=<l> as
 * apps/web/public/help/pdf/<l>/dentacarve-<audience>-guide.pdf.
 *
 *   pnpm --filter @dd/howto pdf
 */
import path from 'node:path';
import { chromium } from 'playwright';
import { CONSENT_STORAGE_KEY, makeConsent } from '../../../packages/shared/src/analytics/consent';
import { LOCALES, ROOT, WEB_URL } from './config';
import { ensureDir } from './media';

const OUT = path.join(ROOT, 'apps/web/public/help/pdf');

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  // Privacy choice already made: no cookie banner on the printout.
  await page.addInitScript(
    ([k, v]) => localStorage.setItem(k, v),
    [CONSENT_STORAGE_KEY, JSON.stringify(makeConsent({ analytics: false, marketing: false }))] as const,
  );
  for (const l of LOCALES)
    for (const a of ['dentist', 'designer', 'admin']) {
      await page.goto(`${WEB_URL}/help-print/${a}?lang=${l}`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const file = path.join(OUT, l, `dentacarve-${a}-guide.pdf`);
      ensureDir(path.dirname(file));
      await page.pdf({
        path: file,
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate:
          '<div style="width:100%;font-size:8px;color:#4E6866;text-align:center;font-family:sans-serif">DentaCarve · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
      });
      console.log(`✓ ${path.relative(ROOT, file)}`);
    }
  await browser.close();
}

void main();
