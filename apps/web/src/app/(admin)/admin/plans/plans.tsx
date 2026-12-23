'use client';
import {
  PLAN_PERIODS,
  planDraftIssues,
  planOfferSummary,
  planPeriodLabel,
  UpsertPlanRequestSchema,
  type PlanDto,
  type UpsertPlanRequest,
} from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Coins, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { TranslationsEditor } from '@/components/admin/translations-editor';
import { BandNotice, PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select } from '@/components/ui/field';
import { ListInput } from '@/components/ui/list-input';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { credits, money, moneyStep, toMajor, toMinor } from '@/lib/format';

type Draft = UpsertPlanRequest;
/** Currencies offered in the "add a price" picker (any ISO code works server-side). */
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD'];
const pct = (bps: number | null | undefined) => (bps ?? 0) / 100;
const toDraft = (p: PlanDto): Draft => ({
  code: p.code,
  name: p.name,
  period: p.period as Draft['period'],
  currency: p.currency,
  priceMinor: p.priceMinor,
  prices: p.prices,
  includedCreditsCenti: p.includedCreditsCenti,
  overageUnitMinor: p.overageUnitMinor,
  perCaseDiscountBps: p.perCaseDiscountBps,
  rolloverPeriods: p.rolloverPeriods,
  rolloverMaxCenti: p.rolloverMaxCenti,
  defaultTierCode: p.defaultTierCode,
  includedTierCodes: p.includedTierCodes,
  includedRushUpgrades: p.includedRushUpgrades,
  eligibleCaseTypeCodes: p.eligibleCaseTypeCodes,
  perks: p.perks,
  visibility: p.visibility as Draft['visibility'],
  organizationId: p.organizationId,
  active: p.active,
  sortOrder: p.sortOrder,
  translations: p.translations ?? {},
});

