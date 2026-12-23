import { env, normalizeBaseUrl } from '../config/env';
import { mmkv } from './storage';

/**
 * Runtime switches for demos and local development. Mock mode serves every
 * @dd/api-client call from an in-memory backend (src/lib/mock) so the app can
 * be shown without the API. Defaults come from the bundle (EXPO_PUBLIC_MOCK /
 * DF_MOCK, EXPO_PUBLIC_API_URL / DF_API_URL); the in-app toggle persists.
 */
const MOCK_KEY = 'dev.mockMode';
const URL_KEY = 'dev.apiBaseUrl';

const listeners = new Set<() => void>();

export const devSettings = {
  isMock(): boolean {
    const v = mmkv.getBoolean(MOCK_KEY);
    return v === undefined ? env.mockModeDefault : v;
  },
  setMock(v: boolean): void {
    mmkv.set(MOCK_KEY, v);
    listeners.forEach((l) => l());
  },
  apiBaseUrl(): string {
    const v = mmkv.getString(URL_KEY);
    return v ? normalizeBaseUrl(v) : env.defaultApiBaseUrl;
  },
  setApiBaseUrl(url: string | null): void {
    if (url) mmkv.set(URL_KEY, normalizeBaseUrl(url));
    else mmkv.delete(URL_KEY);
    listeners.forEach((l) => l());
  },
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};
