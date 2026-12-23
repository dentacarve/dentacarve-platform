import {
  gatePrompt,
  GUEST_OPEN_TABS,
  initialTab,
  isTabGated,
  newTabAction,
  shellMode,
  TAB_ORDER,
} from '../src/navigation/guestGate';
import { setLocale } from '../src/i18n/core';

describe('shellMode', () => {
  it('shows login when signed out and the user has not skipped', () => {
    expect(shellMode('signedOut', false)).toBe('login');
  });
  it('enters guest mode once login is skipped', () => {
    expect(shellMode('signedOut', true)).toBe('guest');
  });
  it('ignores a stale skip flag once signed in or onboarding', () => {
    expect(shellMode('signedIn', true)).toBe('app');
    expect(shellMode('onboarding', true)).toBe('onboarding');
    expect(shellMode('signedIn', false)).toBe('app');
  });
  it('stays loading while the session restores', () => {
    expect(shellMode('loading', true)).toBe('loading');
  });
});

describe('isTabGated', () => {
  it('only Home is open to guests', () => {
    expect([...GUEST_OPEN_TABS]).toEqual(['Home']);
    expect(TAB_ORDER.filter((t) => !isTabGated('guest', t))).toEqual(['Home']);
    expect(TAB_ORDER.filter((t) => isTabGated('guest', t))).toEqual([
      'Cases',
      'New',
      'Alerts',
      'Account',
    ]);
  });
  it('nothing is gated for signed-in users', () => {
    expect(TAB_ORDER.some((t) => isTabGated('app', t))).toBe(false);
  });
  it('gates everything but Home outside the app', () => {
    expect(isTabGated('login', 'Cases')).toBe(true);
    expect(isTabGated('onboarding', 'Account')).toBe(true);
    expect(isTabGated('onboarding', 'Home')).toBe(false);
  });
});

describe('tab routing', () => {
  it('guests land on Home, signed-in users on the Cases dashboard', () => {
    expect(initialTab('guest')).toBe('Home');
    expect(initialTab('app')).toBe('Cases');
  });
  it('New opens the order flow only when signed in', () => {
    expect(newTabAction('app')).toBe('openNewOrder');
    expect(newTabAction('guest')).toBe('showPrompt');
  });
});

describe('gatePrompt', () => {
  it('has friendly copy for every gated tab', () => {
    for (const t of TAB_ORDER.filter((x) => isTabGated('guest', x))) {
      const p = gatePrompt(t);
      expect(p.title.length).toBeGreaterThan(5);
      expect(p.body.length).toBeGreaterThan(20);
    }
    expect(gatePrompt('New').title).toBe('Sign in to send a case');
  });
  it('translates the prompts with the active language', () => {
    setLocale('ru');
    try {
      expect(gatePrompt('New').title).toBe('Войдите, чтобы отправить кейс');
      expect(gatePrompt('Home').title).toBe('Добро пожаловать в DentaCarve');
    } finally {
      setLocale('en');
    }
  });
});
