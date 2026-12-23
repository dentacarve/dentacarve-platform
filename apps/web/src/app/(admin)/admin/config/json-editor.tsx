'use client';
import { Input, Select, Textarea } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { titleCase } from '@/lib/format';

type Schema = {
  type?: string | string[];
  enum?: unknown[];
  properties?: Record<string, Schema>;
  items?: Schema;
  description?: string;
  minimum?: number;
  maximum?: number;
  anyOf?: Schema[];
};

const typeOf = (s: Schema): string | undefined =>
  Array.isArray(s.type) ? s.type.find((t) => t !== 'null') : s.type;

/** Is this schema simple enough for a typed form (vs. raw JSON)? */
export function isTyped(s: Schema, depth = 0): boolean {
  const t = typeOf(s);
  if (t === 'boolean' || t === 'number' || t === 'integer' || t === 'string') return true;
  if (t === 'array')
    return !!s.items && ['string', 'number', 'integer'].includes(typeOf(s.items) ?? '');
  if (t === 'object' && s.properties && depth < 2)
    return Object.values(s.properties).every((p) => isTyped(p, depth + 1));
  return false;
}

/** Form editor generated from the setting's JSON Schema (config registry). */
export function TypedEditor({
  schema,
  value,
  onChange,
  path = '',
}: {
  schema: Schema;
  value: unknown;
  onChange: (v: unknown) => void;
  path?: string;
}) {
  const t = typeOf(schema);
  const id = `f-${path || 'root'}`;
  if (t === 'boolean')
    return <Switch checked={!!value} onCheckedChange={onChange} label={path || 'Enabled'} />;
  if (t === 'number' || t === 'integer')
    return (
      <Input
        id={id}
        type="number"
        min={schema.minimum}
        max={schema.maximum}
        step={t === 'integer' ? 1 : 'any'}
        value={value === null || value === undefined ? '' : String(value)}
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        aria-label={path}
        className="max-w-48"
      />
    );
  if (t === 'string' && schema.enum)
    return (
      <Select
        id={id}
        value={String(value ?? '')}
        onChange={(e) => onChange(e.target.value)}
        aria-label={path}
        className="max-w-72"
      >
        {schema.enum.map((o) => (
          <option key={String(o)} value={String(o)}>
            {titleCase(String(o))}
          </option>
        ))}
      </Select>
    );
  if (t === 'string')
    return (
      <Input
        id={id}
        value={String(value ?? '')}
        onChange={(e) => onChange(e.target.value)}
        aria-label={path}
      />
    );
  if (t === 'array') {
    const arr = Array.isArray(value) ? value : [];
    const numeric = ['number', 'integer'].includes(typeOf(schema.items ?? {}) ?? '');
    return (
      <Input
        id={id}
        value={arr.join(', ')}
        onChange={(e) =>
          onChange(
            e.target.value
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean)
              .map((x) => (numeric ? Number(x) : x)),
          )
        }
        aria-label={`${path} (comma separated)`}
        placeholder="Comma separated"
      />
    );
  }
  if (t === 'object' && schema.properties) {
    const obj = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    return (
      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface-raised p-3">
        {Object.entries(schema.properties).map(([k, s]) => (
          <div key={k} className="grid items-center gap-1.5 sm:grid-cols-[minmax(140px,220px)_1fr]">
            <label htmlFor={`f-${path}.${k}`} className="text-small font-semibold">
              {titleCase(k.replace(/([a-z])([A-Z])/g, '$1_$2'))}
              {s.description ? (
                <span className="block text-caption font-normal text-ink-muted">
                  {s.description}
                </span>
              ) : null}
            </label>
            <TypedEditor
              schema={s}
              value={obj[k]}
              onChange={(v) => onChange({ ...obj, [k]: v })}
              path={`${path}.${k}`}
            />
          </div>
        ))}
      </div>
    );
  }
  return null;
}

export function JsonEditor({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
}) {
  return (
    <div>
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-48 font-mono text-[13px]"
        aria-label="JSON value"
        spellCheck={false}
      />
      {error ? <p className="mt-1 text-caption text-danger">{error}</p> : null}
    </div>
  );
}
