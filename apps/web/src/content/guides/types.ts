/**
 * Typed guide content (no MDX dependency). Text fields accept inline links in
 * the form [label](/path) and **bold**; nothing else is parsed.
 */
export type GuideBlock =
  | { type: 'p'; text: string }
  | { type: 'h2'; text: string; id: string }
  | { type: 'h3'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'note'; text: string }
  | { type: 'table'; caption: string; head: string[]; rows: string[][] };

export interface Guide {
  slug: string;
  title: string;
  /** Meta description, 120–160 characters. */
  description: string;
  /** One-paragraph summary shown under the H1 and on cards. */
  summary: string;
  /** ISO dates (YYYY-MM-DD). `updated` feeds the sitemap lastModified and Article dateModified. */
  published: string;
  updated: string;
  /** Approximate reading time in minutes. */
  minutes: number;
  /** Service slugs to cross-link. */
  services: string[];
  keywords: { primary: string; secondary: string[] };
  body: GuideBlock[];
}
