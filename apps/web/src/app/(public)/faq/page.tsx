import type { Metadata } from 'next';
import Link from 'next/link';
import { CtaBand } from '@/components/marketing/cta-band';
import { FaqList } from '@/components/marketing/faq-list';
import { JsonLd } from '@/components/marketing/json-ld';
import { PageHero } from '@/components/marketing/page-hero';
import { Rich } from '@/components/marketing/rich-template';
import { faqGroupsFor } from '@/content/faq';
import { getI18n } from '@/lib/i18n/server';
import { faqJsonLd } from '@/lib/seo/jsonld';
import { localizedMetadata } from '@/lib/seo/localized';
import { PAGES } from '@/lib/seo/pages';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('faq');
}

export default async function FaqPage() {
  const { m } = await getI18n();
  const t = m.site.faqPage;
  const groups = faqGroupsFor(m.marketing);
  return (
    <>
      <JsonLd data={faqJsonLd(groups.flatMap((g) => g.items))} />
      <PageHero
        trail={[{ name: m.common.nav.faq, path: PAGES.faq.path }]}
        eyebrow={t.eyebrow}
        title={t.title}
        lead={
          <p>
            <Rich
              text={t.cantFind}
              slots={{
                link: (
                  <Link href="/contact" className="text-teal-700 hover:text-teal-950">
                    {t.contactUs}
                  </Link>
                ),
              }}
            />
          </p>
        }
      />
      <div className="mx-auto flex max-w-3xl flex-col gap-10 px-6 py-12">
        {groups.map((g) => (
          <section key={g.id} id={g.id} aria-labelledby={`${g.id}-title`} className="scroll-mt-6">
            <h2 id={`${g.id}-title`} className="font-heading text-[26px] font-bold text-primary">
              {g.title}
            </h2>
            <div className="mt-4">
              <FaqList items={g.items} source={`faq_${g.id}`} />
            </div>
          </section>
        ))}
      </div>
      <CtaBand placement="faq" />
    </>
  );
}
