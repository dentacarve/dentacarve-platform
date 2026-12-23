import * as SecureStore from 'expo-secure-store';
import { MMKV } from 'react-native-mmkv';
import type { Me, TokenPair } from '@dd/shared';

/**
 * Storage split borrowed from the earlier app (src/lib/storage.ts):
 *  - MMKV: fast synchronous cache for non-sensitive state (profile mirror,
 *    dev settings, last org).
 *  - Secure storage for the session. the earlier app used react-native-keychain for a
 *    single access JWT; DentaCarve stores the access+refresh pair in
 *    expo-secure-store (Keychain on iOS, Keystore-backed on Android).
 */
export const mmkv = new MMKV({ id: 'dentacarve-cache' });

const SESSION_KEY = 'df.session';

let memory: TokenPair | null | undefined;

export const tokenStorage = {
  async read(): Promise<TokenPair | null> {
    if (memory !== undefined) return memory;
    try {
      const raw = await SecureStore.getItemAsync(SESSION_KEY);
      memory = raw ? (JSON.parse(raw) as TokenPair) : null;
    } catch {
      memory = null;
    }
    return memory;
  },
  async save(pair: TokenPair): Promise<void> {
    memory = pair;
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(pair), {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
    });
  },
  async clear(): Promise<void> {
    memory = null;
    await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
  },
  /** Synchronous peek at the in-memory copy (null until read() ran once). */
  peek(): TokenPair | null {
    return memory ?? null;
  },
};

const USER_KEY = 'auth.me';

/** Cached /v1/me so the signed-in UI renders instantly on cold start (the earlier app pattern). */
export const userCache = {
  read(): Me | null {
    const raw = mmkv.getString(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Me;
    } catch {
      return null;
    }
  },
  write(me: Me): void {
    mmkv.set(USER_KEY, JSON.stringify(me));
  },
  clear(): void {
    mmkv.delete(USER_KEY);
  },
};
