'use client';
import { recentMonths, statementMonthLabel as label } from '@dd/shared';
import { Field, Select } from '@/components/ui/field';
import { intlLocale } from '@/lib/i18n/config';
import { useLocale, useT } from '@/lib/i18n/client';

/** The last `count` calendar months (UTC), newest first. */
export function MonthPicker({
  id,
  value,
  onChange,
  count = 24,
}: {
  id: string;
  value: string;
  onChange: (m: string) => void;
  count?: number;
}) {
  const locale = useLocale();
  const t = useT('common').shell;
  return (
    <Field label={t.month} htmlFor={id} className="w-48">
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {recentMonths(count).map((m) => (
          <option key={m} value={m}>
            {label(m, intlLocale(locale))}
          </option>
        ))}
      </Select>
    </Field>
  );
}
