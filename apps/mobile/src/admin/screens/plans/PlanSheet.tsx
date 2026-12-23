import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  minorDigits,
  PLAN_PERIODS,
  planDraftIssues,
  type PlanDto,
  planOfferSummary,
  planPeriodLabel,
  type UpsertPlanRequest,
  UpsertPlanRequestSchema,
} from '@dd/shared';
import { X } from 'lucide-react-native';
import { IconButton, Text, TextField } from '../../../components/ui';
import { color, radius, spacing } from '../../../theme';
import { money } from '../../format';
import { ConfirmSheet, MultiSelect, Note, SelectField, SwitchRow, useAction } from '../../kit';
import { adminApi } from '../../session';
import { LinesField, NumberField } from '../formparts/fields';
import { TranslationsEditor } from '../formparts/translations';

export type Draft = UpsertPlanRequest;
export const PLANS_KEY = ['admin', 'plans'];
/** Offered when adding a price; the API takes any currency code. */
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD'];

export const NEW_PLAN: Draft = {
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
};

/** Every field goes back on save, also the ones this form does not show. */
export const toDraft = (p: PlanDto): Draft => ({
  code: p.code,
  name: p.name,
  period: p.period,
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
  visibility: p.visibility,
  organizationId: p.organizationId,
  active: p.active,
  sortOrder: p.sortOrder,
  translations: p.translations ?? {},
});

/** Prices use the currency's own decimals (JPY has none, KWD three). */
const per = (currency: string) => 10 ** minorDigits(currency);
const minor = (v: number | null, currency: string) =>
  v === null ? NaN : Math.round(v * per(currency));
const hundredths = (v: number | null) => (v === null ? NaN : Math.round(v * 100));

function issues(d: Draft, isNew: boolean): string[] {
  const out = planDraftIssues({ ...d, prices: d.prices ?? {} });
  if (isNew && !/^[A-Z][A-Z0-9_]{1,40}$/.test(d.code ?? ''))
    out.push('Give the plan a code: 2 or more capital letters, starting with a letter.');
  const numbers = [d.priceMinor, d.includedCreditsCenti, d.rolloverPeriods ?? 0];
  if (numbers.some((n) => !Number.isFinite(n))) out.push('Fill in every number (0 is fine).');
  if ((d.rolloverPeriods ?? 0) > 12) out.push('Rollover can be 12 periods at most.');
  return out;
}

export function PlanSheet({
  code,
  initial,
  open,
  onClose,
}: {
  /** null = a new plan. */
  code: string | null;
  initial: Draft;
  open: boolean;
  onClose: () => void;
}) {
  const { run } = useAction();
  const [d, setD] = useState(initial);
  const p = (x: Partial<Draft>) => setD((v) => ({ ...v, ...x }));
  const problems = issues(d, !code);
  return (
    <ConfirmSheet
      open={open}
      onClose={onClose}
      title={code ? `Edit ${initial.name}` : 'New plan'}
      description="Saving creates a new plan version. Current subscribers stay on their version until renewal."
      confirmLabel="Save plan"
      disabled={problems.length > 0}
      onConfirm={async (reason) => {
        const r = UpsertPlanRequestSchema.safeParse(d);
        if (!r.success)
          throw new Error(
            r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
          );
        await run(
          'save',
          () =>
            adminApi().http.request<PlanDto>(
              code ? 'PUT' : 'POST',
              code ? `/v1/admin/plans/${encodeURIComponent(code)}` : '/v1/admin/plans',
              { body: { ...d, reason } },
            ),
          { success: 'Plan saved', invalidate: [PLANS_KEY], rethrow: true },
        );
      }}
    >
      <TextField label="Name" value={d.name} maxLength={120} onChangeText={(name) => p({ name })} />
      <TextField
        label="Code"
        value={d.code ?? ''}
        editable={!code}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={41}
        onChangeText={(t) => p({ code: t.toUpperCase().replace(/[^A-Z0-9_]/g, '') })}
      />
      <SelectField
        label="Duration"
        value={d.period}
        onChange={(period) => p({ period })}
        options={PLAN_PERIODS.map((x) => ({ value: x, label: planPeriodLabel(x) }))}
      />
      <NumberField
        label="Discount on every case (%)"
        hint="Taken off the case price for members. 0 = none."
        decimals={2}
        value={d.perCaseDiscountBps == null ? null : d.perCaseDiscountBps / 100}
        onChange={(v) => p({ perCaseDiscountBps: v === null ? null : minor(v, d.currency) })}
      />
      <Prices d={d} onChange={p} />
      <NumberField
        label="Credits included"
        hint="0 = pure discount membership"
        decimals={2}
        value={d.includedCreditsCenti / 100}
        onChange={(v) => p({ includedCreditsCenti: hundredths(v) })}
      />
      <NumberField
        label={`Overage per credit (${d.currency})`}
        hint="Empty = no overage"
        decimals={2}
        value={d.overageUnitMinor == null ? null : d.overageUnitMinor / per(d.currency)}
        onChange={(v) => p({ overageUnitMinor: v === null ? null : minor(v, d.currency) })}
      />
      <NumberField
        label="Rollover periods"
        hint="0 to 12"
        value={d.rolloverPeriods ?? 0}
        onChange={(v) => p({ rolloverPeriods: v ?? NaN })}
      />
      <LinesField
        label="Perks"
        hint="One per line"
        value={d.perks ?? []}
        onChange={(perks) => p({ perks })}
      />
      <TranslationsEditor
        value={d.translations}
        onChange={(translations) => p({ translations })}
        fields={[
          { key: 'name', label: 'Name', english: d.name },
          {
            key: 'perks',
            label: 'Perks (one per line)',
            english: (d.perks ?? []).join('\n'),
            multiline: true,
          },
        ]}
      />
      <SwitchRow
        label="Private"
        hint="Offered to one customer"
        value={d.visibility === 'PRIVATE'}
        onChange={(v) => p({ visibility: v ? 'PRIVATE' : 'PUBLIC' })}
      />
      <SwitchRow label="Active" value={d.active !== false} onChange={(active) => p({ active })} />
      <Preview d={d} problems={problems} />
    </ConfirmSheet>
  );
}

