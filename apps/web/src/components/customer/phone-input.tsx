'use client';
import { cn } from '@/lib/cn';
import { COUNTRIES } from '@/lib/customer/logic';
import { useAccountT } from './use-account-t';

/** Country picker (default India +91) + national number, as in the app's login. */
export function PhoneInput({
  id,
  country,
  onCountry,
  value,
  onChange,
  invalid,
  autoFocus,
  className,
}: {
  id: string;
  country: string;
  onCountry: (code: string) => void;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  autoFocus?: boolean;
  className?: string;
}) {
  const t = useAccountT().phoneInput;
  return (
    <div
      dir="ltr"
      className={cn(
        'flex h-12 items-stretch overflow-hidden rounded-md border bg-surface-raised focus-within:border-focus-border focus-within:shadow-focus',
        invalid ? 'border-danger' : 'border-border',
        className,
      )}
    >
      <label htmlFor={`${id}-country`} className="sr-only">
        {t.countryCode}
      </label>
      <select
        id={`${id}-country`}
        value={country}
        onChange={(e) => onCountry(e.target.value)}
        className="w-[6.75rem] flex-none border-r border-border bg-card pr-1 pl-3 text-small font-semibold text-ink focus:outline-none"
      >
        {COUNTRIES.map((c) => (
          <option key={c.code} value={c.code}>
            {c.flag} {c.dial} {c.code}
          </option>
        ))}
      </select>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid || undefined}
        placeholder="98765 43210"
        className="min-w-0 flex-1 bg-transparent px-3 text-body text-ink placeholder:text-ink-muted focus:outline-none"
      />
    </div>
  );
}
