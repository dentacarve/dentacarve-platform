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
import { getDeviceId } from '../lib/deviceId';
import { queryClient } from '../lib/queryClient';
import { clearAdminFiles } from './kit/files';
import {
  adminApi,
  adminTokens,
  hasAny,
  setAdminSessionEndedHandler,
  setStaffOrgId,
  staffMembership,
} from './session';

type State =
  | { status: 'loading' | 'signedOut' | 'offline'; me: null; permissions: readonly string[] }
  | { status: 'signedIn'; me: Me; permissions: readonly string[] };

interface Value {
  state: State;
  /** Restore the saved session. Called when the admin area opens, not at app start. */
  restore: () => Promise<void>;
  signIn: (pair: TokenPair) => Promise<void>;
  signOut: () => Promise<void>;
}

export class NotStaffError extends Error {
  constructor() {
    super('This account is not on the DentaCarve team. Ask an admin to give you a role.');
  }
}

const NONE: readonly string[] = [];
const OUT: State = { status: 'signedOut', me: null, permissions: NONE };
const Ctx = createContext<Value | null>(null);

export function AdminAuthProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<State>({ status: 'loading', me: null, permissions: NONE });

  const clear = useCallback(async () => {
    await adminTokens.clear();
    clearAdminFiles();
    setStaffOrgId(null);
    queryClient.removeQueries({ queryKey: ['admin'] });
    setState(OUT);
  }, []);

  const signOut = useCallback(async () => {
    await adminApi()
      .auth.logout()
      .catch(() => undefined);
    await clear();
  }, [clear]);

  /** Load the profile; a customer account is signed straight out again. */
  const load = useCallback(async () => {
    const me = await adminApi().me.get();
    const staff = staffMembership(me);
    if (!staff) {
      await signOut();
      throw new NotStaffError();
    }
    setStaffOrgId(staff.organizationId);
    setState({ status: 'signedIn', me, permissions: staff.permissions });
  }, [signOut]);

  const restore = useCallback(async () => {
    if (!(await adminTokens.read())) {
      setState(OUT);
      return;
    }
    setState((s) =>
      s.status === 'signedIn' ? s : { status: 'loading', me: null, permissions: NONE },
    );
    try {
      // Taken off the list since last time: this phone may no longer hold an admin session.
      const { trusted } = await adminApi().app.deviceTrust(await getDeviceId());
      if (!trusted) {
        await signOut();
        return;
      }
      await load();
    } catch (e) {
      if (e instanceof NotStaffError || !(await adminTokens.read())) setState(OUT);
      else
        setState((s) =>
          s.status === 'signedIn' ? s : { status: 'offline', me: null, permissions: NONE },
        );
    }
  }, [load, signOut]);

  const signIn = useCallback(
    async (pair: TokenPair) => {
      await adminTokens.save(pair);
      try {
        await load();
      } catch (e) {
        await clear();
        throw e;
      }
    },
    [clear, load],
  );

  useEffect(() => {
    setAdminSessionEndedHandler(() => void clear());
    return () => setAdminSessionEndedHandler(null);
  }, [clear]);

  const value = useMemo(
    () => ({ state, restore, signIn, signOut }),
    [state, restore, signIn, signOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAdminAuth(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAdminAuth must be used inside <AdminAuthProvider>');
  return v;
}

/** Does the signed-in staff member have any of these permissions? */
export function useCan(wanted: readonly string[] | string): boolean {
  return hasAny(useAdminAuth().state.permissions, wanted);
}
