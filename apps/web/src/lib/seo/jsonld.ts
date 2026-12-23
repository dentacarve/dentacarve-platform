/**
 * schema.org JSON-LD builders (pure, unit-tested). Rules:
 * - brand, URLs and contacts come from SITE, never literals;
 * - no ratings, reviews, awards or certifications (we have none to show);
 * - offers only from live API prices; omitted when prices are unavailable.
 * the earlier app reuse: components/app-structured-data.tsx (one script per entity, no
 * aggregateRating), extended with escaping and shared @id references.
 */
import type { Guide } from '@/content/guides';
import type { ServiceContent } from '@/content/services';
import { absoluteUrl, SITE } from '../site';

type Json = Record<string, unknown>;

export const ORG_ID = () => `${SITE.url}/#organization`;
export const WEBSITE_ID = () => `${SITE.url}/#website`;

export function organizationJsonLd(): Json {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': ORG_ID(),
    name: SITE.name,
    url: SITE.url,
    logo: absoluteUrl('/logo.png'),
    email: SITE.supportEmail,
    sameAs: SITE.social.map((s) => s.url),
    description: `${SITE.category} for dental labs and clinics. We deliver design files, not physical restorations.`,
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: SITE.supportEmail,
        availableLanguage: ['en'],
      },
    ],
  };
}

export function websiteJsonLd(): Json {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': WEBSITE_ID(),
    url: SITE.url,
    name: SITE.name,
    inLanguage: 'en',
    publisher: { '@id': ORG_ID() },
  };
}

export interface Crumb {
  name: string;
  path: string;
}

export function breadcrumbJsonLd(crumbs: Crumb[]): Json {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: absoluteUrl(c.path),
    })),
  };
}

export function faqJsonLd(items: { q: string; a: string }[]): Json | null {
  if (!items.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}

/** One live list price, in minor units of `currency`. */
export interface LivePrice {
  currency: string;
  totalMinor: number;
}

/** Minor units → schema.org decimal string ("940.00"), using the currency's own exponent. */
export function decimalPrice(minor: number, currency: string): string {
  const digits =
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  return (minor / 10 ** digits).toFixed(digits);
}

/** AggregateOffer per currency (low/high across tiers and case types); empty when no prices. */
export function aggregateOffers(prices: LivePrice[], url: string): Json[] {
  const byCurrency = new Map<string, number[]>();
  for (const p of prices) {
    if (!Number.isInteger(p.totalMinor) || p.totalMinor <= 0) continue;
    byCurrency.set(p.currency, [...(byCurrency.get(p.currency) ?? []), p.totalMinor]);
  }
  return [...byCurrency.entries()].map(([currency, list]) => ({
    '@type': 'AggregateOffer',
    priceCurrency: currency,
    lowPrice: decimalPrice(Math.min(...list), currency),
    highPrice: decimalPrice(Math.max(...list), currency),
    offerCount: list.length,
    url: absoluteUrl(url),
  }));
}

export function serviceJsonLd(service: ServiceContent, prices: LivePrice[]): Json {
  const url = absoluteUrl(`/services/${service.slug}`);
  const offers = aggregateOffers(prices, '/pricing');
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    '@id': `${url}#service`,
    name: service.name,
    serviceType: service.serviceType,
    description: service.description,
    url,
    provider: { '@id': ORG_ID() },
    areaServed: [{ '@type': 'Country', name: 'India' }, 'Worldwide'],
    audience: { '@type': 'Audience', audienceType: 'Dental clinics and dental laboratories' },
    ...(offers.length ? { offers: offers.length === 1 ? offers[0] : offers } : {}),
  };
}

export function articleJsonLd(guide: Guide): Json {
  const url = absoluteUrl(`/guides/${guide.slug}`);
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    '@id': `${url}#article`,
    headline: guide.title.slice(0, 110),
    description: guide.description,
    datePublished: guide.published,
    dateModified: guide.updated,
    inLanguage: 'en',
    mainEntityOfPage: url,
    url,
    // The per-guide OG image URL carries a build hash, so JSON-LD uses the stable site image.
    image: absoluteUrl('/opengraph-image'),
    author: { '@type': 'Organization', name: SITE.name, url: SITE.url },
    publisher: { '@id': ORG_ID() },
  };
}

export interface HowToStepInput {
  id: string;
  name: string;
  text: string;
}

export function howToJsonLd(name: string, description: string, steps: HowToStepInput[]): Json {
  const url = absoluteUrl('/how-it-works');
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name,
    description,
    step: steps.map((s, i) => ({
      '@type': 'HowToStep',
      position: i + 1,
      name: s.name,
      text: s.text,
      url: `${url}#${s.id}`,
    })),
  };
}

/**
 * Serialise for a <script type="application/ld+json"> body. Escapes `<`, `>`
 * and `&` so content can never close the script tag, plus U+2028/9.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
