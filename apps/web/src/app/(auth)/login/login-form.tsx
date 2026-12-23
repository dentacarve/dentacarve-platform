'use client';
import { ApiError } from '@dd/api-client';
import { EmailSchema, normalizePhone, type OtpSendResponse } from '@dd/shared';
import { KeyRound, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { PhoneInput } from '@/components/customer/phone-input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { errorMessage } from '@/components/ui/states';
import { Segmented } from '@/components/ui/tabs';
import { analyticsIds, flushAnalytics, track } from '@/lib/analytics';
import { bffAuth } from '@/lib/api/client';
import { countryByCode } from '@/lib/customer/logic';
import { Rich } from '@/components/marketing/rich-template';
import { fmt, useLocale, useT } from '@/lib/i18n/client';
import { intlLocale } from '@/lib/i18n/config';
import { SITE } from '@/lib/site';

type Mode = 'EMAIL' | 'PHONE';

/** 6 boxes, paste spreads, backspace walks back, auto-submit when full (the earlier app OtpBoxes / VerifyOtpForm). */
function OtpBoxes({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const t = useT('auth').form;
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');
  const set = (i: number, d: string) => {
    const next = (value.slice(0, i) + d + value.slice(i + 1)).replace(/\D/g, '').slice(0, 6);
    onChange(next);
    if (d && i < 5) refs.current[i + 1]?.focus();
  };
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      refs.current[i - 1]?.focus();
      onChange(value.slice(0, i - 1));
    }
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const d = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (d) {
      e.preventDefault();
      onChange(d);
      refs.current[Math.min(d.length, 5)]?.focus();
    }
  };
  return (
    <div className="flex justify-between gap-2" role="group" aria-label={t.otpGroup} dir="ltr">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={i === 0 ? 6 : 1}
          aria-label={fmt(t.digit, { n: i + 1 })}
          onPaste={onPaste}
          onKeyDown={(e) => onKey(i, e)}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '');
            if (v.length > 1) onChange(v.slice(0, 6));
            else set(i, v);
          }}
          className="h-14 w-full min-w-0 rounded-md border border-border bg-surface-raised text-center font-heading text-h-3 font-semibold text-primary focus:border-focus-border focus:shadow-focus focus:outline-none"
        />
      ))}
    </div>
  );
}

