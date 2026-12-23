import { useCallback, useEffect, useRef } from 'react';
import { Linking } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { legal } from '../config/legal';
import { parseDeepLink, type DeepLinkTarget } from '../lib/deepLinks';
import { handleDevHowtoLink } from '../lib/devHowto';
import { navigationRef } from './navigationRef';

/** Web hosts whose https links open in the app (Universal Links / App Links). */
const WEB_HOSTS = [legal.domain, `app.${legal.domain}`];

/** The launch link is opened once per app run, not again when the navigator re-mounts (language switch). */
let initialUrlHandled = false;

/**
 * Opens deep links (cold start and while running). A link that arrives while
 * signed out is held and opened right after sign-in, so a dentist tapping a
 * WhatsApp/e-mail link lands on the case after logging in. Guests (who
 * skipped login) get the sign-in screen via `promptSignIn`.
 */
export function useDeepLinks(
  signedIn: boolean,
  promptSignIn?: () => void,
): { onNavigationReady: () => void } {
  const pending = useRef<DeepLinkTarget | null>(null);
  const qc = useQueryClient();

  const open = useCallback(
    (t: DeepLinkTarget) => {
      if (!signedIn || !navigationRef.isReady()) {
        pending.current = t;
        if (!signedIn && navigationRef.isReady()) promptSignIn?.();
        return;
      }
      pending.current = null;
      // Returning from a scanner OAuth / web checkout: show fresh data.
      void qc.invalidateQueries();
      // The union keeps screen/params paired; navigate's overloads can't see that.
      (navigationRef.navigate as (screen: string, params?: object) => void)(
        t.screen,
        'params' in t ? t.params : undefined,
      );
    },
    [signedIn, qc, promptSignIn],
  );

  const handle = useCallback(
    (url: string | null) => {
      if (!url || handleDevHowtoLink(url)) return;
      const t = parseDeepLink(url, WEB_HOSTS);
      if (t) open(t);
    },
    [open],
  );

  // The listener is installed once; it always calls the latest handler.
  const handleRef = useRef(handle);
  useEffect(() => {
    handleRef.current = handle;
  }, [handle]);

  useEffect(() => {
    if (!initialUrlHandled) {
      initialUrlHandled = true;
      void Linking.getInitialURL().then((u) => handleRef.current(u));
    }
    const sub = Linking.addEventListener('url', ({ url }) => handleRef.current(url));
    return () => sub.remove();
  }, []);

  // Replay a held link once signed in.
  useEffect(() => {
    if (signedIn && pending.current) {
      const t = pending.current;
      // Let the signed-in stack mount first.
      const id = setTimeout(() => open(t), 0);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [signedIn, open]);

  const onNavigationReady = useCallback(() => {
    if (pending.current) open(pending.current);
  }, [open]);

  return { onNavigationReady };
}
