import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { type ApiClient, createApiClient, isSessionEnded } from '@dd/api-client';
import type { Me, MembershipSummary, TokenPair } from '@dd/shared';
import { appVersionHeader } from '../lib/appInfo';
import { devSettings } from '../lib/devSettings';

/**
 * The admin area has its own session, separate from the customer one: other
 * storage, other API client. Signing in or out of one never touches the other.
 */
const KEY = 'df.adminSession';
let memory: TokenPair | null | undefined;

export const adminTokens = {
  async read(): Promise<TokenPair | null> {
    if (memory !== undefined) return memory;
    try {
      const raw = await SecureStore.getItemAsync(KEY);
      memory = raw ? (JSON.parse(raw) as TokenPair) : null;
    } catch {
      memory = null;
    }
    return memory;
  },
  async save(pair: TokenPair): Promise<void> {
    memory = pair;
    await SecureStore.setItemAsync(KEY, JSON.stringify(pair), {
      // Admin data: only while the phone is unlocked, never in a backup on another phone.
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },
  async clear(): Promise<void> {
    memory = null;
    await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
  },
};

let staffOrgId: string | null = null;
export function setStaffOrgId(id: string | null) {
  staffOrgId = id;
}
let onEnded: (() => void) | null = null;
export function setAdminSessionEndedHandler(fn: (() => void) | null) {
  onEnded = fn;
}

async function refresh(): Promise<boolean> {
  const current = await adminTokens.read();
  if (!current?.refreshToken) return false;
  try {
    await adminTokens.save(await client.auth.refresh({ refreshToken: current.refreshToken }));
    return true;
  } catch (e) {
    if (isSessionEnded(e)) return false;
    throw e; // offline: stay signed in
  }
}

function build(): ApiClient {
  return createApiClient({
    baseUrl: devSettings.apiBaseUrl(),
    getAccessToken: async () => (await adminTokens.read())?.accessToken,
    getOrganizationId: () => staffOrgId,
    refresh,
    onUnauthorized: () => onEnded?.(),
    defaultHeaders: () => ({
      'x-platform': Platform.OS,
      'x-app-version': appVersionHeader(),
      'accept-language': 'en', // the console is English only
    }),
    timeoutMs: 45_000,
    validateResponses: false,
  });
}

let client: ApiClient = build();
devSettings.subscribe(() => {
  client = build();
});

/** API client signed in as the staff member. Admin screens use only this one. */
export function adminApi(): ApiClient {
  return client;
}

/** Same list as the website: any of these opens the console. */
export const ADMIN_PERMISSIONS = [
  'config.view',
  'case.view.all',
  'monitoring.view',
  'audit.view',
  'payment.verify',
  'user.view',
  'price.edit',
] as const;

export function hasAny(perms: readonly string[], wanted: readonly string[] | string): boolean {
  const list = typeof wanted === 'string' ? [wanted] : wanted;
  return list.length === 0 || list.some((p) => perms.includes(p));
}

/** The membership that carries admin permissions, if this person is staff. */
export function staffMembership(me: Me): MembershipSummary | undefined {
  return me.memberships.find((m) => hasAny(m.permissions, ADMIN_PERMISSIONS));
}
