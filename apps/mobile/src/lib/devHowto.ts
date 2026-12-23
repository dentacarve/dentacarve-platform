import { DevSettings, LogBox } from 'react-native';
import { isLocale } from '../i18n';
import { mmkv } from './storage';

/**
 * Development builds only: `dentacarve://dev/howto?locale=ar` switches the app
 * language and hides developer warnings, for recording the how-to videos
 * (tools/howto). `dentacarve://dev/howto?off=1` turns recording mode off.
 * Does nothing in release builds.
 */
const FLAG = 'dev.howto';

export function handleDevHowtoLink(url: string): boolean {
  if (!__DEV__) return false;
  const m = /^dentacarve:\/\/dev\/howto(?:\?(.*))?$/.exec(url);
  if (!m) return false;
  const q = new Map(
    (m[1] ?? '')
      .split('&')
      .filter(Boolean)
      .map((kv) => kv.split('=') as [string, string]),
  );
  const l = q.get('locale');
  // The link that opened a closed app is handled again after every reload: without this
  // check the app would reload forever.
  const on = !q.get('off');
  const same = (mmkv.getString(FLAG) === '1') === on;
  if (same && (!isLocale(l) || mmkv.getString('app.locale') === l)) return true;
  if (!on) mmkv.delete(FLAG);
  else mmkv.set(FLAG, '1');
  if (isLocale(l)) {
    mmkv.set('app.locale', l);
    mmkv.delete('app.locale.rtlReloadFor');
  }
  DevSettings.reload();
  return true;
}

/** Call at startup: recording mode hides the yellow/red developer boxes. */
export function applyDevHowto(): void {
  if (__DEV__ && mmkv.getString(FLAG) === '1') LogBox.ignoreAllLogs(true);
}
