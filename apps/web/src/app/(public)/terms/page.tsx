import type { Metadata } from 'next';
import { LegalPage } from '@/components/landing/legal-page';
import { getI18n } from '@/lib/i18n/server';
import { localizedMetadata } from '@/lib/seo/localized';
import { SITE } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('terms');
}

export default async function TermsPage() {
  const { m } = await getI18n();
  return (
    <LegalPage title={m.site.legal.termsTitle} path="/terms" updated="2026-12-12" englishBody>
      <p>
        [DRAFT] These terms will govern use of {SITE.name} by clinics, labs and practitioners. Final
        text to be supplied by counsel before launch.
      </p>
      <h2>The service</h2>
      <p>
        [DRAFT] {SITE.name} designs dental restorations from scans and prescriptions you provide.
        Turnaround promises start once files pass intake checks.
      </p>
      <h2>Clinical responsibility</h2>
      <p>
        [DRAFT] The prescribing clinician is responsible for reviewing and approving every design
        before manufacture.
      </p>
      <h2>Payment</h2>
      <p>
        [DRAFT] Cases are paid after approval, per case or with plan credits. Files are released
        once payment clears.
      </p>
      <h2>Liability</h2>
      <p>[DRAFT] Limitation of liability and governing law to be added.</p>
    </LegalPage>
  );
}
