/**
 * Help centre content (how-to guide for dentists, designers and admins).
 *
 * One source for three outputs:
 *  - the /help pages on the website (and the printable PDF made from them),
 *  - the step captions and AI voice of the how-to videos (tools/howto),
 *  - the in-app "How to" links.
 *
 * Every language has the same articles with the same ids and step ids; only the
 * text differs. Keep this file free of `@/` imports: tools/howto imports it.
 */
export type HelpLocale = 'en' | 'ar' | 'fr' | 'ru';
export type Audience = 'dentist' | 'designer' | 'admin';
export type Platform = 'app' | 'web';

export interface HelpStep {
  /** Stable id: video scripts hook their actions onto it. */
  id: string;
  /**
   * One short, plain sentence: the numbered step in the guide, the caption on
   * the video and what the voice reads. Aim for under ~110 characters.
   */
  say: string;
  /** Extra explanation shown only in the written guide. */
  more?: string;
}

export interface HelpArticle {
  id: string;
  audience: Audience;
  /** Where this is done. A workflow that differs per platform gets one article each. */
  platform: Platform;
  /** Section id inside the audience (see HelpSection). */
  section: string;
  title: string;
  /** One or two sentences: what this is for. Also read at the start of the video. */
  summary: string;
  /** What you need before you start. */
  needs?: string[];
  steps: HelpStep[];
  /** Good to know: rules, limits, common mistakes. */
  tips?: string[];
  /** Set when a how-to video exists for this article. */
  video?: boolean;
}

export interface HelpSection {
  id: string;
  audience: Audience;
  title: string;
  /** Order on the page. */
  order: number;
}

export interface HelpBundle {
  locale: HelpLocale;
  sections: HelpSection[];
  articles: HelpArticle[];
  /** Fixed words used around the articles (page chrome, video intro/outro). */
  ui: HelpUi;
}

export interface HelpUi {
  centreTitle: string;
  centreLead: string;
  audience: Record<Audience, { title: string; lead: string }>;
  platform: Record<Platform, string>;
  needs: string;
  steps: string;
  tips: string;
  watch: string;
  printable: string;
  /** Video intro line before the title, e.g. "DentaCarve how-to". */
  videoKicker: string;
  /** Spoken and shown at the end of every video. */
  videoOutro: string;
  /** "Step {{n}} of {{total}}" */
  stepOf: string;
}
