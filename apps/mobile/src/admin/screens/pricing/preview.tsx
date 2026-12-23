import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { PricingRuleSetDto, QuoteLine } from '@dd/shared';
import { useCan } from '../../AdminAuthProvider';
import { money } from '../../format';
import { errorMessage, KV, Loading, Note, Row, Section, SelectField } from '../../kit';
import { adminApi } from '../../session';
import { NumField, useDebounced } from '../config/shared';
import { OrgPicker, type PickedOrg } from './org-picker';

export interface CatalogItem {
  code: string;
  name: string;
}

/** What a customer would pay, from the saved version of this price list. */
export function PricePreview({
  set,
  unsaved,
  caseTypes,
  tiers,
}: {
  set: PricingRuleSetDto;
  unsaved: boolean;
  caseTypes: CatalogItem[];
  tiers: CatalogItem[];
}) {
  const canPickOrg = useCan('org.view.all');
  const [ct, setCt] = useState('CROWN');
  const [tier, setTier] = useState('STANDARD');
  const [units, setUnits] = useState<number | null>(1);
  const [org, setOrg] = useState<PickedOrg | null>(null);
  const caseTypeCode =
    !caseTypes.length || caseTypes.some((c) => c.code === ct) ? ct : caseTypes[0]!.code;
  const tierCode = !tiers.length || tiers.some((t) => t.code === tier) ? tier : tiers[0]!.code;
  const count = useDebounced(Math.max(1, Math.floor(units || 1)));
  const input = { caseTypeCode, tierCode, units: count, organizationId: org?.id };
  const q = useQuery({
    queryKey: ['admin', 'price-preview', set.id, input],
    queryFn: () => adminApi().admin.previewRuleSet(set.id, input),
    retry: false,
  });
  const p = q.data;
  const lines = (p?.snapshot as { lines?: QuoteLine[] } | undefined)?.lines ?? [];
  const delta = p && p.publishedTotalMinor !== null ? p.totalMinor - p.publishedTotalMinor : null;
  return (
    <Section
      title="Price preview"
      description={`Same engine as checkout · ${set.code} v${set.version}`}
    >
      {unsaved ? <Note tone="warning">Save the draft to see your new prices here.</Note> : null}
      {canPickOrg ? <OrgPicker value={org} onChange={setOrg} /> : null}
      <SelectField
        label="Case type"
        value={caseTypeCode}
        options={caseTypes.map((c) => ({ value: c.code, label: c.name }))}
        onChange={setCt}
      />
      <SelectField
        label="Tier"
        value={tierCode}
        options={tiers.map((t) => ({ value: t.code, label: t.name }))}
        onChange={setTier}
      />
      <NumField label="Units" min={1} value={units} onChange={setUnits} />
      {p ? (
        <>
          {lines.map((l, i) => (
            <KV
              key={i}
              label={
                l.kind === 'BASE'
                  ? `${l.label} · ${l.quantity} × ${money(l.unitAmountMinor, p.currency)}`
                  : l.label
              }
              value={money(l.amountMinor, p.currency)}
            />
          ))}
          <Row
            title="Customer pays"
            value={money(p.totalMinor, p.currency)}
            subtitle={
              delta === null
                ? null
                : delta === 0
                  ? 'Same as the live price'
                  : `${delta > 0 ? '+' : '−'}${money(Math.abs(delta), p.currency)} vs live`
            }
          />
        </>
      ) : q.isError ? (
        <Note tone="warning">{`No price: ${errorMessage(q.error)}`}</Note>
      ) : (
        <Loading />
      )}
    </Section>
  );
}
