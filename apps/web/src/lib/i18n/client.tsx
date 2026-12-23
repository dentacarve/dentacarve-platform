'use client';
import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { DEFAULT_LOCALE, dirOf, type Locale } from './config';
import { formatters } from './format';
import type { Messages, Namespace } from './messages/types';

interface I18nValue {
  locale: Locale;
  messages: Partial<Messages>;
}

const Ctx = createContext<I18nValue | null>(null);

/**
 * Client dictionary. The root layout provides `common`; each area layout
 * nests another provider with its own namespaces (they merge), so a page only
 * ships the strings it can use.
 */
export function I18nProvider({
  locale,
  messages,
  children,
}: {
  locale: Locale;
  messages: Partial<Messages>;
  children: ReactNode;
}) {
  const parent = useContext(Ctx);
  const value = useMemo(
    () => ({ locale, messages: { ...parent?.messages, ...messages } }),
    [locale, parent, messages],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLocale(): Locale {
  return useContext(Ctx)?.locale ?? DEFAULT_LOCALE;
}

export function useDir(): 'rtl' | 'ltr' {
  return dirOf(useLocale());
}

/** One namespace of the dictionary, e.g. `const t = useT('portal')`. */
export function useT<N extends Namespace>(ns: N): Messages[N] {
  const v = useContext(Ctx);
  const dict = v?.messages[ns];
  if (!dict) throw new Error(`i18n: namespace "${ns}" is not provided by a parent I18nProvider`);
  return dict as Messages[N];
}

/** Locale-bound date / number / money formatters. */
export function useFormat() {
  const locale = useLocale();
  return useMemo(() => formatters(locale), [locale]);
}

export { fmt, plural } from './format';
