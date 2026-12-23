import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { minorDigits, type PricingRuleDto } from '@dd/shared';
import { Button, Text } from '../../components/ui';
import { color, spacing } from '../../theme';
import { useCan } from '../AdminAuthProvider';
import { date, money, titleCase } from '../format';
import {
  AdminPage,
  ConfirmSheet,
  DateField,
  Empty,
  ErrorNote,
  KV,
  Loaded,
  Loading,
  Note,
  Pills,
  Row,
  RowCard,
  Section,
  useAction,
} from '../kit';
import { adminApi } from '../session';
import { NumField, useUnsavedGuard, withDetails } from './config/shared';
import { NewDraftSheet, PREVIEW_KEY, RULE_SET_KEY, RULE_SETS_KEY } from './pricing/new-draft';
import { type CatalogItem, PricePreview } from './pricing/preview';

const TIERS = ['STANDARD', 'EXPRESS', 'RUSH'];
const TONE = { DRAFT: 'warning', PUBLISHED: 'success', ARCHIVED: 'neutral' } as const;

const isBase = (r: PricingRuleDto) =>
  r.kind === 'BASE' && !r.planCode && !r.countryCode && !r.organizationId;
const find = (rs: PricingRuleDto[], caseType: string, tier: string) =>
  rs.find((r) => isBase(r) && r.caseTypeCode === caseType && r.tierCode === tier);
const badPrice = (r: PricingRuleDto) =>
  r.unitAmountMinor === null || Number.isNaN(r.unitAmountMinor) || r.unitAmountMinor < 0;