export function Plans() {
  const qc = useQueryClient();
  const plans = useQuery({ queryKey: ['admin-plans'], queryFn: admin.plans });
  const caseTypes = useQuery({ queryKey: ['admin-case-types'], queryFn: admin.caseTypes });
  const orgs = useQuery({ queryKey: ['admin-orgs', ''], queryFn: () => admin.orgs() });
  const [edit, setEdit] = useState<{ code: string | null; d: Draft } | null>(null);
  const [adjust, setAdjust] = useState(false);
  const [adj, setAdj] = useState({ orgId: '', credits: '', bonus: false, expires: '' });
  const d = edit?.d;
  const p = (x: Partial<Draft>) => setEdit((e) => (e ? { ...e, d: { ...e.d, ...x } } : e));

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Configuration"
        title="Plans & credits"
        actions={
          <>
            <Button variant="secondary" onClick={() => setAdjust(true)}>
              <Coins className="size-4" aria-hidden /> Adjust credits
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                setEdit({
                  code: null,
                  d: {
                    name: '',
                    period: 'MONTH',
                    currency: 'INR',
                    priceMinor: 0,
                    prices: {},
                    includedCreditsCenti: 0,
                    perCaseDiscountBps: 1000,
                    visibility: 'PUBLIC',
                    active: true,
                    perks: [],
                  },
                })
              }
            >
              <Plus className="size-4" aria-hidden /> New plan
            </Button>
          </>
        }
      />
      <BandNotice>
        Plans are memberships for clinics, labs and doctors: a % off every case, prepaid credits, or
        both, for 1, 6 or 12 months. Price changes apply to existing subscribers from their next
        period.
      </BandNotice>
      {plans.isPending ? (
        <LoadingBlock rows={6} />
      ) : plans.isError ? (
        <ErrorState error={plans.error} onRetry={() => plans.refetch()} />
      ) : plans.data.data.length === 0 ? (
        <EmptyState title="No plans yet" />
      ) : (
        <div className="relative mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.data.data.map((pl, i) => (
            <article
              key={pl.id}
              className={cn(
                'flex flex-col gap-3 rounded-card-lg p-5 shadow-card',
                i === 1 ? 'bg-dark-card text-on-dark' : 'bg-surface',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-heading text-h-3 font-bold">{pl.name}</p>
                  <p
                    className={cn(
                      'font-mono text-caption',
                      i === 1 ? 'text-on-dark-muted' : 'text-ink-muted',
                    )}
                  >
                    {pl.code} v{pl.version}
                  </p>
                </div>
                <div className="flex gap-1">
                  {pl.visibility === 'PRIVATE' ? <Badge tone="outline">Private</Badge> : null}
                  {!pl.active ? <Badge tone="neutral">Inactive</Badge> : null}
                  {i === 0 ? <StubBadge show={plans.data.source === 'stub'} /> : null}
                </div>
              </div>
              <p className="font-heading text-h-2 font-bold">
                {money(pl.priceMinor, pl.currency)}
                <span
                  className={cn(
                    'text-small font-normal',
                    i === 1 ? 'text-on-dark-muted' : 'text-ink-muted',
                  )}
                >
                  {' '}
                  / {planPeriodLabel(pl.period)}
                </span>
              </p>
              <ul
                className={cn(
                  'flex flex-col gap-1 text-small',
                  i === 1 ? 'text-on-dark-muted' : 'text-ink-muted',
                )}
              >
                {pl.perCaseDiscountBps ? (
                  <li>{pct(pl.perCaseDiscountBps)}% off every case</li>
                ) : null}
                <li>
                  {pl.includedCreditsCenti
                    ? `${credits(pl.includedCreditsCenti)} credits included`
                    : 'No credits (discount membership)'}
                </li>
                {Object.keys(pl.prices).length > 1 ? (
                  <li>
                    {Object.entries(pl.prices)
                      .map(([c, v]) => money(v, c))
                      .join(' · ')}
                  </li>
                ) : null}
                <li>
                  Overage{' '}
                  {pl.overageUnitMinor != null
                    ? `${money(pl.overageUnitMinor, pl.currency)} / credit`
                    : 'not allowed'}
                </li>
                <li>Rollover {pl.rolloverPeriods ? `${pl.rolloverPeriods} period(s)` : 'none'}</li>
                {pl.perks.map((x) => (
                  <li key={x}>· {x}</li>
                ))}
              </ul>
              <Button
                variant={i === 1 ? 'primary' : 'secondary'}
                size="sm"
                className="mt-auto self-start"
                onClick={() => setEdit({ code: pl.code, d: toDraft(pl) })}
              >
                Edit plan
              </Button>
            </article>
          ))}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Credit weights"
            description="Credits used per unit of each case type. Edit under Case types."
          />
          {caseTypes.isPending ? (
            <LoadingBlock rows={4} />
          ) : caseTypes.isError ? (
            <ErrorState error={caseTypes.error} />
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <Th>Case type</Th>
                    <Th className="text-right">Credits per unit</Th>
                  </tr>
                </THead>
                <tbody>
                  {caseTypes.data.data.map((c) => (
                    <Tr key={c.code}>
                      <Td>{c.name}</Td>
                      <Td className="text-right tabular-nums">{credits(c.creditWeightCenti)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </Card>
        <Card>
          <CardHeader
            title="Subscribers & balances"
            description="Credit balance per customer."
            actions={<StubBadge show={orgs.data?.source === 'stub'} />}
          />
          {orgs.isPending ? (
            <LoadingBlock rows={4} />
          ) : orgs.isError ? (
            <ErrorState error={orgs.error} />
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <Th>Customer</Th>
                    <Th>Plan</Th>
                    <Th className="text-right">Credits</Th>
                  </tr>
                </THead>
                <tbody>
                  {orgs.data.data.map((o) => (
                    <Tr key={o.id}>
                      <Td>{o.displayName}</Td>
                      <Td>{o.planCode ?? <span className="text-ink-muted">Pay per case</span>}</Td>
                      <Td className="text-right tabular-nums">
                        {o.creditsBalanceCenti == null ? '—' : credits(o.creditsBalanceCenti)}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title={edit?.code ? `Edit ${d?.name}` : 'New plan'}
        description="Saving creates a new plan version. Current subscribers stay on their version until renewal."
        confirmLabel="Save plan"
        onConfirm={async (reason) => {
          const problems = d ? planDraftIssues({ ...d, prices: d.prices ?? {} }) : [];
          if (problems.length) throw new Error(problems.join(' '));
          const r = UpsertPlanRequestSchema.safeParse(d);
          if (!r.success)
            throw new Error(
              r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
            );
          notify(await admin.savePlan(edit!.code, d!, reason), 'Plan saved');
          await qc.invalidateQueries({ queryKey: ['admin-plans'] });
        }}
      >
        {d ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" htmlFor="p-name">
              <Input id="p-name" value={d.name} onChange={(e) => p({ name: e.target.value })} />
            </Field>
            <Field label="Code" htmlFor="p-code">
              <Input
                id="p-code"
                className="font-mono"
                disabled={!!edit?.code}
                value={d.code ?? ''}
                onChange={(e) =>
                  p({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })
                }
              />
            </Field>
            <Field label="Duration" htmlFor="p-period">
              <Select
                id="p-period"
                value={d.period}
                onChange={(e) => p({ period: e.target.value as Draft['period'] })}
              >
                {PLAN_PERIODS.map((x) => (
                  <option key={x} value={x}>
                    {planPeriodLabel(x)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Discount on every case (%)"
              htmlFor="p-disc"
              hint="Taken off the case price for members. 0 = none."
            >
              <Input
                id="p-disc"
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={pct(d.perCaseDiscountBps)}
                onChange={(e) =>
                  p({
                    perCaseDiscountBps:
                      e.target.value === '' ? null : Math.round(Number(e.target.value) * 100),
                  })
                }
              />
            </Field>
            <PriceEditor d={d} onChange={p} />
            <Field label="Credits included" htmlFor="p-cred" hint="0 = pure discount membership">
              <Input
                id="p-cred"
                type="number"
                min={0}
                value={d.includedCreditsCenti / 100}
                onChange={(e) =>
                  p({ includedCreditsCenti: Math.round(Number(e.target.value) * 100) })
                }
              />
            </Field>
            <Field label="Overage per credit" htmlFor="p-over" hint="Empty = no overage">
              <Input
                id="p-over"
                type="number"
                min={0}
                step={moneyStep(d.currency)}
                value={d.overageUnitMinor == null ? '' : toMajor(d.overageUnitMinor, d.currency)}
                onChange={(e) =>
                  p({
                    overageUnitMinor:
                      e.target.value === '' ? null : toMinor(e.target.value, d.currency),
                  })
                }
              />
            </Field>
            <Field label="Rollover periods" htmlFor="p-roll">
              <Input
                id="p-roll"
                type="number"
                min={0}
                max={12}
                value={d.rolloverPeriods ?? 0}
                onChange={(e) => p({ rolloverPeriods: Number(e.target.value) })}
              />
            </Field>
            <Field label="Perks" htmlFor="p-perks" hint="One per line" className="sm:col-span-2">
              <ListInput
                id="p-perks"
                lines
                value={d.perks ?? []}
                onChange={(perks) => p({ perks })}
              />
            </Field>
            <div className="sm:col-span-2">
              <TranslationsEditor
                idPrefix="p-tr"
                fields={[
                  { key: 'name', label: 'Name', english: d.name },
                  {
                    key: 'perks',
                    label: 'Perks (one per line)',
                    english: (d.perks ?? []).join('\n'),
                    multiline: true,
                  },
                ]}
                value={d.translations}
                onChange={(translations) => p({ translations })}
              />
            </div>
            <Checkbox
              label="Private (offered to one customer)"
              checked={d.visibility === 'PRIVATE'}
              onChange={(e) => p({ visibility: e.target.checked ? 'PRIVATE' : 'PUBLIC' })}
            />
            <Checkbox
              label="Active"
              checked={d.active !== false}
              onChange={(e) => p({ active: e.target.checked })}
            />
            <PlanPreview d={d} />
          </div>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={adjust}
        onOpenChange={setAdjust}
        title="Adjust a customer's credits"
        description="Positive adds credits, negative removes them. Written to the credit ledger."
        confirmLabel="Apply"
        onConfirm={async (reason) => {
          const amountCenti = Math.round(Number(adj.credits) * 100);
          if (!adj.orgId) throw new Error('Pick a customer.');
          if (!amountCenti) throw new Error('Enter a non-zero amount.');
          const r = await admin.adjustCredits(adj.orgId, {
            amountCenti,
            reason,
            isBonus: adj.bonus,
            expiresAt: adj.expires ? new Date(`${adj.expires}T23:59:59`) : undefined,
            idempotencyKey: crypto.randomUUID(),
          });
          notify(r, 'Credits adjusted');
          setAdj({ orgId: '', credits: '', bonus: false, expires: '' });
          await qc.invalidateQueries({ queryKey: ['admin-orgs'] });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Customer" htmlFor="a-org" className="sm:col-span-2">
            <Select
              id="a-org"
              value={adj.orgId}
              onChange={(e) => setAdj({ ...adj, orgId: e.target.value })}
            >
              <option value="">Choose…</option>
              {(orgs.data?.data ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.displayName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Credits (+/−)" htmlFor="a-cred">
            <Input
              id="a-cred"
              type="number"
              step="0.25"
              value={adj.credits}
              onChange={(e) => setAdj({ ...adj, credits: e.target.value })}
            />
          </Field>
          <Field label="Expires" htmlFor="a-exp" hint="Optional">
            <Input
              id="a-exp"
              type="date"
              value={adj.expires}
              onChange={(e) => setAdj({ ...adj, expires: e.target.value })}
            />
          </Field>
          <Checkbox
            label="Bonus credits (not paid for)"
            checked={adj.bonus}
            onChange={(e) => setAdj({ ...adj, bonus: e.target.checked })}
          />
        </div>
      </ConfirmDialog>
    </>
  );
}

/** Primary price + extra prices per currency (Plan.prices). */
function PriceEditor({ d, onChange }: { d: Draft; onChange: (x: Partial<Draft>) => void }) {
  const others = Object.entries(d.prices ?? {}).filter(([c]) => c !== d.currency);
  const free = CURRENCIES.filter((c) => c !== d.currency && !(c in (d.prices ?? {})));
  const setOther = (c: string, v: number | null) => {
    const next = { ...(d.prices ?? {}) };
    if (v === null) delete next[c];
    else next[c] = v;
    onChange({ prices: next });
  };
  return (
    <div className="flex flex-col gap-2 sm:col-span-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Primary currency" htmlFor="p-cur">
          <Select
            id="p-cur"
            value={d.currency}
            onChange={(e) => {
              const cur = e.target.value;
              const next = { ...(d.prices ?? {}) };
              const carried = next[cur];
              delete next[cur];
              next[d.currency] = d.priceMinor;
              onChange({ currency: cur, priceMinor: carried ?? 0, prices: next });
            }}
          >
            {[d.currency, ...CURRENCIES.filter((c) => c !== d.currency)].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label={`Price (${d.currency})`} htmlFor="p-price">
          <Input
            id="p-price"
            type="number"
            min={0}
            step={moneyStep(d.currency)}
            value={toMajor(d.priceMinor, d.currency)}
            onChange={(e) => onChange({ priceMinor: toMinor(e.target.value, d.currency) })}
          />
        </Field>
        {others.map(([c, v]) => (
          <Field key={c} label={`Price (${c})`} htmlFor={`p-price-${c}`}>
            <div className="flex items-center gap-2">
              <Input
                id={`p-price-${c}`}
                type="number"
                min={0}
                step={moneyStep(c)}
                value={toMajor(v, c)}
                onChange={(e) => setOther(c, toMinor(e.target.value, c))}
              />
              <Button
                variant="ghost"
                size="iconSm"
                aria-label={`Remove ${c} price`}
                onClick={() => setOther(c, null)}
              >
                <X className="size-4" aria-hidden />
              </Button>
            </div>
          </Field>
        ))}
      </div>
      {free.length ? (
        <div className="flex flex-wrap items-center gap-2 text-small text-ink-muted">
          <span>Sell in another currency:</span>
          {free.map((c) => (
            <Button key={c} variant="secondary" size="sm" onClick={() => setOther(c, 0)}>
              <Plus className="size-3" aria-hidden /> {c}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Live summary + validation, e.g. "10% off every case for 1 month — ₹999.00". */
function PlanPreview({ d }: { d: Draft }) {
  const issues = planDraftIssues({ ...d, prices: d.prices ?? {} });
  const prices = [
    money(d.priceMinor, d.currency),
    ...Object.entries(d.prices ?? {})
      .filter(([c]) => c !== d.currency)
      .map(([c, v]) => money(v, c)),
  ].join(' / ');
  return (
    <div className="rounded-card bg-surface-raised p-3 text-small sm:col-span-2">
      <p className="font-semibold">Preview</p>
      <p>
        {planOfferSummary({
          period: d.period,
          perCaseDiscountBps: d.perCaseDiscountBps ?? null,
          includedCreditsCenti: d.includedCreditsCenti,
          priceText: prices,
        })}
      </p>
      {issues.length ? (
        <ul className="mt-1 text-danger">
          {issues.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
