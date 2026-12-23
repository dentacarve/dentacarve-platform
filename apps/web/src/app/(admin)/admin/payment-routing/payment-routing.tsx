'use client';
/**
 * Phase 4 (payments-messaging): payments.routing editor — ordered rules
 * (currency / country → provider; first match wins), default provider, bank
 * transfer fallback, and a live "which provider would INR / USD / EUR / GBP /
 * AED use right now, and why" preview of the draft (POST /v1/admin/payments/route-preview,
 * same decision as the customer pay sheet).
 */
import { type SettingValue } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import {
  SettingMeta,
  SettingSaveBar,
  issuesOf,
  useCanEditSetting,
  useGlobalSetting,
} from '@/components/admin/global-setting';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { api } from '@/lib/api/client';

type Routing = SettingValue<'payments.routing'>;
type Rule = Routing['rules'][number];
type RoutedProvider = Routing['defaultProvider'];

const PROVIDERS: { code: RoutedProvider; label: string }[] = [
  { code: 'RAZORPAY', label: 'Razorpay' },
  { code: 'STRIPE', label: 'Stripe' },
  { code: 'BANK_TRANSFER', label: 'Bank transfer' },
];
const PREVIEW_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
const COUNTRIES = [
  { code: '', label: 'Any / unknown country' },
  { code: 'IN', label: 'India (IN)' },
  { code: 'US', label: 'United States (US)' },
  { code: 'GB', label: 'United Kingdom (GB)' },
  { code: 'AE', label: 'UAE (AE)' },
  { code: 'DE', label: 'Germany (DE)' },
];
const NAME: Record<string, string> = {
  RAZORPAY: 'Razorpay',
  STRIPE: 'Stripe',
  BANK_TRANSFER: 'Bank transfer',
  TEST: 'Test provider',
};
const TONE: Record<string, BadgeTone> = {
  RAZORPAY: 'mint',
  STRIPE: 'dark',
  BANK_TRANSFER: 'outline',
  TEST: 'warning',
};

export function PaymentRouting() {
  const info = useGlobalSetting('payments.routing');
  if (info.q.isPending) return <LoadingBlock />;
  if (info.q.isError) return <ErrorState error={info.q.error} onRetry={() => info.q.refetch()} />;
  // Re-mount the editor when the saved value changes (after a save).
  return <Editor key={JSON.stringify(info.value)} info={info} />;
}

