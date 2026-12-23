import { useEffect } from 'react';
import { api } from '../lib/api';
import { userCache } from '../lib/storage';
import { useAuth } from '../providers/AuthProvider';
import { changeLanguage, profileLocaleAction, savedLocale, useI18n } from './index';

/**
 * Keeps User.locale (PATCH /v1/me) in step with the app language while signed
 * in, so push / e-mail templates are picked in the same language. Best effort:
 * failures are ignored and retried on the next change or launch.
 */
export function LocaleProfileSync(): null {
  const { state } = useAuth();
  const { locale } = useI18n();
  const me = state.me;
  const signedIn = state.status === 'signedIn' || state.status === 'onboarding';
  const userId = me?.id;
  const serverLocale = me?.locale;

  useEffect(() => {
    if (!signedIn || !userId) return;
    const action = profileLocaleAction(savedLocale(), locale, serverLocale);
    if (!action) return;
    if (action.kind === 'adopt') {
      changeLanguage(action.locale);
      return;
    }
    let cancelled = false;
    api()
      .me.update({ locale: action.locale })
      .then((updated) => {
        if (!cancelled) userCache.write(updated);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [signedIn, userId, serverLocale, locale]);

  return null;
}
