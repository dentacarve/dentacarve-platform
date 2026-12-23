'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { Locale } from '@/lib/i18n/config';
import { writeLocaleCookie } from './language-switcher';

/**
 * Signed-in user on a device with no language cookie yet: adopt the language
 * saved on the account (User.locale, also set from the mobile app) once.
 * Rendered by the portal layouts only when the two differ and no cookie exists.
 */
export function LocaleSync({ locale }: { locale: Locale }) {
  const router = useRouter();
  useEffect(() => {
    writeLocaleCookie(locale);
    router.refresh();
  }, [locale, router]);
  return null;
}
