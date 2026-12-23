'use client';
import { REFERENCE_LIST_SEEDS, type RxField, type RxForm, type RxIssue } from '@dd/shared';
import { useQueries } from '@tanstack/react-query';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/field';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import type { Messages } from '@/lib/i18n/messages/types';
import { useAccountT } from './use-account-t';

type Opt = { value: string; label: string };

/** Options for `optionsList` fields: GET /v1/reference-lists/:code, seed list while loading / if refused. */
export function useRxOptions(form: RxForm | null) {
  const lists = [
    ...new Set((form?.fields ?? []).map((f) => f.optionsList).filter((x): x is string => !!x)),
  ];
  const results = useQueries({
    queries: lists.map((code) => ({
      queryKey: ['reference-list', code],
      queryFn: () => api.orgs.referenceList(code),
      staleTime: 10 * 60_000,
    })),
  });
  const out: Record<string, Opt[]> = {};
  lists.forEach((code, i) => {
    const data = results[i]?.data;
    out[code] = data?.length
      ? data.map((d) => ({ value: d.code, label: d.label }))
      : (REFERENCE_LIST_SEEDS[code] ?? []).map((d) => ({ value: d.code, label: d.label }));
  });
  return out;
}

export function rxDefaults(form: RxForm | null): Record<string, unknown> {
  const rx: Record<string, unknown> = {};
  for (const f of form?.fields ?? []) if (f.default !== undefined) rx[f.key] = f.default;
  return rx;
}

/** Renders a case type's published Rx form (FR-048: the form is data, the UI is generic). */
export function RxFormFields({
  form,
  value,
  onChange,
  issues,
  options,
}: {
  form: RxForm;
  value: Record<string, unknown>;
  onChange: (v: Record<string, unknown>) => void;
  issues: RxIssue[];
  options: Record<string, Opt[]>;
}) {
  const t = useAccountT().rx;
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  const visible = form.fields.filter(
    (f) => !f.showWhen || value[f.showWhen.field] === f.showWhen.equals,
  );
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {visible.map((f) => {
        const id = `rx-${f.key}`;
        const err = issues.find((i) => i.field === f.key)?.message;
        const label = (
          <>
            {f.label}
            {f.required ? <span className="text-danger"> *</span> : null}
            {f.unit ? <span className="text-ink-muted"> ({f.unit})</span> : null}
          </>
        );
        const wide = f.type === 'textarea' || f.type === 'multiselect';
        const opts: Opt[] = f.options ?? (f.optionsList ? (options[f.optionsList] ?? []) : []);
        return (
          <Field
            key={f.key}
            label={label}
            htmlFor={id}
            hint={f.help}
            error={err}
            className={cn(wide && 'md:col-span-3')}
          >
            {renderControl(f, id, value[f.key], (v) => set(f.key, v), opts, !!err, t)}
          </Field>
        );
      })}
    </div>
  );
}

function renderControl(
  f: RxField,
  id: string,
  v: unknown,
  set: (v: unknown) => void,
  opts: Opt[],
  invalid: boolean,
  t: Messages['account']['rx'],
) {
  const aria = { 'aria-invalid': invalid || undefined, 'aria-required': f.required || undefined };
  switch (f.type) {
    case 'textarea':
      return (
        <Textarea
          id={id}
          value={typeof v === 'string' ? v : ''}
          onChange={(e) => set(e.target.value)}
          maxLength={4000}
          {...aria}
        />
      );
    case 'number':
      return (
        <Input
          id={id}
          type="number"
          min={f.min}
          max={f.max}
          value={typeof v === 'number' ? v : ''}
          onChange={(e) => set(e.target.value === '' ? undefined : Number(e.target.value))}
          {...aria}
        />
      );
    case 'boolean':
      return (
        <Checkbox
          label={t.yes}
          checked={v === true}
          onChange={(e) => set(e.target.checked)}
          id={id}
        />
      );
    case 'multiselect': {
      const cur = Array.isArray(v) ? (v as string[]) : [];
      return (
        <div id={id} role="group" className="flex flex-wrap gap-2">
          {opts.map((o) => {
            const on = cur.includes(o.value);
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={on}
                onClick={() => set(on ? cur.filter((x) => x !== o.value) : [...cur, o.value])}
                className={cn(
                  'h-9 rounded-pill border px-3.5 text-small font-semibold',
                  on
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-border bg-surface-raised text-ink hover:bg-mint-200',
                )}
              >
                {o.label}
              </button>
            );
          })}
        </div>
      );
    }
    case 'select':
    case 'shade':
      return (
        <Select
          id={id}
          value={typeof v === 'string' ? v : ''}
          onChange={(e) => set(e.target.value || undefined)}
          {...aria}
        >
          <option value="">{f.type === 'shade' ? t.pickShade : t.select}</option>
          {opts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      );
    default:
      return (
        <Input
          id={id}
          value={typeof v === 'string' ? v : ''}
          onChange={(e) => set(e.target.value)}
          {...aria}
        />
      );
  }
}
