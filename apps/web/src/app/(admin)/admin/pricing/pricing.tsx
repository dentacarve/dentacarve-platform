'use client';
import type { PricingRuleDto, PricingRuleSetDto, QuoteLine } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Send } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useCatalog } from '@/components/domain/catalog';
import { PageHeader } from '@/components/shell/page-header';
import { useCan } from '@/components/shell/session-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { Segmented } from '@/components/ui/tabs';
import { admin } from '@/lib/api/adapter';
import { notify, useAction } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { date, money, moneyStep, titleCase, toMajor, toMinor } from '@/lib/format';

const TIERS = ['STANDARD', 'EXPRESS', 'RUSH'];
const TONE = { DRAFT: 'warning', PUBLISHED: 'success', ARCHIVED: 'neutral' } as const;
const isBase = (r: PricingRuleDto) =>
  r.kind === 'BASE' && !r.planCode && !r.countryCode && !r.organizationId;

export function Pricing() {
  const qc = useQueryClient();
  const canEdit = useCan('price.edit');
  const { caseTypes, tiers } = useCatalog();
  const sets = useQuery({ queryKey: ['rule-sets'], queryFn: admin.ruleSets });
  const list = useMemo(() => sets.data?.data ?? [], [sets.data]);
  const currencies = useMemo(() => [...new Set(list.map((s) => s.currency))], [list]);
  const [cur, setCur] = useState<string | null>(null);
  const currency = cur ?? currencies[0] ?? 'USD';
  const versions = list
    .filter((s) => s.currency === currency)
    .sort((a, b) => b.version - a.version);
  const live = versions.find((s) => s.status === 'PUBLISHED');
  const draft = versions.find((s) => s.status === 'DRAFT');
  const shown = draft ?? live;

  const shownQ = useQuery({
    queryKey: ['rule-set', shown?.id],
    queryFn: () => admin.ruleSet(shown!.id),
    enabled: !!shown,
  });
  const liveQ = useQuery({
    queryKey: ['rule-set', live?.id],
    queryFn: () => admin.ruleSet(live!.id),
    enabled: !!live && live.id !== shown?.id,
  });
  const serverRules = shownQ.data?.data.rules ?? [];
  const liveRules = (live?.id === shown?.id ? serverRules : liveQ.data?.data.rules) ?? [];
  const [edited, setEdited] = useState<{ id: string; rules: PricingRuleDto[] } | null>(null);
  const rules = edited && edited.id === shown?.id ? edited.rules : serverRules;
  const dirty = JSON.stringify(rules) !== JSON.stringify(serverRules);
  const [effective, setEffective] = useState<string | null>(null);
  const [publish, setPublish] = useState(false);
  const [newDraft, setNewDraft] = useState(false);
  const { run, busy } = useAction();

  const base = rules.filter(isBase);
  const mods = rules.filter((r) => !isBase(r));
  const codes = [...new Set(base.map((r) => r.caseTypeCode).filter(Boolean))] as string[];
  const name = (c: string) => caseTypes.find((t) => t.code === c)?.name ?? titleCase(c);
  const tierName = (t: string) => tiers.find((x) => x.code === t)?.name ?? titleCase(t);
  const find = (rs: PricingRuleDto[], c: string, t: string) =>
    rs.filter(isBase).find((r) => r.caseTypeCode === c && r.tierCode === t);
  const editable = canEdit && shown?.status === 'DRAFT';
  const setPrice = (r: PricingRuleDto, major: string) =>
    shown &&
    setEdited({
      id: shown.id,
      rules: rules.map((x) =>
        x.id === r.id
          ? { ...x, unitAmountMinor: major === '' ? null : toMinor(major, currency) }
          : x,
      ),
    });
  const changes =
    draft && live
      ? base.filter(
          (r) =>
            find(liveRules, r.caseTypeCode!, r.tierCode!)?.unitAmountMinor !== r.unitAmountMinor,
        ).length
      : 0;

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Configuration"
        title="Pricing engine"
        actions={
          <>
            {live ? <Badge tone="success">v{live.version} live</Badge> : null}
            {draft ? <Badge tone="warning">v{draft.version} draft</Badge> : null}
            {!draft && canEdit ? (
              <Button variant="secondary" onClick={() => setNewDraft(true)}>
                <Copy className="size-4" aria-hidden /> New draft
              </Button>
            ) : null}
          </>
        }
      />
      {sets.isPending ? (
        <LoadingBlock rows={10} />
      ) : sets.isError ? (
        <ErrorState error={sets.error} onRetry={() => sets.refetch()} />
      ) : list.length === 0 || !shown ? (
        <EmptyState
          title="No price lists yet"
          action={
            canEdit ? <Button onClick={() => setNewDraft(true)}>Create a draft</Button> : undefined
          }
        />
      ) : (
        <>
          <Card className="relative mb-6">
            <CardHeader
              title="Case type catalogue"
              description={`${shown.code} v${shown.version} ${shown.status.toLowerCase()} · ${currency} · explicit prices per currency, no live FX.${draft && live ? ' Amber cells changed since the live version.' : ''}`}
              actions={
                <>
                  <StubBadge show={sets.data?.source === 'stub'} />
                  {currencies.length > 1 ? (
                    <Segmented
                      label="Currency"
                      value={currency}
                      onChange={setCur}
                      options={currencies.map((c) => ({ value: c, label: c }))}
                    />
                  ) : null}
                </>
              }
            />
            {shownQ.isPending ? (
              <LoadingBlock />
            ) : shownQ.isError ? (
              <ErrorState error={shownQ.error} onRetry={() => shownQ.refetch()} />
            ) : codes.length === 0 ? (
              <EmptyState title="No base prices in this version" />
            ) : (
              <TableWrap>
                <Table>
                  <THead>
                    <tr>
                      <Th>Case type</Th>
                      <Th>Basis</Th>
                      {TIERS.map((t) => (
                        <Th key={t} className="text-right">
                          {tierName(t)}
                        </Th>
                      ))}
                    </tr>
                  </THead>
                  <tbody>
                    {codes.map((c) => (
                      <Tr key={c}>
                        <Td className="font-semibold">{name(c)}</Td>
                        <Td className="text-small">
                          {titleCase(
                            base.find((r) => r.caseTypeCode === c)?.basis ?? 'PER_UNIT',
                          ).toLowerCase()}
                        </Td>
                        {TIERS.map((t) => {
                          const r = find(rules, c, t);
                          const was = draft && live ? find(liveRules, c, t) : undefined;
                          const changed = !!r && !!was && was.unitAmountMinor !== r.unitAmountMinor;
                          return (
                            <Td key={t} className="text-right tabular-nums">
                              {!r ? (
                                <span className="text-ink-muted">Off</span>
                              ) : editable ? (
                                <div
                                  className={cn(
                                    'ml-auto inline-flex flex-col items-end rounded-md px-1 py-0.5',
                                    changed && 'bg-warning-bg',
                                  )}
                                >
                                  <Input
                                    type="number"
                                    min={0}
                                    step={moneyStep(currency)}
                                    aria-label={`${name(c)} ${t} price in ${currency}`}
                                    className="h-9 w-28 text-right"
                                    value={
                                      r.unitAmountMinor === null
                                        ? ''
                                        : toMajor(r.unitAmountMinor ?? 0, currency)
                                    }
                                    onChange={(e) => setPrice(r, e.target.value)}
                                  />
                                  {changed ? (
                                    <span className="text-caption text-warning">
                                      live: {money(was!.unitAmountMinor, currency)}
                                    </span>
                                  ) : null}
                                </div>
                              ) : (
                                money(r.unitAmountMinor, currency)
                              )}
                            </Td>
                          );
                        })}
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            )}
            {mods.length ? (
              <>
                <p className="mt-5 mb-2 text-label font-semibold">Modifiers and overrides</p>
                <ul className="flex flex-col gap-2">
                  {mods.map((m) => (
                    <li
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-raised px-3 py-2 text-small"
                    >
                      <span>
                        <span className="font-semibold">{m.label ?? m.code ?? 'Rule'}</span>
                        <span className="text-ink-muted">
                          {' '}
                          {[
                            m.caseTypeCode,
                            m.tierCode,
                            m.planCode && `plan ${m.planCode}`,
                            m.countryCode,
                            m.minUnits && `${m.minUnits}+ units`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                      <Badge tone="outline">
                        {m.adjustmentBps != null
                          ? `${m.adjustmentBps > 0 ? '+' : ''}${m.adjustmentBps / 100}%`
                          : m.adjustmentMinor != null
                            ? money(m.adjustmentMinor, currency)
                            : money(m.unitAmountMinor, currency)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </Card>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader
                title="Rule versions"
                description="Old orders keep their price snapshot."
              />
              <ul className="flex flex-col divide-y divide-border">
                {versions.map((v) => (
                  <li key={v.id} className="flex items-center gap-4 py-3">
                    <span className="font-heading text-h-3 font-bold">v{v.version}</span>
                    <div className="min-w-0 flex-1">
                      <Badge tone={TONE[v.status]}>
                        {v.status === 'PUBLISHED' ? 'Live' : titleCase(v.status)}
                      </Badge>
                      <p className="mt-1 text-caption text-ink-muted">
                        {v.status === 'DRAFT'
                          ? `${changes} price change${changes === 1 ? '' : 's'} · `
                          : ''}
                        from {date(v.effectiveFrom)} · {v.ruleCount} rules
                        {v.notes ? ` · ${v.notes}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              {draft && canEdit ? (
                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <Field label="Effective from" htmlFor="pr-eff" className="min-w-48 flex-1">
                    <Input
                      id="pr-eff"
                      type="date"
                      value={effective ?? draft.effectiveFrom.slice(0, 10)}
                      onChange={(e) => setEffective(e.target.value)}
                    />
                  </Field>
                  <Button
                    variant="secondary"
                    disabled={!dirty && !effective}
                    loading={busy === 'save'}
                    onClick={() =>
                      run(
                        'save',
                        () =>
                          admin.updateDraft(draft.id, {
                            rules: dirty ? rules : undefined,
                            effectiveFrom: effective
                              ? new Date(effective).toISOString()
                              : undefined,
                          }),
                        { success: 'Draft saved', invalidate: [['rule-set'], ['rule-sets']] },
                      ).then((saved) => {
                        // A failed save keeps the typed prices.
                        if (saved === undefined) return;
                        setEdited(null);
                        setEffective(null);
                      })
                    }
                  >
                    Save draft
                  </Button>
                  <Button onClick={() => setPublish(true)} disabled={dirty || !!effective}>
                    <Send className="size-4" aria-hidden /> Publish v{draft.version}
                  </Button>
                </div>
              ) : null}
            </Card>
            <Preview set={shown} />
          </div>
        </>
      )}

      <ConfirmDialog
        open={publish}
        onOpenChange={setPublish}
        title={`Publish ${draft?.code} v${draft?.version}`}
        description={`New quotes use these prices from ${date(draft?.effectiveFrom)}. Existing quotes and cases keep their price snapshot.`}
        confirmLabel="Publish"
        onConfirm={async (reason) => {
          notify(await admin.publishRuleSet(draft!.id, reason), 'Price list published');
          await qc.invalidateQueries({ queryKey: ['rule-sets'] });
        }}
      />
      <NewDraftDialog open={newDraft} onOpenChange={setNewDraft} sets={list} />
    </>
  );
}

function Preview({ set }: { set: PricingRuleSetDto }) {
  const { caseTypes, tiers } = useCatalog();
  const orgs = useQuery({ queryKey: ['admin-orgs', ''], queryFn: () => admin.orgs() });
  const [ct, setCt] = useState('CROWN');
  const [tier, setTier] = useState('STANDARD');
  const [units, setUnits] = useState(1);
  const [org, setOrg] = useState('');
  const input = useMemo(
    () => ({ caseTypeCode: ct, tierCode: tier, units, organizationId: org || undefined }),
    [ct, tier, units, org],
  );
  const q = useQuery({
    queryKey: ['price-preview', set.id, input],
    queryFn: () => admin.previewPrice(set.id, input),
    retry: false,
  });
  const p = q.data?.data;
  const lines = ((p?.snapshot as { lines?: QuoteLine[] } | undefined)?.lines ?? []) as QuoteLine[];
  const delta = p && p.publishedTotalMinor != null ? p.totalMinor - p.publishedTotalMinor : null;
  return (
    <Card>
      <CardHeader
        title="Price preview"
        description={`Same engine as checkout · ${set.code} v${set.version}`}
        actions={<StubBadge show={q.data?.source === 'stub'} />}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Organisation" htmlFor="pv-org">
          <Select id="pv-org" value={org} onChange={(e) => setOrg(e.target.value)}>
            <option value="">Any customer (list price)</option>
            {(orgs.data?.data ?? [])
              .filter((o) => !o.isInternal)
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.displayName}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Case type" htmlFor="pv-ct">
          <Select id="pv-ct" value={ct} onChange={(e) => setCt(e.target.value)}>
            {caseTypes.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Units" htmlFor="pv-units">
          <Input
            id="pv-units"
            type="number"
            min={1}
            value={units}
            onChange={(e) => setUnits(Math.max(1, Number(e.target.value) || 1))}
          />
        </Field>
        <Field label="Tier" htmlFor="pv-tier">
          <Select id="pv-tier" value={tier} onChange={(e) => setTier(e.target.value)}>
            {tiers.map((t) => (
              <option key={t.code} value={t.code}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="mt-4">
        {q.isPending ? (
          <LoadingBlock rows={2} />
        ) : q.isError ? (
          <p className="rounded-md bg-warning-bg px-3 py-2 text-small text-warning">
            No price: {(q.error as Error).message}
          </p>
        ) : p ? (
          <>
            {lines.length ? (
              <dl className="divide-y divide-border text-small">
                {lines.map((l, i) => (
                  <div key={i} className="flex justify-between gap-3 py-2">
                    <dt>
                      {l.label}
                      {l.kind === 'BASE'
                        ? ` · ${l.quantity} × ${money(l.unitAmountMinor, p.currency)}`
                        : ''}
                    </dt>
                    <dd className="tabular-nums">{money(l.amountMinor, p.currency)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <div className="mt-3 flex items-center justify-between rounded-card bg-dark-card px-4 py-3 text-on-dark">
              <span className="text-small text-on-dark-muted">
                Customer pays
                {delta !== null ? (
                  <span className="block text-caption">
                    {delta === 0
                      ? 'Same as the live price'
                      : `${delta > 0 ? '+' : '−'}${money(Math.abs(delta), p.currency)} vs live`}
                  </span>
                ) : null}
              </span>
              <span className="font-heading text-h-2 font-bold">
                {money(p.totalMinor, p.currency)}
              </span>
            </div>
          </>
        ) : null}
      </div>
    </Card>
  );
}

function NewDraftDialog({
  open,
  onOpenChange,
  sets,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  sets: PricingRuleSetDto[];
}) {
  const qc = useQueryClient();
  const codes = [...new Map(sets.map((s) => [s.code, s.currency])).entries()];
  const [code, setCode] = useState(codes[0]?.[0] ?? 'USD-DEFAULT');
  const [from, setFrom] = useState(() =>
    new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
  );
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="New price-list draft"
      description="Copies the latest version of the list. Nothing changes for customers until you publish."
      confirmLabel="Create draft"
      reasonLabel="What is changing? (saved as the draft note and in the audit log)"
      onConfirm={async (reason) => {
        const cur = codes.find(([c]) => c === code)?.[1] ?? 'USD';
        notify(
          await admin.createDraft(code, cur, new Date(from).toISOString(), reason),
          'Draft created',
        );
        await qc.invalidateQueries({ queryKey: ['rule-sets'] });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Price list" htmlFor="nd-code">
          <Select id="nd-code" value={code} onChange={(e) => setCode(e.target.value)}>
            {codes.map(([c, cur]) => (
              <option key={c} value={c}>
                {c} ({cur})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Effective from" htmlFor="nd-from">
          <Input id="nd-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
      </div>
    </ConfirmDialog>
  );
}
