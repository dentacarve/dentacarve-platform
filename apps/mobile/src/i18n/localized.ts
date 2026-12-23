/**
 * Locale-aware versions of the @dd/shared customer display helpers. The
 * shared helpers return English (web + server use them too); in English we
 * delegate to them unchanged, in other languages we build the same output
 * from the dictionaries. Pure: unit-tested in node.
 */
import {
  areConsecutive,
  customerStatusLabel,
  formatDurationShort as sharedDurationShort,
  formatMoney,
  formatSla as sharedSla,
  formatTurnaround as sharedTurnaround,
  isValidFdi,
  minorDigits,
  paySheetCopy as sharedPaySheetCopy,
  providerLabel as sharedProviderLabel,
  formatCredits,
  memberDiscountLabel as sharedMemberDiscountLabel,
  coverageLabel as sharedCoverageLabel,
  teethLabel as sharedTeethLabel,
  type CoverageInput,
  type PaySheetCopy,
  type PaySheetCopyInput,
  type SlaDisplay,
} from '@dd/shared';
import { formatDateIntl, getLocale, moneyLocale, t, tDynamic } from './core';

const english = () => getLocale() === 'en';

// ── Statuses ──────────────────────────────────────────────────────────

/** Customer label for a workflow status code (server label as fallback). */
export function statusLabel(status: string, fallback?: string): string {
  if (english()) return customerStatusLabel(status, fallback);
  return tDynamic(`common.status.${status}`) ?? customerStatusLabel(status, fallback);
}

// ── Durations / SLA ───────────────────────────────────────────────────

export function formatDurationShort(totalMinutes: number): string {
  if (english()) return sharedDurationShort(totalMinutes);
  const m = Math.max(0, Math.floor(totalMinutes));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d > 0) return t('common.duration.daysHours', { d, h });
  return t('common.duration.hoursMinutes', { h, m: String(m % 60).padStart(2, '0') });
}

export function formatSla(
  slaDueAt: string | null | undefined,
  status: string,
  now: Date | number = Date.now(),
): SlaDisplay {
  const r = sharedSla(slaDueAt, status, now);
  if (english() || !r.label) return r;
  if (r.minutesLeft == null) return { ...r, label: t('common.sla.paused') };
  const time = formatDurationShort(Math.abs(r.minutesLeft));
  return {
    ...r,
    label: r.minutesLeft < 0 ? t('common.sla.overdue', { time }) : t('common.sla.dueIn', { time }),
  };
}

export function formatTurnaround(
  durationMinutes: number,
  minDurationMinutes?: number | null,
): string {
  if (english()) return sharedTurnaround(durationMinutes, minDurationMinutes);
  const h = (n: number) => (n % 60 === 0 ? String(n / 60) : (n / 60).toFixed(1));
  if (minDurationMinutes && minDurationMinutes < durationMinutes)
    return t('common.duration.hoursRange', { min: h(minDurationMinutes), max: h(durationMinutes) });
  return t('common.duration.hours', { h: h(durationMinutes) });
}

// ── Teeth (numbers stay FDI digits in every language) ─────────────────

export function teethLabel(teeth: readonly number[]): string {
  if (english()) return sharedTeethLabel(teeth);
  const valid = teeth.filter(isValidFdi);
  if (valid.length === 0) return t('common.teeth.fullArch');
  if (valid.length === 1) return t('common.teeth.one', { tooth: valid[0] });
  const sorted = [...valid].sort((a, b) => a - b);
  const list =
    valid.length >= 3 && areConsecutive([...valid])
      ? `${sorted[0]}–${sorted[sorted.length - 1]}`
      : sorted.join(', ');
  return t('common.teeth.many', { teeth: list });
}

