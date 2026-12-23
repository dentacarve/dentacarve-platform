import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { Me, TokenPair } from '@dd/shared';
import { api, setActiveOrgId, setUnauthorizedHandler } from '../lib/api';
import { mmkv, tokenStorage, userCache } from '../lib/storage';
import { disablePushBeforeLogout, enablePushAfterLogin } from '../lib/push';
import { queryClient } from '../lib/queryClient';
import { analyticsAfterSignIn, flushAnalytics, rotateAnalytics } from '../lib/analytics';

/**
 * Session state — structure from the earlier app src/providers/AuthProvider.tsx
 * (optimistic cached profile, validate against /me, global 401 → sign out,
 * unregister push before dropping the token). DentaCarve adds the
 * "onboarding" state: verified but no name / no organisation yet.
 */
type AuthState =
  | { status: 'loading'; me: null }
  | { status: 'signedOut'; me: null }
  | { status: 'onboarding'; me: Me }
  | { status: 'signedIn'; me: Me };

interface AuthContextValue {
  state: AuthState;
  /** Signed out but chose "Skip for now": browse Home as a guest (remembered on this device). */
  skippedLogin: boolean;
  skipLogin: () => void;
  completeLogin: (pair: TokenPair) => Promise<void>;
  refreshMe: () => Promise<Me | null>;
  signOut: () => Promise<void>;
}

export function needsOnboarding(me: Me): boolean {
  return !me.name?.trim() || me.memberships.length === 0;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SKIPPED_LOGIN_KEY = 'auth.skippedLogin';
/** Set by older versions that had a demo mode with made-up accounts. */
const OLD_DEMO_KEY = 'dev.mockMode';

function stateFor(me: Me): AuthState {
  return needsOnboarding(me) ? { status: 'onboarding', me } : { status: 'signedIn', me };
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AuthState>({ status: 'loading', me: null });
  const [skippedLogin, setSkippedLogin] = useState(() => !!mmkv.getBoolean(SKIPPED_LOGIN_KEY));
  const orgId = state.me?.memberships[0]?.organizationId ?? null;
  // Every org-scoped request carries x-org-id (api-client getOrganizationId).
  setActiveOrgId(orgId);

  const clearLocal = useCallback(async () => {
    // Next person on this device starts with a fresh analytics session + visitor id.
    await rotateAnalytics();
    await tokenStorage.clear();
    userCache.clear();
    queryClient.clear();
    setState({ status: 'signedOut', me: null });
  }, []);

  const bootstrap = useCallback(async () => {
    const wasDemo = mmkv.getBoolean(OLD_DEMO_KEY);
    // The saved sign-in belongs to the demo, not to a real account: start at sign-in.
    if (wasDemo) await clearLocal();
    if (wasDemo !== undefined) mmkv.delete(OLD_DEMO_KEY);
    const pair = await tokenStorage.read();
    if (!pair) {
      setState({ status: 'signedOut', me: null });
      return;
    }
    const cached = userCache.read();
    if (cached) setState(stateFor(cached));
    try {
      const me = await api().me.get();
      userCache.write(me);
      setState(stateFor(me));
      if (!needsOnboarding(me)) void enablePushAfterLogin();
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) await clearLocal();
      else if (!cached) setState({ status: 'signedOut', me: null });
    }
  }, [clearLocal]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const refreshMe = useCallback(async () => {
    try {
      const me = await api().me.get();
      userCache.write(me);
      setState(stateFor(me));
      return me;
    } catch {
      return null;
    }
  }, []);

  const skipLogin = useCallback(() => {
    mmkv.set(SKIPPED_LOGIN_KEY, true);
    setSkippedLogin(true);
  }, []);

  const completeLogin = useCallback(async (pair: TokenPair) => {
    await tokenStorage.save(pair);
    // Signed in now: after a later sign-out the login screen shows first again.
    mmkv.delete(SKIPPED_LOGIN_KEY);
    setSkippedLogin(false);
    const me = await api().me.get();
    userCache.write(me);
    setState(stateFor(me));
    if (!needsOnboarding(me)) void enablePushAfterLogin();
    analyticsAfterSignIn();
  }, []);

  const signOut = useCallback(async () => {
    // Deliver the outgoing user's events while the session is still valid (the earlier app).
    await flushAnalytics(3_000);
    await disablePushBeforeLogout();
    await api()
      .auth.logout()
      .catch(() => undefined);
    await clearLocal();
  }, [clearLocal]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void clearLocal();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearLocal]);

  const value = useMemo(
    () => ({ state, skippedLogin, skipLogin, completeLogin, refreshMe, signOut }),
    [state, skippedLogin, skipLogin, completeLogin, refreshMe, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Active organisation = first membership (org switcher comes with multi-org). */
export function useActiveOrgId(): string | null {
  const { state } = useAuth();
  return state.me?.memberships[0]?.organizationId ?? null;
}