/** Main price plus one price for each extra currency. */
function Prices({ d, onChange }: { d: Draft; onChange: (x: Partial<Draft>) => void }) {
  const prices = d.prices ?? {};
  const others = Object.entries(prices).filter(([c]) => c !== d.currency);
  const free = CURRENCIES.filter((c) => c !== d.currency && !(c in prices));
  const setOther = (c: string, v: number | null) => {
    const next = { ...prices };
    if (v === null) delete next[c];
    else next[c] = v;
    onChange({ prices: next });
  };
  return (
    <>
      <SelectField
        label="Primary currency"
        value={d.currency}
        options={[d.currency, ...CURRENCIES.filter((c) => c !== d.currency)].map((c) => ({
          value: c,
          label: c,
        }))}
        onChange={(cur) => {
          if (cur === d.currency) return;
          const next = { ...prices };
          const carried = next[cur];
          delete next[cur];
          next[d.currency] = d.priceMinor;
          onChange({ currency: cur, priceMinor: carried ?? 0, prices: next });
        }}
      />
      <NumberField
        key={d.currency}
        label={`Price (${d.currency})`}
        decimals={2}
        value={d.priceMinor / per(d.currency)}
        onChange={(v) => onChange({ priceMinor: minor(v, d.currency) })}
      />
      {others.map(([c, v]) => (
        <View key={c} style={styles.price}>
          <View style={styles.flex}>
            <NumberField
              label={`Price (${c})`}
              decimals={2}
              value={v / per(c)}
              onChange={(n) => setOther(c, minor(n, c))}
            />
          </View>
          <IconButton
            onHeader={false}
            label={`Remove ${c} price`}
            icon={<X size={18} color={color.primary} />}
            onPress={() => setOther(c, null)}
          />
        </View>
      ))}
      {free.length ? (
        <MultiSelect
          label="Sell in another currency"
          values={[]}
          options={free.map((c) => ({ value: c, label: `+ ${c}` }))}
          onChange={([c]) => c && setOther(c, 0)}
        />
      ) : null}
    </>
  );
}

function Preview({ d, problems }: { d: Draft; problems: string[] }) {
  const prices = [
    [d.currency, d.priceMinor] as const,
    ...Object.entries(d.prices ?? {}).filter(([c]) => c !== d.currency),
  ];
  const priceText = prices
    .map(([c, v]) => (Number.isFinite(v) ? money(v, c) : `${c} ?`))
    .join(' / ');
  return (
    <View style={styles.preview}>
      <Text variant="small" weight="700">
        Preview
      </Text>
      <Text variant="small">
        {planOfferSummary({
          period: d.period,
          perCaseDiscountBps: d.perCaseDiscountBps ?? null,
          includedCreditsCenti: d.includedCreditsCenti,
          priceText,
        })}
      </Text>
      {problems.length ? <Note tone="danger">{problems.join('\n')}</Note> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  price: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing[2] },
  preview: {
    gap: spacing[1],
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: spacing[3],
  },
});