export function teethShort(teeth: readonly number[]): string {
  const valid = teeth.filter(isValidFdi);
  if (valid.length === 0) return t('common.teeth.fullArchShort');
  if (valid.length === 1) return String(valid[0]);
  const sorted = [...valid].sort((a, b) => a - b);
  return valid.length >= 3 && areConsecutive([...valid])
    ? `${sorted[0]}–${sorted[sorted.length - 1]}`
    : sorted.join(', ');
}

// ── Money (INR keeps en-IN grouping in every language) ────────────────

export function formatPrice(
  amountMinor: number | null | undefined,
  currency: string | null | undefined,
): string {
  if (amountMinor == null || !currency) return '—';
  return formatMoney({ amountMinor, currency }, moneyLocale(currency), { compact: true });
}

export function formatPriceShort(amountMinor: number, currency: string): string {
  return formatMoney({ amountMinor, currency }, moneyLocale(currency), {
    compact: amountMinor % 10 ** minorDigits(currency) === 0,
  });
}

/** Full-precision money in the active locale ("₹12,500.00", "1 250,00 €"). */
export function formatMoneyL(amountMinor: number, currency: string): string {
  return formatMoney({ amountMinor, currency }, moneyLocale(currency));
}

// ── Dates ─────────────────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Alerts timestamp: "11:58" today, "Yesterday", else "8 Dec". */
export function formatAlertTime(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (sameDay(d, now)) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return t('common.time.yesterday');
  if (english()) return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return formatDateIntl(d, { day: 'numeric', month: 'short' });
}

