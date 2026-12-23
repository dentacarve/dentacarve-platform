'use client';
/**
 * Phase 4 (payments-messaging): credits.topUpPacks editor — the credit packs
 * customers can buy (credits, a price per currency, label, active), whether
 * top-ups are on, and when bought credits expire. Prices are stored in minor
 * units and credits in centi-credits; the form edits them in plain units.
 */
import { minorDigits, type SettingValue } from '@dd/shared';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { SettingMeta, SettingSaveBar, useGlobalSetting } from '@/components/admin/global-setting';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { money } from '@/lib/format';

type Packs = SettingValue<'credits.topUpPacks'>;
type Pack = Packs['packs'][number];

const toMajor = (minor: number, cur: string) => String(minor / 10 ** minorDigits(cur));
const toMinor = (major: string, cur: string) => Math.round(Number(major) * 10 ** minorDigits(cur));

export function CreditPacks() {
  const info = useGlobalSetting('credits.topUpPacks');
  if (info.q.isPending) return <LoadingBlock />;
  if (info.q.isError) return <ErrorState error={info.q.error} onRetry={() => info.q.refetch()} />;
  return <Editor key={JSON.stringify(info.value)} info={info} />;
}

function Editor({ info }: { info: ReturnType<typeof useGlobalSetting<'credits.topUpPacks'>> }) {
  const [v, setV] = useState<Packs>(info.value);
  const setPack = (i: number, patch: Partial<Pack>) =>
    setV((x) => ({ ...x, packs: x.packs.map((p, k) => (k === i ? { ...p, ...patch } : p)) }));
  const move = (i: number, d: -1 | 1) =>
    setV((x) => {
      const packs = [...x.packs];
      const j = i + d;
      if (j < 0 || j >= packs.length) return x;
      [packs[i], packs[j]] = [packs[j]!, packs[i]!];
      return { ...x, packs };
    });
  const codes = v.packs.map((p) => p.code);
  const extra = [
    ...codes.filter((c, i) => codes.indexOf(c) !== i).map((c) => `Pack code ${c} is used twice`),
    ...v.packs
      .filter((p) => Object.keys(p.prices).length === 0)
      .map((p) => `${p.code || 'New pack'}: add at least one price`),
  ];

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Finance"
        title="Credit packs"
        description="Credits customers can buy on top of (or without) a plan. Paid through the routed provider; one credit ledger grant per payment."
      />
      <SettingMeta info={info} />
      <Card className="mb-6">
        <CardHeader title="Top-ups" />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex items-center justify-between gap-4 text-small">
            <span>
              <span className="font-semibold">Customers can buy credit packs</span>
              <span className="block text-caption text-ink-muted">
                Off hides the packs in the app and on the web.
              </span>
            </span>
            <Switch
              label="Top-ups enabled"
              checked={v.enabled}
              onCheckedChange={(x) => setV({ ...v, enabled: x })}
            />
          </label>
          <Field
            label="Bought credits expire after (days)"
            htmlFor="cp-expiry"
            hint="Leave blank: never expire."
          >
            <Input
              id="cp-expiry"
              type="number"
              min={1}
              value={v.expiryDays ?? ''}
              onChange={(e) =>
                setV({
                  ...v,
                  expiryDays: e.target.value === '' ? null : Math.trunc(Number(e.target.value)),
                })
              }
            />
          </Field>
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Packs"
          description="Shown to customers in this order. A pack without a price in the customer's currency isn't offered to them."
          actions={
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                setV((x) => ({
                  ...x,
                  packs: [
                    ...x.packs,
                    {
                      code: `PACK_${x.packs.length + 1}`,
                      name: '',
                      creditsCenti: 1000,
                      prices: { INR: 2_500_000, USD: 30_000 },
                      active: false,
                    },
                  ],
                }))
              }
            >
              <Plus className="size-4" aria-hidden /> Add pack
            </Button>
          }
        />
        {v.packs.length === 0 ? (
          <EmptyState title="No packs" />
        ) : (
          <ul className="flex flex-col gap-3">
            {v.packs.map((p, i) => (
              <li
                key={i}
                className="rounded-card border border-border bg-surface-raised p-4"
                data-testid={`pack-${i}`}
              >
                <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr_0.8fr_auto]">
                  <Field label="Code" htmlFor={`p-code-${i}`}>
                    <Input
                      id={`p-code-${i}`}
                      className="font-mono"
                      value={p.code}
                      onChange={(e) =>
                        setPack(i, {
                          code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''),
                        })
                      }
                    />
                  </Field>
                  <Field label="Label" htmlFor={`p-name-${i}`}>
                    <Input
                      id={`p-name-${i}`}
                      placeholder="e.g. 10 credits"
                      value={p.name}
                      onChange={(e) => setPack(i, { name: e.target.value })}
                    />
                  </Field>
                  <Field label="Credits" htmlFor={`p-cr-${i}`}>
                    <Input
                      id={`p-cr-${i}`}
                      type="number"
                      min={0.01}
                      step={0.01}
                      value={p.creditsCenti / 100}
                      onChange={(e) =>
                        setPack(i, { creditsCenti: Math.round(Number(e.target.value) * 100) })
                      }
                    />
                  </Field>
                  <div className="flex items-end gap-1 pb-0.5">
                    <label className="mr-2 flex items-center gap-2 pb-2 text-small">
                      Active
                      <Switch
                        label={`Pack ${p.code} active`}
                        checked={p.active}
                        onCheckedChange={(x) => setPack(i, { active: x })}
                      />
                    </label>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Move ${p.code} up`}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp className="size-4" aria-hidden />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Move ${p.code} down`}
                      disabled={i === v.packs.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown className="size-4" aria-hidden />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${p.code}`}
                      onClick={() =>
                        setV((x) => ({ ...x, packs: x.packs.filter((_, k) => k !== i) }))
                      }
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </div>
                <Prices pack={p} onChange={(prices) => setPack(i, { prices })} idx={i} />
              </li>
            ))}
          </ul>
        )}
        <SettingSaveBar
          settingKey="credits.topUpPacks"
          value={v}
          base={info.value}
          onDiscard={() => setV(info.value)}
          label="Save packs"
          extraErrors={extra}
        />
      </Card>
    </>
  );
}

function Prices({
  pack,
  onChange,
  idx,
}: {
  pack: Pack;
  onChange: (p: Pack['prices']) => void;
  idx: number;
}) {
  const [add, setAdd] = useState('');
  const entries = Object.entries(pack.prices);
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-caption font-semibold text-ink-muted uppercase">
        Price per currency
      </p>
      <div className="flex flex-wrap items-end gap-2">
        {entries.map(([cur, minor]) => (
          <div key={cur} className="flex items-end gap-1">
            <Field label={cur} htmlFor={`p-${idx}-${cur}`} hint={money(minor, cur)}>
              <Input
                id={`p-${idx}-${cur}`}
                type="number"
                min={0}
                step="any"
                className="w-32"
                value={toMajor(minor, cur)}
                onChange={(e) => onChange({ ...pack.prices, [cur]: toMinor(e.target.value, cur) })}
              />
            </Field>
            <Button
              size="sm"
              variant="ghost"
              className="mb-6"
              aria-label={`Remove ${cur} price`}
              onClick={() => {
                const next = { ...pack.prices };
                delete next[cur];
                onChange(next);
              }}
            >
              <X className="size-3.5" aria-hidden />
            </Button>
          </div>
        ))}
        <div className="mb-6 flex items-center gap-1">
          <Input
            aria-label="Add currency"
            placeholder="EUR"
            maxLength={3}
            className="w-20 font-mono uppercase"
            value={add}
            onChange={(e) => setAdd(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={add.length !== 3 || add in pack.prices}
            onClick={() => {
              onChange({ ...pack.prices, [add]: 10 ** minorDigits(add) });
              setAdd('');
            }}
          >
            Add price
          </Button>
        </div>
      </div>
    </div>
  );
}
