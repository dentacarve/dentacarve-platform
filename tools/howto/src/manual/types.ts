/** Shared shapes for the team manuals (screens, buttons, explanations). */

export type Audience = 'dentist' | 'designer' | 'admin';
export type Platform = 'web' | 'phone';

/** A clickable thing found on a captured screen, numbered on the screenshot. */
export interface Cta {
  n: number;
  /** What the button/link/field says (or its accessible name). */
  label: string;
  kind: 'button' | 'link' | 'field' | 'tab' | 'switch' | 'choice' | 'menu';
  /** Box on the screenshot, in screenshot pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Same control repeated on every row of a list (only the first row is numbered). */
  repeats?: number;
  /** Where a link points (web). */
  href?: string;
}

export interface CapturedScreen {
  /** web-<id> or app-<id>; a long phone screen continues as app-<id>--2, --3… */
  id: string;
  audience: Audience;
  platform: Platform;
  section: string;
  title: string;
  /** Web path or phone deep link the screen was opened at. */
  at: string;
  image: string;
  width: number;
  height: number;
  ctas: Cta[];
}

/** What one button does, in plain words. */
export interface CtaDoc {
  /** One short sentence, everyday words ("Opens the case so you can see its files."). */
  does: string;
  /** Screen id it takes you to (e.g. 'web-cases', 'app-case-preview'), when it opens another screen. */
  to?: string;
}

/** Hand-written, plain-language explanation of one screen. */
export interface ScreenDoc {
  /** One to three sentences: what this screen is for. */
  purpose: string;
  /** How you get here, in words ("Tap a case on the Cases list."). */
  reach?: string;
  /**
   * Explanation per button, keyed by the button's label exactly as captured
   * (screens-*.json). A key ending in * matches any label starting with the rest
   * ("Account menu for*").
   */
  ctas: Record<string, CtaDoc>;
  tips?: string[];
}

export interface ManualContent {
  /** Who the manual is for and what it covers (cover page). */
  intro: string;
  /** Short intro per section name (as used by the captured screens). */
  sections: Record<string, string>;
  /** Buttons that appear on many screens (menu, header, help, language…), same key rules. */
  common: Record<string, CtaDoc>;
  /** Per screen id (the base id: continued phone pages use their first page's entry). */
  screens: Record<string, ScreenDoc>;
}
