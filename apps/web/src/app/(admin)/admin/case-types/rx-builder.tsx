'use client';
import type { RxField, RxForm } from '@dd/shared';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox, Input, Select, Textarea } from '@/components/ui/field';
import { ListInput } from '@/components/ui/list-input';

const TYPES: RxField['type'][] = [
  'select',
  'multiselect',
  'text',
  'textarea',
  'number',
  'boolean',
  'shade',
];

type RxOption = NonNullable<RxField['options']>[number];
const parseOption = (line: string): RxOption => {
  const [v = '', ...rest] = line.split('|');
  return { value: v.trim(), label: (rest.join('|') || v).trim() };
};
const optionLine = (o: RxOption) => `${o.value} | ${o.label}`;

/** Translatable Rx text (keys match the API: <key>.label, <key>.help, <key>.options.<value>). */
export function rxTranslationFields(
  form: RxForm,
): { key: string; label: string; english: string }[] {
  const out: { key: string; label: string; english: string }[] = [];
  for (const f of form.fields) {
    out.push({ key: `${f.key}.label`, label: `${f.key} · label`, english: f.label });
    if (f.help) out.push({ key: `${f.key}.help`, label: `${f.key} · help`, english: f.help });
    for (const o of f.options ?? [])
      out.push({
        key: `${f.key}.options.${o.value}`,
        label: `${f.key} · option ${o.value}`,
        english: o.label,
      });
  }
  return out;
}

/** Rx form builder: fields are data (FR-048). Publishing creates a new RxFormVersion; old cases keep theirs. */
export function RxBuilder({ form, onChange }: { form: RxForm; onChange: (f: RxForm) => void }) {
  const set = (i: number, patch: Partial<RxField>) =>
    onChange({ ...form, fields: form.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const move = (i: number, d: -1 | 1) => {
    const f = [...form.fields];
    const [x] = f.splice(i, 1);
    f.splice(i + d, 0, x!);
    onChange({ ...form, fields: f });
  };
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]">
      <div className="flex flex-col gap-3">
        {form.fields.map((f, i) => (
          <div key={i} className="rounded-card border border-border bg-surface-raised p-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_150px]">
              <Input
                aria-label="Field key"
                value={f.key}
                onChange={(e) => set(i, { key: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })}
                placeholder="key"
                className="font-mono"
              />
              <Input
                aria-label="Field label"
                value={f.label}
                onChange={(e) => set(i, { label: e.target.value })}
                placeholder="Label"
              />
              <Select
                aria-label="Field type"
                value={f.type}
                onChange={(e) => set(i, { type: e.target.value as RxField['type'] })}
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>
            {f.type === 'select' || f.type === 'multiselect' ? (
              <ListInput
                lines
                aria-label="Options, one per line"
                className="mt-2 min-h-16 font-mono text-[13px]"
                placeholder={'value | Label (one per line)'}
                value={(f.options ?? []).map(optionLine)}
                transform={(l) => (l ? optionLine(parseOption(l)) : '')}
                onChange={(lines) => set(i, { options: lines.map(parseOption) })}
              />
            ) : null}
            {f.type === 'number' ? (
              <div className="mt-2 grid grid-cols-3 gap-2">
                <Input
                  aria-label="Min"
                  type="number"
                  placeholder="min"
                  value={f.min ?? ''}
                  onChange={(e) =>
                    set(i, { min: e.target.value === '' ? undefined : Number(e.target.value) })
                  }
                />
                <Input
                  aria-label="Max"
                  type="number"
                  placeholder="max"
                  value={f.max ?? ''}
                  onChange={(e) =>
                    set(i, { max: e.target.value === '' ? undefined : Number(e.target.value) })
                  }
                />
                <Input
                  aria-label="Unit"
                  placeholder="unit"
                  value={f.unit ?? ''}
                  onChange={(e) => set(i, { unit: e.target.value || undefined })}
                />
              </div>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <Checkbox
                label="Required"
                checked={!!f.required}
                onChange={(e) => set(i, { required: e.target.checked })}
              />
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="iconSm"
                  aria-label="Move up"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="iconSm"
                  aria-label="Move down"
                  disabled={i === form.fields.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="iconSm"
                  aria-label={`Remove ${f.label || 'field'}`}
                  onClick={() =>
                    onChange({ ...form, fields: form.fields.filter((_, j) => j !== i) })
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        ))}
        <Button
          variant="secondary"
          onClick={() =>
            onChange({
              ...form,
              fields: [
                ...form.fields,
                {
                  key: `field${form.fields.length + 1}`,
                  label: 'New field',
                  type: 'text',
                  required: false,
                },
              ],
            })
          }
        >
          <Plus className="size-4" aria-hidden /> Add field
        </Button>
      </div>
      <div className="rounded-card border border-border bg-card p-4">
        <p className="mb-3 text-label font-semibold">Preview (what the customer sees)</p>
        <div className="flex flex-col gap-3">
          {form.fields.map((f, i) => (
            <div key={i}>
              <p className="mb-1 text-small font-semibold">
                {f.label}
                {f.required ? <span className="text-danger"> *</span> : null}
              </p>
              {f.type === 'select' || f.type === 'multiselect' ? (
                <Select aria-label={f.label} disabled>
                  {(f.options ?? []).map((o) => (
                    <option key={o.value}>{o.label}</option>
                  ))}
                  {f.optionsList ? <option>From list: {f.optionsList}</option> : null}
                </Select>
              ) : f.type === 'boolean' ? (
                <Checkbox label="Yes" disabled />
              ) : f.type === 'textarea' ? (
                <Textarea aria-label={f.label} disabled className="min-h-12" />
              ) : (
                <Input
                  aria-label={f.label}
                  disabled
                  placeholder={f.type === 'shade' ? 'A2' : (f.unit ?? '')}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
