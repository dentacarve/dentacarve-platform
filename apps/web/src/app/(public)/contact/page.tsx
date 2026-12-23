import { Mail, ShieldCheck, Send } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CtaLink, START_HREF } from '@/components/marketing/cta';
import { PageHero } from '@/components/marketing/page-hero';
import { Rich } from '@/components/marketing/rich-template';
import { Section } from '@/components/marketing/section';
import { track } from '@/components/marketing/track';
import { getI18n } from '@/lib/i18n/server';
import { localizedMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';
import { SITE } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('contact');
}

export default async function ContactPage() {
  const { m } = await getI18n();
  const t = m.site.contact;
  const card =
    'flex flex-col gap-2 rounded-card-lg border border-border bg-surface-raised p-6 shadow-card-soft';
  return (
    <>
      <PageHero
        trail={[{ name: m.common.nav.contact, path: PAGES.contact.path }]}
        eyebrow={t.eyebrow}
        title={t.title}
        lead={<p>{t.lead}</p>}
      />
      <Section id="ways" title={t.waysTitle}>
        <ul className="grid gap-5 md:grid-cols-3">
          <li className={card}>
            <Mail className="size-6 text-forest-700" aria-hidden />
            <h3 className="font-heading text-h-3 font-semibold">{t.support}</h3>
            <a
              href={`mailto:${SITE.supportEmail}`}
              className="self-start text-body font-semibold"
              dir="ltr"
              {...track('contact_click', { channel: 'email', placement: 'contact_support' })}
            >
              {SITE.supportEmail}
            </a>
            <p className="text-small text-ink-muted">{t.supportBody}</p>
          </li>
          <li className={card}>
            <ShieldCheck className="size-6 text-forest-700" aria-hidden />
            <h3 className="font-heading text-h-3 font-semibold">{t.privacy}</h3>
            <a
              href={`mailto:${SITE.privacyEmail}`}
              className="self-start text-body font-semibold"
              dir="ltr"
              {...track('contact_click', { channel: 'email', placement: 'contact_privacy' })}
            >
              {SITE.privacyEmail}
            </a>
            <p className="text-small text-ink-muted">
              <Rich
                text={t.privacyBody}
                slots={{ link: <Link href="/security-and-privacy">{t.securityLink}</Link> }}
              />
            </p>
          </li>
          <li className={card}>
            <Send className="size-6 text-forest-700 rtl:-scale-x-100" aria-hidden />
            <h3 className="font-heading text-h-3 font-semibold">{t.sendTitle}</h3>
            <p className="text-small text-ink-muted">{t.sendBody}</p>
            <CtaLink href={START_HREF} cta="contact_start" arrow className="mt-auto self-start">
              {m.common.cta.sendCase}
            </CtaLink>
          </li>
        </ul>
      </Section>
    </>
  );
}
