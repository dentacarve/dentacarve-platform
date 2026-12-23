/** Form built from a setting's JSON Schema. Settings too complex for it are edited as JSON text. */
import { Text, TextField } from '../../../components/ui';
import { titleCase } from '../../format';
import { SelectField, SwitchRow } from '../../kit';
import { Box, FieldHint, NumField, ParsedField } from './shared';

export interface Schema {
  type?: string | string[];
  enum?: unknown[];
  properties?: Record<string, Schema>;
  items?: Schema;
  description?: string;
  minimum?: number;
  maximum?: number;
}

const typeOf = (s: Schema): string | undefined =>
  Array.isArray(s.type) ? s.type.find((t) => t !== 'null') : s.type;
const isNumeric = (t: string | undefined) => t === 'number' || t === 'integer';

/** Is this schema simple enough for a form (instead of JSON)? */
export function isTyped(s: Schema, depth = 0): boolean {
  const t = typeOf(s);
  if (t === 'boolean' || t === 'string' || isNumeric(t)) return true;
  if (t === 'array')
    return !!s.items && (typeOf(s.items) === 'string' || isNumeric(typeOf(s.items)));
  if (t === 'object' && s.properties && depth < 2)
    return Object.values(s.properties).every((p) => isTyped(p, depth + 1));
  return false;
}

/** Yes/no settings are shown as feature flags. */
export function isFlag(s: Schema): boolean {
  return (
    s.type === 'boolean' ||
    (s.type === 'object' &&
      !!s.properties &&
      Object.values(s.properties).every((p) => p.type === 'boolean'))
  );
}

/** JSON turns NaN into null, so a mistyped number must be caught before saving. */
export function hasBadNumber(v: unknown): boolean {
  if (typeof v === 'number') return Number.isNaN(v);
  if (v && typeof v === 'object') return Object.values(v).some(hasBadNumber);
  return false;
}

export function TypedEditor({
  schema,
  value,
  onChange,
  label,
}: {
  schema: Schema;
  value: unknown;
  onChange: (v: unknown) => void;
  label?: string;
}) {
  const t = typeOf(schema);
  const hint = schema.description;
  if (t === 'boolean')
    return <SwitchRow label={label ?? 'Enabled'} hint={hint} value={!!value} onChange={onChange} />;
  if (isNumeric(t))
    return (
      <NumField
        label={label ?? 'Value'}
        hint={hint}
        min={schema.minimum}
        max={schema.maximum}
        value={typeof value === 'number' ? value : null}
        onChange={onChange}
      />
    );
  if (t === 'string' && schema.enum)
    return (
      <>
        <SelectField
          label={label ?? 'Value'}
          value={String(value ?? '')}
          options={schema.enum.map((o) => ({ value: String(o), label: titleCase(String(o)) }))}
          onChange={onChange}
        />
        {hint ? <FieldHint>{hint}</FieldHint> : null}
      </>
    );
  if (t === 'string')
    return (
      <>
        <TextField
          label={label ?? 'Value'}
          value={String(value ?? '')}
          onChangeText={onChange}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {hint ? <FieldHint>{hint}</FieldHint> : null}
      </>
    );
  if (t === 'array') {
    const numeric = isNumeric(typeOf(schema.items ?? {}));
    return (
      <ParsedField<unknown[]>
        label={label ?? 'Values'}
        hint={hint ? `${hint} Comma separated.` : 'Comma separated'}
        value={Array.isArray(value) ? value : []}
        format={(v) => v.join(', ')}
        parse={(text) =>
          text
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
            .map((x) => (numeric ? Number(x) : x))
        }
        onChange={onChange}
      />
    );
  }
  if (t === 'object' && schema.properties) {
    const obj = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    return (
      <Box>
        {label ? (
          <Text variant="body" weight="700">
            {label}
          </Text>
        ) : null}
        {label && hint ? <FieldHint>{hint}</FieldHint> : null}
        {Object.entries(schema.properties).map(([k, s]) => (
          <TypedEditor
            key={k}
            schema={s}
            label={titleCase(k.replace(/([a-z])([A-Z])/g, '$1_$2'))}
            value={obj[k]}
            onChange={(v) => onChange({ ...obj, [k]: v })}
          />
        ))}
      </Box>
    );
  }
  return null;
}
