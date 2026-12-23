import { env, normalizeBaseUrl } from '../config/env';
import { mmkv } from './storage';

/** Which API the app talks to. The default comes from the bundle (EXPO_PUBLIC_API_URL / DF_API_URL). */
const URL_KEY = 'dev.apiBaseUrl';

const listeners = new Set<() => void>();

export const devSettings = {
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