export function LoginForm({
  next,
  heading,
  intro,
}: {
  next: string | null;
  heading?: string;
  intro?: string;
}) {
  const router = useRouter();
  const t = useT('auth').form;
  const locale = useLocale();
  const [mode, setMode] = useState<Mode>('PHONE');
  const [country, setCountry] = useState('IN');
  const [identifier, setIdentifier] = useState('');
  const [challenge, setChallenge] = useState<OtpSendResponse | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const submitted = useRef<string | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setInterval(() => setResendIn((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [resendIn]);

  const countryName = (code: string) => {
    try {
      return (
        new Intl.DisplayNames([intlLocale(locale)], { type: 'region' }).of(code) ??
        countryByCode(code).name
      );
    } catch {
      return countryByCode(code).name;
    }
  };

  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.retryAfter) setResendIn(e.retryAfter);
    setError(errorMessage(e));
  };

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setNotice(null);
    let value = identifier.trim();
    if (mode === 'PHONE') {
      const r = normalizePhone(value, country);
      if (!r.ok) return setError(fmt(t.invalidPhone, { country: countryName(country) }));
      value = r.e164;
    } else if (!EmailSchema.safeParse(value).success) return setError(t.invalidEmail);
    setBusy(true);
    try {
      const res = await bffAuth.request<OtpSendResponse>('POST', '/api/auth/otp/send', {
        anonymous: true,
        body: {
          identifier: value,
          type: mode,
          countryCode: mode === 'PHONE' ? country : undefined,
          purpose: 'LOGIN',
        },
      });
      setChallenge(res);
      setCode('');
      submitted.current = null;
      setResendIn(res.resendAfterSeconds);
      track('otp_requested', {
        identifier_type: mode,
        channel: res.channel,
        ...(mode === 'PHONE' ? { country } : {}),
        resend: false,
      });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!challenge) return;
    setError(null);
    try {
      const res = await bffAuth.request<OtpSendResponse>('POST', '/api/auth/otp/resend', {
        anonymous: true,
        body: { challengeId: challenge.challengeId },
      });
      setChallenge(res);
      setResendIn(res.resendAfterSeconds);
      setNotice(t.newCode);
      track('otp_requested', { identifier_type: mode, channel: res.channel, resend: true });
    } catch (err) {
      fail(err);
    }
  }

  async function verify(c = code) {
    if (!challenge || c.length !== 6 || submitted.current === c) return;
    submitted.current = c; // double-submit guard
    setBusy(true);
    setError(null);
    try {
      // Send queued events first so the visitor's session exists for sign-up attribution.
      await flushAnalytics();
      const analytics = analyticsIds(); // null without analytics consent
      const res = await bffAuth.request<{ redirect: string }>('POST', '/api/auth/otp/verify', {
        anonymous: true,
        body: {
          challengeId: challenge.challengeId,
          code: c,
          next,
          ...(analytics ? { analytics } : {}),
        },
      });
      router.replace(res.redirect);
      router.refresh();
    } catch (err) {
      submitted.current = null;
      setBusy(false);
      fail(err);
    }
  }

  // Auto-submit once all six digits are in.
  const onCode = (v: string) => {
    setCode(v);
    if (v.length === 6 && !busy) void verify(v);
  };

  return (
    <Card className="p-7 md:p-8">
      {!challenge ? (
        <form onSubmit={send} className="flex flex-col gap-5" noValidate>
          <div>
            <h2 className="font-heading text-h-2 font-bold text-primary">{heading ?? t.heading}</h2>
            <p className="mt-1 text-small text-ink-muted">
              {intro ?? fmt(t.intro, { brand: SITE.name })}
            </p>
          </div>
          <Segmented<Mode>
            label={t.signInWith}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setIdentifier('');
              setError(null);
            }}
            options={[
              { value: 'PHONE', label: t.phone },
              { value: 'EMAIL', label: t.email },
            ]}
          />
          {mode === 'PHONE' ? (
            <Field label={t.mobileNumber} htmlFor="identifier">
              <div dir="ltr">
                <PhoneInput
                  id="identifier"
                  country={country}
                  onCountry={setCountry}
                  value={identifier}
                  onChange={setIdentifier}
                  autoFocus
                />
              </div>
            </Field>
          ) : (
            <Field label={t.emailLabel} htmlFor="identifier">
              <div className="relative" dir="ltr">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden
                />
                <Input
                  id="identifier"
                  name="identifier"
                  className="h-12 pl-10"
                  type="email"
                  autoComplete="email"
                  placeholder="you@clinic.com"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  required
                  autoFocus
                />
              </div>
            </Field>
          )}
          {error ? (
            <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
              {error}
              {resendIn > 0 ? ` ${fmt(t.retryIn, { seconds: resendIn })}` : ''}
            </p>
          ) : null}
          <Button
            type="submit"
            size="lg"
            loading={busy}
            disabled={identifier.trim().length < 4 || resendIn > 0}
          >
            {t.sendCode}
          </Button>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void verify();
          }}
          className="flex flex-col gap-5"
        >
          <div>
            <h2 className="font-heading text-h-2 font-bold text-primary">{t.enterCode}</h2>
            <p className="mt-1 text-small text-ink-muted">
              <Rich
                text={challenge.channel === 'SMS' ? t.sentBySms : t.sentByEmail}
                slots={{
                  destination: (
                    <strong className="text-ink" dir="ltr">
                      {challenge.destination}
                    </strong>
                  ),
                }}
              />
            </p>
          </div>
          {challenge.devCode ? (
            <div
              data-dev-only
              data-dev-code={challenge.devCode}
              className="flex items-center justify-between gap-3 rounded-md bg-mint-200 px-4 py-2.5 text-small text-ink"
            >
              <span className="flex items-center gap-2">
                <KeyRound className="size-4" aria-hidden /> {t.devCode}{' '}
                <code className="font-semibold">{challenge.devCode}</code>
              </span>
              <Button
                size="sm"
                variant="dark"
                onClick={() => onCode(challenge.devCode!)}
                data-testid="fill-dev-code"
              >
                {t.fill}
              </Button>
            </div>
          ) : null}
          <OtpBoxes value={code} onChange={onCode} disabled={busy} />
          {error ? (
            <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
              {error}
            </p>
          ) : notice ? (
            <p role="status" className="rounded-md bg-success-bg px-3 py-2 text-small text-success">
              {notice}
            </p>
          ) : null}
          <Button type="submit" size="lg" loading={busy} disabled={code.length !== 6}>
            {t.verify}
          </Button>
          <div className="flex items-center justify-between text-small">
            <button
              type="button"
              className="font-semibold text-link hover:text-link-hover"
              onClick={() => {
                setChallenge(null);
                setError(null);
                setCode('');
              }}
            >
              {mode === 'EMAIL' ? t.differentEmail : t.differentNumber}
            </button>
            {resendIn > 0 ? (
              <span className="text-ink-muted">{fmt(t.resendIn, { seconds: resendIn })}</span>
            ) : (
              <button
                type="button"
                className="font-semibold text-link hover:text-link-hover"
                onClick={resend}
              >
                {t.resend}
              </button>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}
