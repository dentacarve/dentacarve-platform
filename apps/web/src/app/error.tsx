'use client';
import { useEffect } from 'react';
import type { Locale } from '@/lib/i18n/config';
import { useLocale } from '@/lib/i18n/client';
import { reportClientError } from '@/lib/report-error';

/**
 * Kept inline (not in a dictionary namespace) so the root error boundary works
 * without any provider beyond the root one and ships only these few strings.
 */
const COPY: Record<
  Locale,
  { title: string; apiDown: string; reported: string; ref: string; retry: string }
> = {
  en: {
    title: 'Something went wrong',
    apiDown: 'The DentaCarve API is not reachable. Start it with pnpm dev:api and try again.',
    reported: 'The error was reported to monitoring.',
    ref: 'Ref',
    retry: 'Try again',
  },
  ar: {
    title: 'حدث خطأ ما',
    apiDown: 'تعذّر الوصول إلى خادم DentaCarve. يُرجى المحاولة مرة أخرى بعد قليل.',
    reported: 'تم إبلاغ فريقنا بالخطأ.',
    ref: 'المرجع',
    retry: 'حاول مرة أخرى',
  },
  fr: {
    title: 'Une erreur est survenue',
    apiDown: 'Le serveur DentaCarve est injoignable. Réessayez dans un instant.',
    reported: 'L’erreur a été signalée à notre équipe.',
    ref: 'Réf.',
    retry: 'Réessayer',
  },
  ru: {
    title: 'Что-то пошло не так',
    apiDown: 'Сервер DentaCarve недоступен. Повторите попытку чуть позже.',
    reported: 'Мы уже получили отчёт об ошибке.',
    ref: 'Код',
    retry: 'Повторить',
  },
};

export default function GlobalRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => reportClientError(error, { boundary: 'root' }), [error]);
  const t = COPY[useLocale()];
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-ground p-8 text-center">
      <p className="font-heading text-h-2 font-bold text-primary">{t.title}</p>
      <p className="max-w-md text-small text-ink-muted">
        {error.message.includes('fetch') || error.message.includes('reach')
          ? t.apiDown
          : t.reported}
      </p>
      {error.digest ? (
        <p className="font-mono text-caption text-ink-muted">
          {t.ref} {error.digest}
        </p>
      ) : null}
      <button
        type="button"
        onClick={reset}
        className="rounded-pill bg-pill px-5 py-2.5 text-small font-semibold text-on-accent"
      >
        {t.retry}
      </button>
    </div>
  );
}
