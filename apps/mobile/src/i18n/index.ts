/**
 * React Native side of i18n: device persistence (MMKV), RTL for Arabic
 * (I18nManager + app reload), and the hook screens use.
 *
 * Changing language re-mounts the navigator (keyed by locale in App.tsx) with
 * the current navigation state restored, so every screen re-renders in the new
 * language without losing the user's place. Switching to / from Arabic also
 * flips the layout direction, which React Native only applies on the next app start.
 */
import { useEffect, useState } from 'react';
import { Alert, DevSettings, I18nManager } from 'react-native';
import * as Updates from 'expo-updates';
import type { NavigationState, PartialState } from '@react-navigation/native';
import { mmkv } from '../lib/storage';
import {
  DEFAULT_LOCALE,
  LOCALE_META,
  deviceLocaleTags,
  getLocale,
  isLocale,
  needsDirectionChange,
  resolveInitialLocale,
  setLocale,
  subscribeLocale,
  t,
  type Locale,
} from './core';

export * from './core';
export { flipX } from './direction';

const LOCALE_KEY = 'app.locale';

let initialised = false;

/** The language the user explicitly picked on this device (null = follow the device). */
export function savedLocale(): Locale | null {
  const v = mmkv.getString(LOCALE_KEY);
  return isLocale(v) ? v : null;
}

/** True when the current layout direction doesn't match the locale's. */
function applyDirection(l: Locale): boolean {
  const rtl = LOCALE_META[l].rtl;
  if (!needsDirectionChange(I18nManager.isRTL, rtl)) return false;
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  I18nManager.swapLeftAndRightInRTL(true);
  return true;
}

export async function reloadApp(): Promise<boolean> {
  try {
    if (Updates.isEnabled) {
      await Updates.reloadAsync();
      return true;
    }
  } catch {
    // fall through to the dev reload
  }
  if (__DEV__) {
    DevSettings.reload();
    return true;
  }
  return false;
}

/**
 * Call once before the first render: picks the saved / device language and
 * sets the layout direction to match (applies from the next app start).
 */
export function initI18n(): void {
  if (initialised) return;
  initialised = true;
  const l = resolveInitialLocale(mmkv.getString(LOCALE_KEY), deviceLocaleTags());
  setLocale(l);
  // A direction change only takes effect on the next full app start (an in-app
  // reload doesn't apply it on React Native's new architecture), so just set it.
  applyDirection(l);
}

// ── Navigation state carried across the language re-mount ────────────

type NavState = NavigationState | PartialState<NavigationState>;
let pendingNavState: NavState | undefined;
let navStateGetter: (() => NavState | undefined) | null = null;

/** RootNavigator registers how to read its state before a language re-mount. */
export function registerNavStateGetter(fn: (() => NavState | undefined) | null): void {
  navStateGetter = fn;
}

/** RootNavigator's initialState after a language change (consumed once). */
export function takePendingNavState(): NavState | undefined {
  const s = pendingNavState;
  pendingNavState = undefined;
  return s;
}

/**
 * Switch language from the UI. Saves the choice on the device; returns
 * whether a restart is needed (and offers one) for the direction change.
 */
export function changeLanguage(l: Locale): void {
  mmkv.set(LOCALE_KEY, l);
  if (l === getLocale()) return;
  pendingNavState = navStateGetter?.() ?? undefined;
  setLocale(l);
  if (applyDirection(l)) {
    // Text switches now; the layout direction needs the app closed and reopened.
    Alert.alert(t('common.language.restartTitle'), t('common.language.restartBody'), [
      { text: t('common.language.restartNow') },
    ]);
  }
}

/** Re-renders on language change. Use `t` from here in components. */
export function useI18n(): { locale: Locale; t: typeof t; rtl: boolean } {
  const [locale, set] = useState<Locale>(getLocale);
  useEffect(() => subscribeLocale(set), []);
  return { locale, t, rtl: LOCALE_META[locale].rtl };
}

export { DEFAULT_LOCALE };
