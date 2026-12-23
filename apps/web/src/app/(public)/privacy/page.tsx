import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '@/components/landing/legal-page';
import { getI18n } from '@/lib/i18n/server';
import { localizedMetadata } from '@/lib/seo/localized';
import { SITE } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('privacy');
}

export default async function PrivacyPage() {
  const { m } = await getI18n();
  return (
    <LegalPage title={m.site.legal.privacyTitle} path="/privacy" updated="2026-12-12" englishBody>
      <p>
        [DRAFT] This page will explain what {SITE.name} collects, why, and how long it keeps it.
        Final text to be supplied by counsel before launch.
      </p>
      <h2>What we collect</h2>
      <p>
        [DRAFT] Account details (name, phone, email), practice details, scans and prescriptions you
        upload, payment records and usage logs.
      </p>
      <h2>Patient data</h2>
      <p>
        [DRAFT] We ask you not to upload patient names. File names are de-identified on upload. You
        remain the controller of patient data; {SITE.name} processes it on your instructions.
      </p>
      <h2>Your rights</h2>
      <p>
        [DRAFT] You can export or delete your account from Account → Delete my account, or without
        opening the app on our <Link href="/delete-account">account deletion page</Link>. Records we
        must keep by law are anonymised.
      </p>
      <h2>Contact</h2>
      <p>[DRAFT] Contact details to be added.</p>
    </LegalPage>
  );
}
