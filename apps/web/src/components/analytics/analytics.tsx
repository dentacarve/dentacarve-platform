'use client';
/**
 * Site-wide tracking, mounted once in the root layout.
 *
 *  - page_view on every route change (path redacted: ids / tokens / emails →
 *    placeholders, never the query or hash);
 *  - one click listener for `[data-event]` marked elements + outbound links;
 *  - `[data-event-view]` impressions (pricing_view), once per element per page
 *    once 20% of it is on screen (tall tables never reach 50% on a phone);
 *  - third-party tags (GTM, GA4, Google Ads, Meta Pixel, LinkedIn Insight) via
 *    next/script ONLY when the env id exists AND the visitor consented
 *    (allowedVendors). Google Consent Mode v2 defaults to denied before any
 *    Google tag; a stored choice is applied with `consent update`.
 *
 * the earlier app lineage (components/google-analytics.tsx): send_page_view:false + manual
 * page_view with a redacted page_path; the earlier app's hard-coded measurement id and
 * production host check are replaced by env ids + consent.
 */
import { allowedVendors, redactPath, referrerHost, type StoredConsent } from '@dd/shared';
import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ANALYTICS_CONFIG } from '@/lib/analytics/config';
import { getConsent, subscribeConsent } from '@/lib/analytics/consent-store';
import { resolveClick, resolveView, type ClickElement } from '@/lib/analytics/clicks';
import { recordConsentIfNeeded } from '@/lib/analytics/consent-sync';
import { startTracker, syncTrackerConsent, track } from '@/lib/analytics/tracker';
import { setupVendors } from '@/lib/analytics/vendors';

const cfg = ANALYTICS_CONFIG;
const getServerConsent = () => null;

export function useConsent(): StoredConsent | null {
  return useSyncExternalStore(subscribeConsent, getConsent, getServerConsent);
}

/**
 * page_view per pathname. Waits for the vendor stubs (so GA4 / Meta see the
 * landing page too) and re-sends the current page once when the visitor first
 * gives a choice (the pre-consent view was not recorded anywhere).
 */
function PageViews({ ready, consentAt }: { ready: boolean; consentAt: string | null }) {
  const pathname = usePathname();
  const last = useRef<{ pathname: string; consented: boolean } | null>(null);
  const navigated = useRef(false);
  useEffect(() => {
    if (!ready || !pathname) return;
    const consented = !!consentAt;
    const prev = last.current;
    // Same path again (strict-mode double effect, query-only change): not a new page view.
    if (prev && prev.pathname === pathname && (prev.consented || !consented)) return;
    if (prev && prev.pathname !== pathname) navigated.current = true;
    last.current = { pathname, consented };
    const path = redactPath(pathname);
    // Only the landing page has a meaningful external referrer (host only).
    const ref = navigated.current
      ? null
      : referrerHost(document.referrer, window.location.hostname);
    track(
      'page_view',
      { path, ...(ref ? { referrer_host: ref } : {}) },
      {
        page: {
          path,
          location: `${window.location.origin}${path}`,
          referrer: ref ? `https://${ref}/` : null,
        },
      },
    );
  }, [pathname, ready, consentAt]);
  return null;
}

/**
 * Impressions: fire each `[data-event-view]` element once per page view. Like
 * PageViews, re-arm when the visitor first gives a choice — anything already
 * on screen behind the banner fired before consent and was dropped.
 */
function Impressions({ ready, consentAt }: { ready: boolean; consentAt: string | null }) {
  const pathname = usePathname();
  useEffect(() => {
    if (!ready || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          const hit = resolveView(e.target as unknown as ClickElement);
          if (hit) track(hit.name, hit.props);
        }
      },
      { threshold: 0.2 },
    );
    document.querySelectorAll('[data-event-view]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pathname, ready, consentAt]);
  return null;
}

export function Analytics() {
  const consent = useConsent();
  const vendors = allowedVendors(consent, cfg);
  const has = (v: (typeof vendors)[number]) => vendors.includes(v);
  // Stubs + Consent Mode default must exist before any vendor <Script> renders.
  const [stubsReady, setStubsReady] = useState(false);
  const loaded = useRef(new Set<string>());

  useEffect(() => {
    startTracker();
    const onClick = (e: MouseEvent) => {
      const hit = resolveClick(e.target as ClickElement | null, window.location.hostname);
      if (hit) track(hit.name, hit.props);
    };
    document.addEventListener('click', onClick, { capture: true });
    return () => document.removeEventListener('click', onClick, { capture: true });
  }, []);

  const vendorKey = vendors.join(',');
  useEffect(() => {
    syncTrackerConsent();
    void recordConsentIfNeeded(consent);
    const allowed = new Set(vendorKey ? vendorKey.split(',') : []);
    // Withdrawn after a tag loaded: consent is denied now, then reload so the script is really gone.
    const { revoked } = setupVendors(window, consent, allowed, loaded.current, cfg);
    if (revoked) {
      window.location.reload();
      return;
    }
    setStubsReady(true);
  }, [consent, vendorKey]);

  const mark = (v: string) => () => void loaded.current.add(`script:${v}`);
  const gtagId = has('ga4') ? cfg.ga4Id : has('google_ads') ? cfg.googleAdsId : null;
  return (
    <>
      <PageViews ready={stubsReady} consentAt={consent?.at ?? null} />
      <Impressions ready={stubsReady} consentAt={consent?.at ?? null} />
      {stubsReady && has('gtm') ? (
        <Script
          id="df-gtm"
          src={`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(cfg.gtmId!)}`}
          strategy="afterInteractive"
          onLoad={mark('gtm')}
        />
      ) : null}
      {stubsReady && gtagId ? (
        <Script
          id="df-gtag"
          src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gtagId)}`}
          strategy="afterInteractive"
          onLoad={() => {
            if (has('ga4')) mark('ga4')();
            if (has('google_ads')) mark('google_ads')();
          }}
        />
      ) : null}
      {stubsReady && has('meta') ? (
        <Script
          id="df-meta-pixel"
          src="https://connect.facebook.net/en_US/fbevents.js"
          strategy="afterInteractive"
          onLoad={mark('meta')}
        />
      ) : null}
      {stubsReady && has('linkedin') ? (
        <Script
          id="df-linkedin-insight"
          src="https://snap.licdn.com/li.lms-analytics/insight.min.js"
          strategy="afterInteractive"
          onLoad={mark('linkedin')}
        />
      ) : null}
    </>
  );
}