/** "12 Jan 2027" / "12 janv. 2027" / "12 янв. 2027 г." */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (english()) return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  return formatDateIntl(d, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "12 Dec, 14:05" for timelines and due times. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (english())
    return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return formatDateIntl(d, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function groupByDay<T extends { createdAt: string }>(
  items: readonly T[],
  now: Date = new Date(),
): { title: string; data: T[] }[] {
  const today: T[] = [];
  const earlier: T[] = [];
  for (const it of items) (sameDay(new Date(it.createdAt), now) ? today : earlier).push(it);
  const out: { title: string; data: T[] }[] = [];
  if (today.length) out.push({ title: t('common.time.today'), data: today });
  if (earlier.length) out.push({ title: t('common.time.earlier'), data: earlier });
  return out;
}

// ── Payments ──────────────────────────────────────────────────────────

const PROVIDERS = ['RAZORPAY', 'STRIPE', 'BANK_TRANSFER', 'TEST'] as const;

export function providerLabel(provider: string | null | undefined): string {
  if (english()) return sharedProviderLabel(provider);
  const p = (provider ?? '').toUpperCase();
  return (PROVIDERS as readonly string[]).includes(p)
    ? (tDynamic(`common.pay.provider.${p}`) ?? sharedProviderLabel(provider))
    : t('common.pay.provider.other');
}

function bareProvider(code: string): string {
  const p = code.toUpperCase();
  if (p === 'STRIPE' || p === 'RAZORPAY' || p === 'BANK_TRANSFER')
    return tDynamic(`common.pay.bare.${p}`) ?? p;
  return t('common.pay.bare.other');
}

/** Pay sheet strings (same decisions as @dd/shared paySheetCopy, in the active language). */
export function paySheetCopy(i: PaySheetCopyInput): PaySheetCopy {
  if (english()) return sharedPaySheetCopy(i);
  // Structure (flags, which option shows) always comes from the shared helper.
  const base = sharedPaySheetCopy(i);
  const r = i.route ?? null;
  const provider = (r?.provider ?? '').toUpperCase();
  const routed = (r ? (r.simulated ? r.routedProvider : r.provider) : '').toUpperCase();
  const isTest = !!r && (r.simulated || provider === 'TEST');

  if (i.coveredByCredits)
    return { ...base, title: t('common.pay.coveredTitle'), button: t('common.pay.viewFiles') };
  if (i.paid || i.verifying)
    return {
      ...base,
      title: i.paid ? t('common.pay.paid') : t('common.pay.verifyingTransfer'),
      button: t('common.pay.backToCase'),
    };

  let online: PaySheetCopy['online'] = null;
  if (base.online) {
    if (!r) online = { label: t('common.pay.onlineLabel'), detail: t('common.pay.onlineDetail') };
    else if (isTest)
      online =
        routed === 'TEST'
          ? { label: t('common.pay.testLabel'), detail: t('common.pay.testDetail') }
          : {
              label: t('common.pay.testModeLabel', { provider: providerLabel(routed) }),
              detail: t('common.pay.simulatedDetail', { provider: bareProvider(routed) }),
            };
    else if (routed === 'STRIPE')
      online = { label: providerLabel('STRIPE'), detail: t('common.pay.stripeDetail') };
    else if (routed === 'RAZORPAY')
      online = { label: providerLabel('RAZORPAY'), detail: t('common.pay.razorpayDetail') };
    else online = { label: providerLabel(routed), detail: t('common.pay.genericDetail') };
  }

  const method = online ? i.method : 'bank';
  const amount = i.amount;
  if (method === 'bank')
    return {
      ...base,
      online,
      title: t('common.pay.bankTitle'),
      note: t('common.pay.bankNote'),
      button: t('common.pay.bankButton'),
      footnote: t('common.pay.bankFootnote'),
    };
  if (isTest)
    return {
      ...base,
      online,
      title:
        routed === 'TEST'
          ? t('common.pay.testTitle')
          : t('common.pay.testTitleSimulating', { provider: bareProvider(routed) }),
      note:
        routed === 'TEST'
          ? t('common.pay.testNoteAll')
          : t('common.pay.testNoteOne', { provider: bareProvider(routed) }),
      button: t('common.pay.testButton', { amount }),
      footnote: t('common.pay.testFootnote'),
    };
  if (routed === 'STRIPE')
    return {
      ...base,
      online,
      title: t('common.pay.cardTitle'),
      note: t('common.pay.taxNote'),
      button: t('common.pay.cardButton', { amount }),
      footnote: t('common.pay.cardFootnote'),
    };
  if (routed === 'RAZORPAY')
    return {
      ...base,
      online,
      title: t('common.pay.razorpayTitle'),
      note: t('common.pay.taxNote'),
      button: t('common.pay.payButton', { amount }),
      footnote: t('common.pay.razorpayFootnote'),
    };
  return {
    ...base,
    online,
    title: t('common.pay.unlockTitle'),
    note: t('common.pay.taxNote'),
    button: t('common.pay.payButton', { amount }),
    footnote: t('common.pay.unlockFootnote'),
  };
}

export function memberDiscountLabel(
  d: { planName: string; bps: number } | null | undefined,
): string | null {
  if (english()) return sharedMemberDiscountLabel(d);
  if (!d || d.bps <= 0) return null;
  return t('common.pay.memberDiscount', { plan: d.planName, pct: d.bps / 100 });
}

export function coverageLabel(
  coverage: CoverageInput | undefined,
  formatAmount: (minor: number) => string,
  totalMinor: number,
): { primary: string; secondary: string | null; covered: boolean } {
  const base = sharedCoverageLabel(coverage, formatAmount, totalMinor);
  if (english() || !coverage) return base;
  const list = formatAmount(totalMinor);
  if (base.covered)
    return {
      ...base,
      primary: t('common.pay.coveredTitle'),
      secondary: t('common.pay.usesCredits', { credits: formatCredits(coverage.debitCenti), list }),
    };
  if (!base.secondary) return base;
  const member = memberDiscountLabel(coverage.memberDiscount);
  const parts =
    coverage.status === 'PARTIAL'
      ? [t('common.pay.afterCredits', { credits: formatCredits(coverage.debitCenti) }), member]
      : [member];
  return {
    ...base,
    secondary: [...parts.filter(Boolean), t('common.pay.listPrice', { list })].join(' · '),
  };
}
