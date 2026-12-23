'use client';
/**
 * Cookie consent (DPDP / GDPR): Accept all / Reject optional / Customise.
 * Necessary storage is always on; analytics (first-party events + GA4) and
 * marketing (ad tags + click ids) are opt-in, default off. The choice is
 * stored under CONSENT_STORAGE_KEY with CONSENT_VERSION — a version bump
 * shows the banner again. Re-open from anywhere with openConsentSettings()
 * or <CookieSettingsButton/>.
 *
 * Non-modal region at the bottom of the viewport (the page stays usable);
 * focus moves into it when it is re-opened from "Cookie settings", Escape
 * closes a re-opened panel, and focus returns to where it was.
 */
import Link from 'next/link';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { StoredConsent } from '@dd/shared';
import {
  closeConsentSettings,
  getConsent,
  isConsentSettingsOpen,
  saveConsent,
  subscribeConsent,
} from '@/lib/analytics/consent-store';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n/client';

const serverNull = () => null;
const serverFalse = () => false;

function Row({
  id,
  title,
  body,
  checked,
  onChange,
  locked,
}: {
  id: string;
  title: string;
  body: string;
  checked: boolean;
  onChange?: (v: boolean) => void;
  locked?: boolean;
}) {
  const t = useT('common').consent;
  return (
    <div className="flex items-start justify-between gap-4 rounded-card border border-on-dark/15 bg-teal-900/60 p-3">
      <div className="min-w-0">
        <p id={`${id}-t`} className="text-small font-semibold text-on-dark">
          {title}
          {locked ? (
            <span className="ms-2 text-caption font-normal text-on-dark-muted">{t.alwaysOn}</span>
          ) : null}
        </p>
        <p id={`${id}-d`} className="mt-0.5 text-caption text-on-dark-muted">
          {body}
        </p>
      </div>
      <Switch
        id={id}
        label={title}
        checked={checked}
        disabled={locked}
        onCheckedChange={onChange}
        className={checked ? '!bg-aqua-400' : '!bg-on-dark/25'}
      />
    </div>
  );
}

export function ConsentBanner() {
  const consent = useSyncExternalStore(subscribeConsent, getConsent, serverNull);
  const reopened = useSyncExternalStore(subscribeConsent, isConsentSettingsOpen, serverFalse);
  // Hydration-safe: the server never knows the stored choice, so render after mount.
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  if (!mounted || (consent && !reopened)) return null;
  // Re-opened from "Cookie settings": start from the stored choice with the toggles shown.
  return <ConsentPanel key={reopened ? 'settings' : 'ask'} consent={consent} reopened={reopened} />;
}

function ConsentPanel({ consent, reopened }: { consent: StoredConsent | null; reopened: boolean }) {
  const [customise, setCustomise] = useState(reopened);
  const [analytics, setAnalytics] = useState(!!consent?.analytics);
  const [marketing, setMarketing] = useState(!!consent?.marketing);
  const t = useT('common').consent;
  const [before, after = ''] = t.body.split('{settings}');
  const titleId = useId();
  const descId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!reopened) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    panel.current?.focus();
  }, [reopened]);

  const restoreFocus = () => {
    const el = returnFocus.current;
    returnFocus.current = null;
    if (el && document.contains(el)) el.focus();
  };
  const decide = (choice: { analytics: boolean; marketing: boolean }) => {
    saveConsent(choice);
    restoreFocus();
  };

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      aria-describedby={descId}
      tabIndex={-1}
      data-testid="consent-banner"
      onKeyDown={(e) => {
        // Escape only dismisses a re-opened panel: a first visit needs an explicit choice.
        if (e.key === 'Escape' && consent) {
          closeConsentSettings();
          restoreFocus();
        }
      }}
      className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-3xl rounded-card-lg border border-teal-700 bg-dark-card p-5 text-on-dark shadow-card focus:outline-none md:inset-x-6 md:bottom-6 md:p-6"
    >
      <h2 id={titleId} className="font-heading text-h-3 font-semibold text-on-dark">
        {t.title}
      </h2>
      <p id={descId} className="mt-1 text-small text-on-dark-muted">
        {before}
        <span className="font-semibold text-on-dark">{t.cookieSettings}</span>
        {after}{' '}
        <Link
          href="/privacy"
          className="font-semibold !text-aqua-300 underline underline-offset-2 hover:!text-mint-200"
        >
          {t.privacyPolicy}
        </Link>
      </p>

      {customise ? (
        <div className="mt-4 grid gap-2" role="group" aria-label={t.purposes}>
          <Row id="consent-necessary" title={t.necessary} body={t.necessaryBody} checked locked />
          <Row
            id="consent-analytics"
            title={t.analytics}
            body={t.analyticsBody}
            checked={analytics}
            onChange={setAnalytics}
          />
          <Row
            id="consent-marketing"
            title={t.marketing}
            body={t.marketingBody}
            checked={marketing}
            onChange={setMarketing}
          />
        </div>
      ) : null}

      <div className={cn('mt-4 flex flex-wrap items-center gap-2', customise && 'justify-end')}>
        {customise ? (
          <Button variant="secondary" onClick={() => decide({ analytics, marketing })}>
            {t.save}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => setCustomise(true)}>
            {t.customise}
          </Button>
        )}
        <Button variant="secondary" onClick={() => decide({ analytics: false, marketing: false })}>
          {t.reject}
        </Button>
        <Button onClick={() => decide({ analytics: true, marketing: true })}>{t.accept}</Button>
      </div>
    </div>
  );
}

function noopSubscribe() {
  return () => undefined;
}
