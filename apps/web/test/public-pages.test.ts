import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import identity from '../../mobile/app.identity.json';
import { GUIDES } from '@/content/guides';
import { SERVICES } from '@/content/services';
import { buildMetadata, fullTitle, metadataFor } from '@/lib/seo/metadata';
import { PAGES, PUBLIC_PAGES } from '@/lib/seo/pages';
import { SITE } from '@/lib/site';

/** Every indexable public URL with its rendered title, description and canonical path. */
const ALL = [
  ...PUBLIC_PAGES.map((p) => ({ path: p.path, title: fullTitle(p), description: p.description })),
  ...SERVICES.map((s) => ({
    path: `/services/${s.slug}`,
    title: fullTitle({ title: s.title }),
    description: s.description,
  })),
  ...GUIDES.map((g) => ({
    path: `/guides/${g.slug}`,
    title: fullTitle({ title: g.title }),
    description: g.description,
  })),
];

describe('public page metadata', () => {
  it('every public page has a unique title', () => {
    const titles = ALL.map((p) => p.title);
    expect(new Set(titles).size, titles.join('\n')).toBe(titles.length);
  });

  it('every public page has a unique description of a sensible length', () => {
    const d = ALL.map((p) => p.description);
    expect(new Set(d).size).toBe(d.length);
    for (const p of ALL) {
      expect(p.description.length, p.path).toBeGreaterThanOrEqual(70);
      expect(p.description.length, p.path).toBeLessThanOrEqual(170);
    }
  });

  it('every public page has a self canonical, OG/Twitter tags and opts in to indexing', () => {
    const paths = ALL.map((p) => p.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const p of ALL) {
      const m = buildMetadata({ path: p.path, title: p.title, description: p.description });
      expect(m.alternates?.canonical).toBe(p.path);
      expect(m.robots).toEqual({ index: true, follow: true });
      expect(m.openGraph).toMatchObject({ url: p.path, description: p.description });
      expect(m.twitter).toMatchObject({ card: 'summary_large_image' });
    }
    expect(metadataFor('home').title).toEqual({ absolute: PAGES.home.title });
  });

  it('every page file in the (public) group takes its metadata from the registry or content', () => {
    const root = path.resolve(__dirname, '../src/app/(public)');
    const pages: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const full = path.join(dir, f);
        if (statSync(full).isDirectory()) walk(full);
        else if (f === 'page.tsx') pages.push(full);
      }
    };
    walk(root);
    expect(pages.length).toBe(PUBLIC_PAGES.length + 5); // + /services/[slug] + /guides/[slug] + 3 help pages
    for (const file of pages) {
      const src = readFileSync(file, 'utf8');
      expect(/metadataFor\('|generateMetadata/.test(src), file).toBe(true);
    }
  });

  it('does not hard-code the brand or domain in public copy', () => {
    const scan = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const full = path.join(dir, f);
        return statSync(full).isDirectory() ? scan(full) : /\.tsx?$/.test(f) ? [full] : [];
      });
    const files = [
      ...scan(path.resolve(__dirname, '../src/app/(public)')),
      ...scan(path.resolve(__dirname, '../src/components/marketing')),
      // Help guides quote the product's own screens, so they may name it.
      ...scan(path.resolve(__dirname, '../src/content')).filter(
        (f) => !f.includes('/content/help/'),
      ),
      ...scan(path.resolve(__dirname, '../src/lib/seo')),
    ];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      expect(src.includes(identity.displayName), f).toBe(false);
      expect(src.includes(identity.domain), f).toBe(false);
    }
  });

  it('brand config mirrors the app identity file', () => {
    expect(SITE.name).toBe(identity.displayName);
    expect(SITE.url).toBe(`https://${identity.domain}`);
    expect(SITE.supportEmail).toBe(identity.supportEmail);
  });

  it('services map to real catalogue case types', async () => {
    const { CASE_TYPE_SEEDS } = await import('@dd/shared');
    const codes = new Set(CASE_TYPE_SEEDS.map((c) => c.code));
    for (const s of SERVICES) for (const c of s.caseTypeCodes) expect(codes.has(c), c).toBe(true);
    const guideSlugs = new Set(GUIDES.map((g) => g.slug));
    for (const s of SERVICES) for (const g of s.guides) expect(guideSlugs.has(g), g).toBe(true);
  });
});
