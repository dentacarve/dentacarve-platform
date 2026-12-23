import type { AccountDeletionPolicy } from '@dd/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { LoginForm } from '@/app/(auth)/login/login-form';
import { LegalPage } from '@/components/landing/legal-page';
import { Rich } from '@/components/marketing/rich-template';
import { I18nProvider } from '@/lib/i18n/client';
import { fmt, plural } from '@/lib/i18n/format';
import { getI18n } from '@/lib/i18n/server';
import { DELETE_ACCOUNT_PATH } from '@/lib/roles';
import { localizedMetadata } from '@/lib/seo/localized';
import { serverApi } from '@/lib/server/api';
import { getSession } from '@/lib/server/session';
import { SITE } from '@/lib/site';
import { SignedInDeletion } from './signed-in-deletion';

export async function generateMetadata(): Promise<Metadata> {
  return localizedMetadata('deleteAccount');
}

/** Used only when the API is unreachable; the live values come from the Config Centre settings. */
const FALLBACK: AccountDeletionPolicy = {
  graceDays: 30,
  outputsDays: 365,
  caseFilesDays: 90,
  supportEmail: null,
};

/**
 * Public account-deletion page (the earlier app app/delete-account, extended). Google Play's
 * Data-safety form needs a URL, reachable without signing in, that names the
 * app, lists the steps and states what is deleted vs kept. Here the visitor can
 * also sign in with a one-time code inline and request deletion on the spot,
 * using the same DeleteAccount flow as Account settings.
 */
export default async function DeleteAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string }>;
}) {
  const [{ done }, session, policy, { m, locale }] = await Promise.all([
    searchParams,
    getSession().catch(() => null),
    serverApi()
      .publicApi.accountDeletionPolicy()
      .catch(() => FALLBACK),
    getI18n(),
  ]);
  const t = m.site.deleteAccount;
  const days = (n: number) => plural(locale, n, t.days);
  const brand = { brand: SITE.name };

  return (
    <LegalPage
      title={fmt(t.title, brand)}
      path="/delete-account"
      updated="2026-12-13"
      draft={false}
    >
      <p>{fmt(t.intro, brand)}</p>

      <section aria-labelledby="how" className="flex flex-col gap-3">
        <h2 id="how">{t.howTitle}</h2>
        <ol className="list-decimal space-y-1.5 ps-5">
          <li>{fmt(t.step1, brand)}</li>
          <li>
            <Rich
              text={t.step2}
              slots={{
                account: <strong>{t.account}</strong>,
                delete: <strong>{t.deleteMyAccount}</strong>,
              }}
            />
          </li>
          <li>{t.step3}</li>
        </ol>
      </section>

      <section aria-labelledby="grace" className="flex flex-col gap-3">
        <h2 id="grace">{fmt(t.graceTitle, { days: days(policy.graceDays) })}</h2>
        <p>
          <Rich
            text={t.graceBody}
            slots={{ days: days(policy.graceDays), keep: <strong>{t.keepMyAccount}</strong> }}
          />
        </p>
        <p>{t.lastOwner}</p>
      </section>

      <section aria-labelledby="deleted" className="flex flex-col gap-3">
        <h2 id="deleted">{t.deletedTitle}</h2>
        <ul className="list-disc space-y-1.5 ps-5">
          {t.deleted.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="kept" className="flex flex-col gap-3">
        <h2 id="kept">{t.keptTitle}</h2>
        <ul className="list-disc space-y-1.5 ps-5">
          <li>
            <strong>{t.keptInvoicesLabel}</strong> — {t.keptInvoices}
          </li>
          <li>
            <strong>{t.keptLogsLabel}</strong> — {t.keptLogs}
          </li>
          <li>
            <strong>{t.keptCasesLabel}</strong>{' '}
            {fmt(t.keptCases, {
              scans: days(policy.caseFilesDays),
              outputs: days(policy.outputsDays),
            })}
          </li>
        </ul>
        <p>{t.keptNever}</p>
      </section>

      <section aria-labelledby="do-it" className="flex flex-col gap-3">
        <h2 id="do-it">{t.doItTitle}</h2>
        {done ? (
          <p
            role="status"
            className="rounded-card bg-success-bg px-4 py-3 text-small text-success"
            data-testid="deletion-scheduled"
          >
            {fmt(t.done, { days: days(policy.graceDays) })}
          </p>
        ) : (
          <I18nProvider
            locale={locale}
            messages={{ auth: m.auth, account: m.account, site: m.site }}
          >
            {session ? (
              <SignedInDeletion myId={session.me.id} name={session.me.name ?? null} />
            ) : (
              <LoginForm
                next={DELETE_ACCOUNT_PATH}
                heading={t.signInHeading}
                intro={t.signInIntro}
              />
            )}
          </I18nProvider>
        )}
      </section>

      <p className="text-small text-ink-muted">
        {t.questions}{' '}
        {policy.supportEmail ? (
          <>
            <Rich
              text={t.writeTo}
              slots={{
                email: (
                  <a href={`mailto:${policy.supportEmail}`} dir="ltr">
                    {policy.supportEmail}
                  </a>
                ),
              }}
            />{' '}
          </>
        ) : null}
        <Rich text={t.seePolicy} slots={{ link: <Link href="/privacy">{t.privacyPolicy}</Link> }} />
      </p>
    </LegalPage>
  );
}