function Editor({ info }: { info: ReturnType<typeof useGlobalSetting<'payments.routing'>> }) {
  const canEdit = useCanEditSetting('payments.routing');
  const [v, setV] = useState<Routing>(info.value);
  const setRule = (i: number, patch: Partial<Rule>) =>
    setV((x) => ({
      ...x,
      rules: x.rules.map((r, k) => (k === i ? clean({ ...r, ...patch }) : r)),
    }));
  const move = (i: number, d: -1 | 1) =>
    setV((x) => {
      const rules = [...x.rules];
      const j = i + d;
      if (j < 0 || j >= rules.length) return x;
      [rules[i], rules[j]] = [rules[j]!, rules[i]!];
      return { ...x, rules };
    });
  const emptyRules = v.rules
    .map((r, i) =>
      !r.currency && !r.country
        ? `Rule ${i + 1}: set a currency or a country (an empty rule matches everything)`
        : null,
    )
    .filter((x): x is string => !!x);

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Finance"
        title="Payment routing"
        description="Which online provider takes a payment. Rules are checked top to bottom; the first match wins, otherwise the default applies."
      />
      <SettingMeta info={info} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Rules"
            description="Match on currency, on the customer organisation's country, or both."
            actions={
              canEdit ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setV((x) => ({
                      ...x,
                      rules: [...x.rules, { currency: 'USD', provider: 'STRIPE' }],
                    }))
                  }
                >
                  <Plus className="size-4" aria-hidden /> Add rule
                </Button>
              ) : null
            }
          />
          <fieldset disabled={!canEdit} className="min-w-0">
            {v.rules.length === 0 ? (
              <EmptyState title="No rules: every payment uses the default provider" />
            ) : (
              <ol className="flex flex-col gap-2">
                {v.rules.map((r, i) => (
                  <li
                    key={i}
                    className="grid grid-cols-[auto_1fr_1fr_1.2fr_auto] items-end gap-2 rounded-card border border-border bg-surface-raised p-3"
                    data-testid={`rule-${i}`}
                  >
                    <span className="pb-2.5 font-heading text-h-3 font-semibold text-ink-muted tabular-nums">
                      {i + 1}
                    </span>
                    <Field label="Currency" htmlFor={`r-cur-${i}`}>
                      <Input
                        id={`r-cur-${i}`}
                        className="font-mono uppercase"
                        placeholder="any"
                        maxLength={3}
                        value={r.currency ?? ''}
                        onChange={(e) =>
                          setRule(i, {
                            currency: e.target.value.toUpperCase().replace(/[^A-Z]/g, ''),
                          })
                        }
                      />
                    </Field>
                    <Field label="Country" htmlFor={`r-cty-${i}`}>
                      <Input
                        id={`r-cty-${i}`}
                        className="font-mono uppercase"
                        placeholder="any"
                        maxLength={2}
                        value={r.country ?? ''}
                        onChange={(e) =>
                          setRule(i, {
                            country: e.target.value.toUpperCase().replace(/[^A-Z]/g, ''),
                          })
                        }
                      />
                    </Field>
                    <Field label="Provider" htmlFor={`r-prov-${i}`}>
                      <Select
                        id={`r-prov-${i}`}
                        value={r.provider}
                        onChange={(e) => setRule(i, { provider: e.target.value as RoutedProvider })}
                      >
                        {PROVIDERS.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.label}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <div className="flex gap-0.5 pb-0.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Move rule ${i + 1} up`}
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp className="size-4" aria-hidden />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Move rule ${i + 1} down`}
                        disabled={i === v.rules.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown className="size-4" aria-hidden />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove rule ${i + 1}`}
                        onClick={() =>
                          setV((x) => ({ ...x, rules: x.rules.filter((_, k) => k !== i) }))
                        }
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Default provider" htmlFor="r-default" hint="Used when no rule matches.">
                <Select
                  id="r-default"
                  value={v.defaultProvider}
                  onChange={(e) =>
                    setV({ ...v, defaultProvider: e.target.value as RoutedProvider })
                  }
                >
                  {PROVIDERS.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <label className="flex items-center justify-between gap-4 self-center text-small">
                <span>
                  <span className="font-semibold">Fall back to bank transfer</span>
                  <span className="block text-caption text-ink-muted">
                    In production, when the routed provider has no keys or can’t charge the
                    currency.
                  </span>
                </span>
                <Switch
                  label="Fall back to bank transfer"
                  checked={v.fallbackToBankTransfer}
                  onCheckedChange={(x) => setV({ ...v, fallbackToBankTransfer: x })}
                />
              </label>
            </div>
          </fieldset>
          <SettingSaveBar
            settingKey="payments.routing"
            value={v}
            base={info.value}
            onDiscard={() => setV(info.value)}
            label="Save routing"
            extraErrors={emptyRules}
          />
        </Card>
        <Preview routing={v} />
      </div>
    </>
  );
}

/** Drop blank optional fields so the schema sees "any" rather than "". */
function clean(r: Rule): Rule {
  const out: Rule = { provider: r.provider };
  if (r.currency) out.currency = r.currency;
  if (r.country) out.country = r.country;
  return out;
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function Preview({ routing }: { routing: Routing }) {
  const [country, setCountry] = useState('IN');
  const draft = useDebounced(JSON.stringify(routing), 400);
  const valid = issuesOf('payments.routing', JSON.parse(draft)).length === 0;
  const q = useQuery({
    queryKey: ['admin', 'route-preview', country, draft],
    queryFn: () =>
      api.admin.paymentRoutePreview({
        currencies: PREVIEW_CURRENCIES,
        country: country || undefined,
        routing: JSON.parse(draft) as Routing,
      }),
    enabled: valid,
    placeholderData: (prev) => prev,
  });
  return (
    <Card>
      <CardHeader
        title="Right now"
        description="What a customer would get with the rules on the left (unsaved changes included), given the keys and payment methods on the API."
        actions={
          <Select
            aria-label="Customer country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="w-52"
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </Select>
        }
      />
      {!valid ? (
        <p className="text-small text-ink-muted">Fix the rules to see the preview.</p>
      ) : q.isPending ? (
        <LoadingBlock rows={5} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <>
          {q.data.forcedProvider ? (
            <p
              className="mb-3 rounded-card bg-warning-bg p-3 text-small text-warning"
              role="status"
            >
              PAYMENT_PROVIDER={q.data.forcedProvider.toLowerCase()} is set on the API: every
              payment uses {NAME[q.data.forcedProvider]} and these rules are ignored.
            </p>
          ) : !q.data.production ? (
            <p className="mb-3 text-caption text-ink-muted">
              Local / staging API: a provider without keys is simulated by the test provider. In
              production the bank-transfer fallback applies instead.
            </p>
          ) : null}
          <TableWrap>
            <Table>
              <THead>
                <Tr>
                  <Th>Currency</Th>
                  <Th>Customers pay with</Th>
                  <Th>Why</Th>
                </Tr>
              </THead>
              <tbody>
                {q.data.items.map((it) => (
                  <Tr key={it.currency} data-testid={`preview-${it.currency}`}>
                    <Td className="font-mono font-semibold">{it.currency}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={TONE[it.provider] ?? 'neutral'}>
                          {NAME[it.provider] ?? it.provider}
                        </Badge>
                        {it.simulated ? (
                          <Badge tone="outline">simulating {NAME[it.routedProvider]}</Badge>
                        ) : null}
                      </div>
                    </Td>
                    <Td className="text-small text-ink-muted">{it.reason}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        </>
      )}
    </Card>
  );
}
