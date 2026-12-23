'use client';
import type { RxField } from '@dd/shared';
import { useRxOptions } from '@/components/customer/rx-form';
import { titleCase } from '@/lib/format';
import { useCaseTypes } from '@/lib/customer/api';
import { useT } from '@/lib/i18n/client';

type Opt = { value: string; label: string };

function fmt(v: unknown, yes: string, no: string, opts?: Opt[]): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? yes : no;
  if (Array.isArray(v)) return v.map((x) => fmt(x, yes, no, opts)).join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  const s = String(v);
  const hit = opts?.find((o) => o.value === s);
  if (hit) return hit.label;
  return /^[A-Z0-9_]+$/.test(s) && s.length > 3 ? titleCase(s) : s;
}

/** "Shade (informational)" → "Shade": the hint only matters on the order form. */
const shortLabel = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, '');

/**
 * The prescription as label / value rows. With the case type, labels and option
 * values come from its Rx form, which the API sends in the viewer's language.
 */
export function RxSummary({
  rx,
  caseTypeCode,
}: {
  rx: Record<string, unknown>;
  caseTypeCode?: string | null;
}) {
  const t = useT('caseKit').bits;
  const types = useCaseTypes();
  const form = types.data?.find((ct) => ct.code === caseTypeCode)?.rxForm ?? null;
  const lists = useRxOptions(form);
  const fields = new Map<string, RxField>((form?.fields ?? []).map((f) => [f.key, f]));
  const entries = Object.entries(rx);
  if (!entries.length) return <p className="text-small text-ink-muted">{t.noRx}</p>;
  return (
    <dl className="divide-y divide-border">
      {entries.map(([k, v]) => {
        const f = fields.get(k);
        const opts = f ? (f.optionsList ? lists[f.optionsList] : f.options) : undefined;
        return (
          <div key={k} className="flex justify-between gap-4 py-2 text-small">
            <dt className="text-ink-muted">
              {f ? shortLabel(f.label) : titleCase(k.replace(/([a-z])([A-Z])/g, '$1_$2'))}
            </dt>
            <dd className="text-end font-semibold text-ink">{fmt(v, t.yes, t.no, opts)}</dd>
          </div>
        );
      })}
    </dl>
  );
}
