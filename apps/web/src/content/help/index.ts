/**
 * Help centre content: one bundle per language. A language whose guide files
 * are not written yet falls back to English (`translated: false`), so every
 * page still works while translations are in progress.
 *
 * Also the source of the how-to videos (tools/howto) and the printable PDFs.
 */
import * as arAdmin from './ar/admin';
import * as arDentist from './ar/dentist';
import * as arDesigner from './ar/designer';
import { ui as arUi } from './ar/ui';
import * as frAdmin from './fr/admin';
import * as frDentist from './fr/dentist';
import * as frDesigner from './fr/designer';
import { ui as frUi } from './fr/ui';
import * as ruAdmin from './ru/admin';
import * as ruDentist from './ru/dentist';
import * as ruDesigner from './ru/designer';
import { ui as ruUi } from './ru/ui';
import * as enAdmin from './en/admin';
import * as enDentist from './en/dentist';
import * as enDesigner from './en/designer';
import { ui as enUi } from './en/ui';
import type { Audience, HelpArticle, HelpLocale, HelpSection, HelpUi } from './types';

export type { Audience, HelpArticle, HelpLocale, HelpSection, HelpUi } from './types';

export const AUDIENCES: Audience[] = ['dentist', 'designer', 'admin'];

interface Part {
  sections: HelpSection[];
  articles: HelpArticle[];
}
interface Source {
  ui: HelpUi;
  parts: Partial<Record<Audience, Part>>;
}

const SOURCES: Record<HelpLocale, Source | null> = {
  en: { ui: enUi, parts: { dentist: enDentist, designer: enDesigner, admin: enAdmin } },
  ar: { ui: arUi, parts: { dentist: arDentist, designer: arDesigner, admin: arAdmin } },
  fr: { ui: frUi, parts: { dentist: frDentist, designer: frDesigner, admin: frAdmin } },
  ru: { ui: ruUi, parts: { dentist: ruDentist, designer: ruDesigner, admin: ruAdmin } },
};

export interface HelpView {
  locale: HelpLocale;
  ui: HelpUi;
  sections: HelpSection[];
  articles: HelpArticle[];
  /** Audiences whose guide is shown in English because it isn't translated yet. */
  english: Set<Audience>;
}

const cache = new Map<HelpLocale, HelpView>();

export function helpFor(locale: HelpLocale): HelpView {
  const hit = cache.get(locale);
  if (hit) return hit;
  const en = SOURCES.en!;
  const src = SOURCES[locale];
  const english = new Set<Audience>();
  const sections: HelpSection[] = [];
  const articles: HelpArticle[] = [];
  for (const a of AUDIENCES) {
    const part = src?.parts[a];
    const use = part ?? en.parts[a]!;
    if (!part && locale !== 'en') english.add(a);
    sections.push(...use.sections);
    articles.push(...use.articles);
  }
  const view: HelpView = { locale, ui: src?.ui ?? en.ui, sections, articles, english };
  cache.set(locale, view);
  return view;
}

export const sectionsOf = (v: HelpView, a: Audience) =>
  v.sections.filter((s) => s.audience === a).sort((x, y) => x.order - y.order);

export const articlesIn = (v: HelpView, a: Audience, section: string) =>
  v.articles.filter((x) => x.audience === a && x.section === section);

export const articleById = (v: HelpView, id: string) => v.articles.find((x) => x.id === id);

export const isAudience = (s: string): s is Audience => (AUDIENCES as string[]).includes(s);

/** Every article id (English is the master list). */
export const ALL_ARTICLE_IDS = helpFor('en').articles.map((a) => ({
  audience: a.audience,
  id: a.id,
}));
