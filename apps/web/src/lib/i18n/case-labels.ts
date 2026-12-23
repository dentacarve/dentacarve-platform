'use client';
import { formatPrice, formatPriceShort, formatSla, type SlaDisplay, teethLabel } from '@dd/shared';
import { intlLocale, type Locale } from './config';
import { useMemo } from 'react';
import { useLocale, useT } from './client';
import { fmt } from './format';
import type { Messages } from './messages/types';

type Kit = Messages['caseKit'];

/** Pure builders (testable without React). */
export function caseLabels(t: Kit) {
  const status = (code: string, fallback?: string) =>
    (t.status as Record<string, string>)[code] ?? fallback ?? code;
  const caseType = (code: string | null | undefined, name?: string | null) =>
    (code ? (t.caseTypes as Record<string, string>)[code] : undefined) ??
    (name ? (name.split(' (')[0] ?? name) : '—');
  const tier = (code: string, name?: string | null) =>
    (t.tiers as Record<string, string>)[code] ??
    (name ? (name.split(' (')[0] ?? name) : code.charAt(0) + code.slice(1).toLowerCase());
  /** "5 h 14 m", "2 d 3 h". */
  const duration = (totalMinutes: number) => {
    const m = Math.max(0, Math.floor(totalMinutes));
    const d = Math.floor(m / 1440);
    const h = Math.floor((m % 1440) / 60);
    if (d > 0) return fmt(t.time.dh, { d, h });
    return fmt(t.time.hm, { h, m: String(m % 60).padStart(2, '0') });
  };
  /** Tier promise: "24 h", "2–3 h". */
  const turnaround = (durationMinutes: number, minDurationMinutes?: number | null) => {
    const h = (n: number) => (n % 60 === 0 ? String(n / 60) : (n / 60).toFixed(1));
    return minDurationMinutes && minDurationMinutes < durationMinutes
      ? fmt(t.time.hoursRange, { from: h(minDurationMinutes), to: h(durationMinutes) })
      : fmt(t.time.hours, { h: h(durationMinutes) });
  };
  /** Designer-style countdown "5h 07m" (negative → "−"). */
  const countdown = (minutes: number | null) => {
    if (minutes === null) return '—';
    const a = Math.abs(minutes);
    const s = fmt(t.time.countdown, {
      h: Math.floor(a / 60),
      m: String(a % 60).padStart(2, '0'),
    });
    return minutes < 0 ? `−${s}` : s;
  };
  /** SLA text with the same rules as the app (paused / stopped / overdue). */
  const sla = (dueAt: string | null | undefined, st: string, now: number): SlaDisplay => {
    const s = formatSla(dueAt, st, now);
    if (!s.label) return s;
    if (s.minutesLeft === null) return { ...s, label: t.sla.paused };
    return {
      ...s,
      label:
        s.minutesLeft < 0
          ? fmt(t.sla.overdue, { time: duration(-s.minutesLeft) })
          : fmt(t.sla.dueIn, { time: duration(s.minutesLeft) }),
    };
  };
  /** Same rules as the shared teethLabel ("tooth 16", "teeth 24–26", "full arch"), translated. */
  const teeth = (list: readonly number[]) => {
    const l = teethLabel(list);
    if (l === 'full arch') return t.teeth.fullArch;
    if (l.startsWith('tooth ')) return fmt(t.teeth.tooth, { n: l.slice(6) });
    return fmt(t.teeth.teeth, { list: l.replace(/^teeth /, '') });
  };
  const teethShort = (list: readonly number[]) => {
    const l = teethLabel(list);
    return l === 'full arch' ? t.teeth.fullArchShort : l.replace(/^(teeth|tooth) /, '');
  };
  return { status, caseType, tier, duration, turnaround, countdown, sla, teeth, teethShort };
}

/** Case labels in the viewer's language (statuses, types, tiers, SLA, teeth). */
export function useCaseLabels() {
  const t = useT('caseKit');
  const locale = useLocale();
  return useMemo(() => ({ ...caseLabels(t), ...priceFormatters(locale), locale, t }), [t, locale]);
}

/** Shared price helpers in the viewer's language (rupees always use Indian grouping). */
export function priceFormatters(locale: Locale) {
  const loc = (currency: string) =>
    currency === 'INR' ? 'en-IN' : locale === 'en' ? 'en-US' : intlLocale(locale);
  return {
    /** Compact price ("₹1,200", "$12.50"); "—" when unknown. */
    price: (amountMinor: number | null | undefined, currency: string | null | undefined) =>
      formatPrice(amountMinor, currency, currency ? loc(currency) : undefined),
    /** Whole amounts without decimals. */
    priceShort: (amountMinor: number, currency: string) =>
      formatPriceShort(amountMinor, currency, loc(currency)),
  };
}
