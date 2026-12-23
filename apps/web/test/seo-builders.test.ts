import { describe, expect, it } from 'vitest';
import { GUIDES } from '@/content/guides';
import { SERVICES } from '@/content/services';
import {
  aggregateOffers,
  articleJsonLd,
  breadcrumbJsonLd,
  decimalPrice,
  faqJsonLd,
  howToJsonLd,
  organizationJsonLd,
  serializeJsonLd,
  serviceJsonLd,
  websiteJsonLd,
} from '@/lib/seo/jsonld';
import { PUBLIC_PAGES } from '@/lib/seo/pages';
import { isPrivatePath } from '@/lib/seo/public-paths';
import {
  buildRobots,
  DISALLOWED_PATHS,
  deploymentIsIndexable,
  isDisallowed,
} from '@/lib/seo/robots';
import { buildSitemap } from '@/lib/seo/sitemap';
import { SITE } from '@/lib/site';

const sitemap = buildSitemap({
  pages: PUBLIC_PAGES,
  services: SERVICES,
  guides: GUIDES,
  servicesUpdated: '2026-12-13',
});

describe('sitemap', () => {
  it('lists every public page, service and guide once, on the canonical origin', () => {
    const urls = sitemap.map((e) => e.url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toHaveLength(PUBLIC_PAGES.length + SERVICES.length + GUIDES.length);
    for (const u of urls) expect(u.startsWith(SITE.url)).toBe(true);
    expect(urls).toContain(`${SITE.url}/guides/${GUIDES[0]!.slug}`);
    expect(urls).toContain(`${SITE.url}/services/${SERVICES[0]!.slug}`);
  });

  it('uses each guide’s updated date as lastModified', () => {
    for (const g of GUIDES) {
      const e = sitemap.find((x) => x.url.endsWith(`/guides/${g.slug}`));
      expect((e!.lastModified as Date).toISOString().slice(0, 10)).toBe(g.updated);
    }
  });

  it('never lists a path robots.txt blocks', () => {
    for (const e of sitemap) {
      const path = new URL(e.url).pathname;
      expect(isDisallowed(path), path).toBe(false);
    }
  });
});

describe('robots', () => {
  it('disallows the signed-in, auth and API areas and points at the sitemap', () => {
    const r = buildRobots('https://x.example', { indexable: true });
    const rule = Array.isArray(r.rules) ? r.rules[0]! : r.rules;
    expect(rule.disallow).toEqual([...DISALLOWED_PATHS]);
    expect(r.sitemap).toBe('https://x.example/sitemap.xml');
    for (const p of ['/app', '/app/new', '/designer', '/admin/users', '/api/bff/x', '/login'])
      expect(isDisallowed(p), p).toBe(true);
  });

  it('does not block public files that share a prefix with app areas', () => {
    for (const p of ['/apple-icon', '/', '/pricing', '/services/crown-and-bridge-design'])
      expect(isDisallowed(p), p).toBe(false);
  });

  it('blocks everything on non-production deployments', () => {
    expect(buildRobots('https://x.example', { indexable: false }).rules).toEqual([
      { userAgent: '*', disallow: '/' },
    ]);
    expect(deploymentIsIndexable({ VERCEL_ENV: 'preview' })).toBe(false);
    expect(deploymentIsIndexable({ VERCEL_ENV: 'production' })).toBe(true);
    expect(deploymentIsIndexable({ NEXT_PUBLIC_SITE_NOINDEX: 'true' })).toBe(false);
  });
});

describe('page proxy areas', () => {
  it('only treats the signed-in areas as private, per path segment', () => {
    for (const p of ['/app', '/app/cases/1', '/designer', '/admin', '/onboarding', '/portal'])
      expect(isPrivatePath(p), p).toBe(true);
    for (const p of ['/', '/apple-icon', '/applications', '/pricing', '/guides/x', '/sitemap.xml'])
      expect(isPrivatePath(p), p).toBe(false);
    for (const page of PUBLIC_PAGES) expect(isPrivatePath(page.path)).toBe(false);
  });
});

describe('JSON-LD', () => {
  it('Organization and WebSite use SITE and share @id references, no ratings', () => {
    const org = organizationJsonLd();
    const site = websiteJsonLd();
    expect(org).toMatchObject({ '@type': 'Organization', name: SITE.name, url: SITE.url });
    expect(org.sameAs).toEqual(SITE.social.map((s) => s.url));
    expect(site).toMatchObject({ '@type': 'WebSite', publisher: { '@id': org['@id'] } });
    const all = JSON.stringify([org, site]);
    expect(all).not.toMatch(/aggregateRating|review|award/i);
  });

  it('BreadcrumbList has 1-based positions and absolute URLs', () => {
    const b = breadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Services', path: '/services' },
    ]) as { itemListElement: { position: number; item: string }[] };
    expect(b.itemListElement.map((i) => i.position)).toEqual([1, 2]);
    expect(b.itemListElement[1]!.item).toBe(`${SITE.url}/services`);
    expect(b.itemListElement[0]!.item).toBe(SITE.url);
  });

  it('FAQPage maps questions and answers, and is null when empty', () => {
    expect(faqJsonLd([])).toBeNull();
    const f = faqJsonLd([{ q: 'Q?', a: 'A.' }]) as { mainEntity: unknown[] };
    expect(f.mainEntity[0]).toEqual({
      '@type': 'Question',
      name: 'Q?',
      acceptedAnswer: { '@type': 'Answer', text: 'A.' },
    });
  });

  it('decimalPrice uses the currency exponent', () => {
    expect(decimalPrice(94000, 'INR')).toBe('940.00');
    expect(decimalPrice(1100, 'USD')).toBe('11.00');
    expect(decimalPrice(1500, 'JPY')).toBe('1500');
  });

  it('Service offers come only from live prices, one AggregateOffer per currency', () => {
    const s = SERVICES[0]!;
    expect(serviceJsonLd(s, [])).not.toHaveProperty('offers');
    const withPrices = serviceJsonLd(s, [
      { currency: 'INR', totalMinor: 94000 },
      { currency: 'INR', totalMinor: 187000 },
      { currency: 'USD', totalMinor: 1100 },
      { currency: 'USD', totalMinor: 0 },
    ]);
    expect(withPrices.offers).toEqual([
      expect.objectContaining({
        '@type': 'AggregateOffer',
        priceCurrency: 'INR',
        lowPrice: '940.00',
        highPrice: '1870.00',
        offerCount: 2,
      }),
      expect.objectContaining({ priceCurrency: 'USD', lowPrice: '11.00', offerCount: 1 }),
    ]);
    expect(withPrices).toMatchObject({ '@type': 'Service', url: `${SITE.url}/services/${s.slug}` });
    expect(aggregateOffers([], '/pricing')).toEqual([]);
  });

  it('Article carries headline, dates, author and publisher', () => {
    const g = GUIDES[0]!;
    const a = articleJsonLd(g);
    expect(a).toMatchObject({
      '@type': 'Article',
      headline: g.title,
      datePublished: g.published,
      dateModified: g.updated,
      mainEntityOfPage: `${SITE.url}/guides/${g.slug}`,
    });
    expect((a.headline as string).length).toBeLessThanOrEqual(110);
  });

  it('HowTo has ordered steps with name and text', () => {
    const h = howToJsonLd('n', 'd', [
      { id: 'a', name: 'A', text: 'do a' },
      { id: 'b', name: 'B', text: 'do b' },
    ]) as { step: { position: number; url: string; text: string }[] };
    expect(h.step.map((s) => s.position)).toEqual([1, 2]);
    expect(h.step[1]!.url).toBe(`${SITE.url}/how-it-works#b`);
  });

  it('serialises safely inside a script tag', () => {
    const out = serializeJsonLd({ a: '</script><script>alert(1)</script>', b: 'x y' });
    expect(out).not.toContain('</script>');
    expect(out).not.toContain(' ');
    expect(JSON.parse(out)).toEqual({ a: '</script><script>alert(1)</script>', b: 'x y' });
  });
});
