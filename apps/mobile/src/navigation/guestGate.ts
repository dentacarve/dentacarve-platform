/**
 * Guest mode ("Skip for now" on the login screen).
 *
 * A guest has no session but has chosen to look around first. Guests get the
 * same tab bar as signed-in users; Home is open to them, every other tab shows
 * a friendly sign-in prompt instead of its real screen.
 *
 * Pure module (no React Native imports) so the gating rules are unit-tested.
 */
import { t } from '../i18n/core';

/** Brand for the Home welcome line (kept here so this module stays RN-free). */
const BRAND = 'DentaCarve';

export type AuthStatus = 'loading' | 'signedOut' | 'onboarding' | 'signedIn';

export type TabName = 'Home' | 'Cases' | 'New' | 'Alerts' | 'Account';

/** Order of the bottom tabs (signed in and guest alike). */
export const TAB_ORDER: readonly TabName[] = ['Home', 'Cases', 'New', 'Alerts', 'Account'];

/** Tabs a guest may open without signing in. */
export const GUEST_OPEN_TABS: ReadonlySet<TabName> = new Set<TabName>(['Home']);

/** Which top-level experience the root navigator renders. */
export type ShellMode = 'loading' | 'login' | 'guest' | 'onboarding' | 'app';

export function shellMode(status: AuthStatus, skippedLogin: boolean): ShellMode {
  switch (status) {
    case 'loading':
      return 'loading';
    case 'onboarding':
      return 'onboarding';
    case 'signedIn':
      return 'app';
    case 'signedOut':
      return skippedLogin ? 'guest' : 'login';
  }
}

/** True when this tab must show the sign-in prompt instead of its screen. */
export function isTabGated(mode: ShellMode, tab: TabName): boolean {
  if (mode === 'app') return false;
  return !GUEST_OPEN_TABS.has(tab);
}

/** First tab shown: guests land on Home, signed-in users on their Cases dashboard. */
export function initialTab(mode: ShellMode): TabName {
  return mode === 'app' ? 'Cases' : 'Home';
}

export interface GatePrompt {
  title: string;
  body: string;
}

/** Friendly copy for the sign-in prompt, per gated tab. */
export function gatePrompt(tab: TabName): GatePrompt {
  switch (tab) {
    case 'Cases':
      return { title: t('home.gate.casesTitle'), body: t('home.gate.casesBody') };
    case 'New':
      return { title: t('home.gate.newTitle'), body: t('home.gate.newBody') };
    case 'Alerts':
      return { title: t('home.gate.alertsTitle'), body: t('home.gate.alertsBody') };
    case 'Account':
      return { title: t('home.gate.accountTitle'), body: t('home.gate.accountBody') };
    case 'Home':
      return { title: t('home.gate.welcome', { brand: BRAND }), body: '' };
  }
}

/**
 * The "New" tab never shows a screen of its own: signed in it opens the
 * new-case flow; as a guest it shows the sign-in prompt.
 */
export function newTabAction(mode: ShellMode): 'openNewOrder' | 'showPrompt' {
  return mode === 'app' ? 'openNewOrder' : 'showPrompt';
}