export function PricingScreen() {
  const canEdit = useCan('price.edit');
  const { run, busy } = useAction();
  const sets = useQuery({ queryKey: RULE_SETS_KEY, queryFn: () => adminApi().admin.ruleSets() });
  const caseTypesQ = useQuery({
    queryKey: ['admin', 'catalog', 'case-types'],
    queryFn: () => adminApi().catalog.caseTypes(),
    staleTime: 5 * 60_000,
  });
  const tiersQ = useQuery({
    queryKey: ['admin', 'catalog', 'tiers'],
    queryFn: () => adminApi().catalog.tiers(),
    staleTime: 5 * 60_000,
  });
  const caseTypes: CatalogItem[] = caseTypesQ.data ?? [];
  const tiers: CatalogItem[] = tiersQ.data ?? [];

  const list = sets.data ?? [];
  const currencies = [...new Set(list.map((s) => s.currency))];
  const [cur, setCur] = useState<string | null>(null);
  const currency = cur ?? currencies[0] ?? 'USD';
  const versions = list
    .filter((s) => s.currency === currency)
    .sort((a, b) => b.version - a.version);
  const live = versions.find((s) => s.status === 'PUBLISHED');
  const draft = versions.find((s) => s.status === 'DRAFT');
  const shown = draft ?? live;

  const shownQ = useQuery({
    queryKey: [...RULE_SET_KEY, shown?.id],
    queryFn: () => adminApi().admin.ruleSet(shown?.id ?? ''),
    enabled: !!shown,
  });
  const liveQ = useQuery({
    queryKey: [...RULE_SET_KEY, live?.id],
    queryFn: () => adminApi().admin.ruleSet(live?.id ?? ''),
    enabled: !!live && live.id !== shown?.id,
  });
  const serverRules = shownQ.data?.rules ?? [];
  const liveRules = (live?.id === shown?.id ? serverRules : liveQ.data?.rules) ?? [];

  const [edited, setEdited] = useState<{ id: string; rules: PricingRuleDto[] } | null>(null);
  const [effective, setEffective] = useState<{ id: string; day: string } | null>(null);
  const [publish, setPublish] = useState(false);
  const [newDraft, setNewDraft] = useState({ open: false, n: 0 });

  const rules = edited && edited.id === shown?.id ? edited.rules : serverRules;
  const rulesDirty = JSON.stringify(rules) !== JSON.stringify(serverRules);
  const savedDay = draft?.effectiveFrom.slice(0, 10) ?? '';
  const day = effective && effective.id === draft?.id ? effective.day : savedDay;
  const dirty = rulesDirty || day !== savedDay;
  // Edits for another currency are kept while switching, so leaving must ask about those too.
  useUnsavedGuard(dirty || !!edited || !!effective);

  const editable = canEdit && shown?.status === 'DRAFT';
  const base = rules.filter(isBase);
  const mods = rules.filter((r) => !isBase(r));
  const codes = [...new Set(base.map((r) => r.caseTypeCode).filter((c): c is string => !!c))];
  const tierCodes = [
    ...new Set([...TIERS, ...base.map((r) => r.tierCode).filter((t): t is string => !!t)]),
  ];
  const nameOf = (items: CatalogItem[], code: string) =>
    items.find((x) => x.code === code)?.name ?? titleCase(code);
  const invalid = rulesDirty && base.some(badPrice);
  const comparable = !!draft && !!live && !!liveQ.data;
  const priceChanged = (r: PricingRuleDto) =>
    comparable &&
    find(liveRules, r.caseTypeCode ?? '', r.tierCode ?? '')?.unitAmountMinor !== r.unitAmountMinor;
  const changes = base.filter(priceChanged).length;

  const setPrice = (id: string, unitAmountMinor: number | null) => {
    if (!shown) return;
    const next = rules.map((r) => (r.id === id ? { ...r, unitAmountMinor } : r));
    setEdited(
      JSON.stringify(next) === JSON.stringify(serverRules) ? null : { id: shown.id, rules: next },
    );
  };
  const discard = () => {
    // Only this draft: edits waiting under another currency stay.
    setEdited((e) => (e?.id === draft?.id ? null : e));
    setEffective((e) => (e?.id === draft?.id ? null : e));
  };
  const save = async () => {
    if (!draft) return;
    const ok = await run(
      'save',
      () =>
        withDetails(() =>
          adminApi().admin.updateRuleSetDraft(draft.id, {
            rules: rulesDirty ? rules : undefined,
            effectiveFrom: day !== savedDay ? new Date(day) : undefined,
          }),
        ),
      { success: 'Draft saved', invalidate: [RULE_SET_KEY, RULE_SETS_KEY, PREVIEW_KEY] },
    );
    if (ok) discard();
  };
  const openNewDraft = () => setNewDraft((x) => ({ open: true, n: x.n + 1 }));

  return (
    <AdminPage
      title="Pricing engine"
      subtitle={
        [live && `v${live.version} live`, draft && `v${draft.version} draft`]
          .filter(Boolean)
          .join(' · ') || undefined
      }
      onRefresh={() => Promise.all([sets.refetch(), ...(shown ? [shownQ.refetch()] : [])])}
      below={
        currencies.length > 1 ? (
          <Pills
            value={currency}
            onChange={setCur}
            options={currencies.map((c) => ({ value: c, label: c }))}
          />
        ) : undefined
      }
      footer={
        draft && canEdit && shownQ.data ? (
          dirty ? (
            <>
              {invalid ? <Note tone="danger">Every price needs a number of 0 or more.</Note> : null}
              <Button
                label="Save draft"
                disabled={invalid}
                loading={busy === 'save'}
                onPress={() => void save()}
              />
              <Button
                label="Discard changes"
                variant="ghost"
                size="md"
                disabled={busy === 'save'}
                onPress={discard}
              />
            </>
          ) : (
            <Button label={`Publish v${draft.version}`} onPress={() => setPublish(true)} />
          )
        ) : undefined
      }
    >
      <Loaded query={sets}>
        {() => (
          <>
            {!draft && canEdit ? (
              <Button
                label={list.length ? 'New draft' : 'Create a draft'}
                variant="ghost"
                size="md"
                onPress={openNewDraft}
              />
            ) : null}
            {!shown ? (
              <Empty title="No price lists yet" />
            ) : (
              <>
                <Note>
                  {`${shown.code} v${shown.version} ${shown.status.toLowerCase()} · ${currency} · explicit prices per currency, no live FX.`}
                </Note>
                {shownQ.data ? (
                  codes.length ? (
                    codes.map((c) => (
                      <RowCard
                        key={c}
                        title={nameOf(caseTypes, c)}
                        subtitle={titleCase(
                          base.find((r) => r.caseTypeCode === c)?.basis ?? 'PER_UNIT',
                        ).toLowerCase()}
                      >
                        {tierCodes.map((t) => {
                          const r = find(rules, c, t);
                          const label = nameOf(tiers, t);
                          if (!r) return <KV key={t} label={label} value="Off" />;
                          if (!editable)
                            return (
                              <KV
                                key={t}
                                label={label}
                                value={money(r.unitAmountMinor, currency)}
                              />
                            );
                          const was = find(liveRules, c, t);
                          return (
                            <View key={t} style={styles.price}>
                              <View style={styles.flex}>
                                <Text variant="body">{label}</Text>
                                {was && priceChanged(r) ? (
                                  <Text variant="caption" color={color.warning}>
                                    {`live: ${money(was.unitAmountMinor, currency)}`}
                                  </Text>
                                ) : null}
                              </View>
                              <View style={styles.input}>
                                <NumField
                                  accessibilityLabel={`${nameOf(caseTypes, c)} ${label} price in ${currency}`}
                                  min={0}
                                  scale={10 ** minorDigits(currency)}
                                  value={r.unitAmountMinor}
                                  onChange={(v) => setPrice(r.id, v)}
                                />
                              </View>
                            </View>
                          );
                        })}
                      </RowCard>
                    ))
                  ) : (
                    <Empty title="No base prices in this version" />
                  )
                ) : shownQ.isError ? (
                  <ErrorNote error={shownQ.error} onRetry={() => void shownQ.refetch()} />
                ) : (
                  <Loading />
                )}

                {mods.length ? (
                  <Section title="Modifiers and overrides">
                    {mods.map((m) => (
                      <Row
                        key={m.id}
                        title={m.label ?? m.code ?? 'Rule'}
                        subtitle={[
                          m.caseTypeCode,
                          m.tierCode,
                          m.planCode && `plan ${m.planCode}`,
                          m.countryCode,
                          m.minUnits && `${m.minUnits}+ units`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        value={
                          m.adjustmentBps !== null
                            ? `${m.adjustmentBps > 0 ? '+' : ''}${m.adjustmentBps / 100}%`
                            : money(m.adjustmentMinor ?? m.unitAmountMinor, currency)
                        }
                      />
                    ))}
                  </Section>
                ) : null}

                <Section title="Rule versions" description="Old orders keep their price snapshot.">
                  {versions.map((v) => (
                    <Row
                      key={v.id}
                      title={`v${v.version}`}
                      subtitle={[
                        v.id === draft?.id && comparable
                          ? `${changes} price change${changes === 1 ? '' : 's'}`
                          : null,
                        `from ${date(v.effectiveFrom)}`,
                        `${v.ruleCount} rules`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      meta={v.notes}
                      chip={{
                        label: v.status === 'PUBLISHED' ? 'Live' : titleCase(v.status),
                        tone: TONE[v.status],
                      }}
                    />
                  ))}
                  {draft && canEdit ? (
                    <DateField
                      label="Draft effective from"
                      value={day}
                      onChange={(v) =>
                        setEffective(v === savedDay ? null : { id: draft.id, day: v })
                      }
                    />
                  ) : null}
                </Section>
                <PricePreview
                  key={shown.currency}
                  set={shown}
                  unsaved={rulesDirty}
                  caseTypes={caseTypes}
                  tiers={tiers}
                />
              </>
            )}
          </>
        )}
      </Loaded>

      <ConfirmSheet
        open={publish}
        onClose={() => setPublish(false)}
        title={`Publish ${draft?.code ?? ''} v${draft?.version ?? ''}`}
        description={`New quotes use these prices from ${date(draft?.effectiveFrom)}. Existing quotes and cases keep their price snapshot.`}
        confirmLabel="Publish"
        onConfirm={async (reason) => {
          if (!draft) return;
          await run(
            'publish',
            () => withDetails(() => adminApi().admin.publishRuleSet(draft.id, reason)),
            {
              success: 'Price list published',
              invalidate: [RULE_SETS_KEY, RULE_SET_KEY, PREVIEW_KEY],
              rethrow: true,
            },
          );
        }}
      />
      <NewDraftSheet
        key={newDraft.n}
        open={newDraft.open}
        onClose={() => setNewDraft((x) => ({ ...x, open: false }))}
        sets={list}
        currency={currency}
      />
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  price: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  input: { width: 150 },
});
