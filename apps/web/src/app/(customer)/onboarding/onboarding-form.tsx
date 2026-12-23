'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/field';
import { errorMessage } from '@/components/ui/states';
import { analyticsSignOut } from '@/lib/analytics';
import { api, bffAuth } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { COUNTRIES, currencyForCountry } from '@/lib/customer/logic';
import { Rich } from '@/components/marketing/rich-template';
import { fmt, useLocale, useT } from '@/lib/i18n/client';
import { intlLocale } from '@/lib/i18n/config';

const TYPES = ['CLINIC', 'LAB', 'INDIVIDUAL'] as const;

export function OnboardingForm({
  defaultName,
  defaultCountry,
}: {
  defaultName: string;
  defaultCountry: string;
}) {
  const [name, setName] = useState(defaultName);
  const [org, setOrg] = useState('');
  const [type, setType] = useState('CLINIC');
  const [country, setCountry] = useState(
    COUNTRIES.some((c) => c.code === defaultCountry) ? defaultCountry : 'IN',
  );
  const [accept, setAccept] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const currency = currencyForCountry(country);
  const t = useT('auth').onboarding;
  const locale = useLocale();
  const regionName = (code: string, fallback: string) => {
    try {
      return new Intl.DisplayNames([intlLocale(locale)], { type: 'region' }).of(code) ?? fallback;
    } catch {
      return fallback;
    }
  };
  return (
    <Card className="p-7">
      <form
        className="flex flex-col gap-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || !org.trim()) return setError(t.missingNames);
          if (!accept) return setError(t.mustAccept);
          setBusy(true);
          setError(null);
          try {
            await api.me.update({ name: name.trim(), countryCode: country });
            await api.orgs.create({
              typeCode: type,
              displayName: org.trim(),
              countryCode: country,
              billingCurrency: currency,
            });
            // Record the policy versions shown here (append-only consent log).
            const required = await api.me
              .getConsents()
              .then((c) => c.required)
              .catch(() => null);
            await api.me
              .consents({
                consents: [
                  {
                    kind: 'TERMS',
                    ...(required ? { version: required.terms } : {}),
                    granted: true,
                  },
                  {
                    kind: 'PRIVACY',
                    ...(required ? { version: required.privacy } : {}),
                    granted: true,
                  },
                  { kind: 'MARKETING', granted: marketing },
                ],
                source: 'signup',
              })
              .catch(() => undefined); // the portal's consent gate asks again if this didn't land
            // Full reload: the session (memberships) is read server-side.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload drops client caches after the session changes
            window.location.assign('/app');
          } catch (err) {
            setError(errorMessage(err));
            setBusy(false);
          }
        }}
      >
        <Field label={t.yourName} htmlFor="ob-name">
          <Input
            id="ob-name"
            autoComplete="name"
            placeholder={t.namePlaceholder}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            autoFocus
          />
        </Field>
        <fieldset>
          <legend className="mb-2 text-small font-medium text-ink">{t.youAre}</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup">
            {TYPES.map((code) => (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={type === code}
                onClick={() => setType(code)}
                className={cn(
                  'h-10 rounded-pill border px-4 text-small font-semibold',
                  type === code
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-border bg-surface-raised text-ink hover:bg-lime-200',
                )}
              >
                {t.types[code]}
              </button>
            ))}
          </div>
        </fieldset>
        <Field
          label={type === 'LAB' ? t.labName : type === 'INDIVIDUAL' ? t.practiceName : t.clinicName}
          htmlFor="ob-org"
        >
          <Input
            id="ob-org"
            placeholder={t.orgPlaceholder}
            value={org}
            onChange={(e) => setOrg(e.target.value)}
            maxLength={160}
          />
        </Field>
        <Field label={t.country} htmlFor="ob-country" hint={fmt(t.billingIn, { currency })}>
          <Select id="ob-country" value={country} onChange={(e) => setCountry(e.target.value)}>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {regionName(c.code, c.name)}
              </option>
            ))}
          </Select>
        </Field>
        <label className="flex items-start gap-3 text-small text-ink">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-forest-700"
            checked={accept}
            onChange={(e) => setAccept(e.target.checked)}
            data-testid="ob-accept"
          />
          <span>
            <Rich
              text={t.accept}
              slots={{
                terms: (
                  <a href="/terms" target="_blank" rel="noopener">
                    {t.terms}
                  </a>
                ),
                privacy: (
                  <a href="/privacy" target="_blank" rel="noopener">
                    {t.privacy}
                  </a>
                ),
              }}
            />
          </span>
        </label>
        <label className="flex items-start gap-3 text-small text-ink">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-forest-700"
            checked={marketing}
            onChange={(e) => setMarketing(e.target.checked)}
          />
          <span>{t.marketing}</span>
        </label>
        {error ? (
          <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" loading={busy}>
          {t.start}
        </Button>
        <button
          type="button"
          className="text-small font-semibold text-link"
          onClick={async () => {
            await analyticsSignOut();
            await bffAuth
              .request('POST', '/api/auth/logout', { anonymous: true })
              .catch(() => undefined);
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload drops client caches after the session changes
            window.location.assign('/login');
          }}
        >
          {t.differentNumber}
        </button>
      </form>
    </Card>
  );
}
