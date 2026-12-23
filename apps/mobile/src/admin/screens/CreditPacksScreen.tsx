import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { X } from 'lucide-react-native';
import { type SettingValue, toDecimalString } from '@dd/shared';
import { Button, IconButton, TextField } from '../../components/ui';
import { color, spacing } from '../../theme';
import { useCan } from '../AdminAuthProvider';
import { credits, money } from '../format';
import { AdminPage, Empty, Loaded, Note, Section, SwitchRow, Two } from '../kit';
import { AmountField } from './finance/amount';
import { parseAmount, parseHundredths } from './finance/parse';
import {
  type GlobalSetting,
  issuesOf,
  moveItem,
  OrderHead,
  SettingMeta,
  SettingSave,
  useGlobalSetting,
} from './finance/setting';

type Packs = SettingValue<'credits.topUpPacks'>;
type Info = GlobalSetting<'credits.topUpPacks'>;

/** The form keeps what was typed; amounts become minor units only when complete. */
interface PackDraft {
  id: number;
  code: string;
  name: string;
  credits: string;
  prices: { currency: string; amount: string }[];
  active: boolean;
}
interface Draft {
  enabled: boolean;
  expiry: string;
  packs: PackDraft[];
}

let nextId = 0;
const TITLE = 'Credit packs';

const toDraft = (v: Packs): Draft => ({
  enabled: v.enabled,
  expiry: v.expiryDays === null ? '' : String(v.expiryDays),
  packs: v.packs.map((p) => ({
    id: ++nextId,
    code: p.code,
    name: p.name,
    credits: String(p.creditsCenti / 100),
    prices: Object.entries(p.prices).map(([currency, amountMinor]) => ({
      currency,
      amount: toDecimalString({ amountMinor, currency }),
    })),
    active: p.active,
  })),
});

function fromDraft(d: Draft): { value: Packs | null; errors: string[] } {
  const errors: string[] = [];
  const read = (what: string, fn: () => number): number => {
    try {
      return fn();
    } catch (e) {
      errors.push(`${what}: ${(e as Error).message}`);
      return 0;
    }
  };
  if (d.expiry && !/^[1-9]\d*$/.test(d.expiry))
    errors.push('Expiry: enter whole days, or leave it blank');
  const codes = d.packs.map((p) => p.code);
  for (const c of new Set(codes.filter((c, i) => codes.indexOf(c) !== i)))
    errors.push(`Pack code ${c} is used twice`);
  const value: Packs = {
    enabled: d.enabled,
    expiryDays: d.expiry ? Number(d.expiry) : null,
    packs: d.packs.map((p) => {
      const name = p.code || 'New pack';
      if (!p.prices.length) errors.push(`${name}: add at least one price`);
      return {
        code: p.code,
        name: p.name,
        creditsCenti: read(`${name}, credits`, () => parseHundredths(p.credits)),
        prices: Object.fromEntries(
          p.prices.map((x) => [
            x.currency,
            read(`${name}, ${x.currency} price`, () => {
              const minor = parseAmount(x.amount, x.currency);
              if (minor <= 0) throw new Error('must be more than zero');
              return minor;
            }),
          ]),
        ),
        active: p.active,
      };
    }),
  };
  if (errors.length) return { value: null, errors };
  const issues = issuesOf('credits.topUpPacks', value);
  return { value: issues.length ? null : value, errors: issues };
}

/** The credit packs customers can buy on top of, or without, a plan. */
export function CreditPacksScreen() {
  const info = useGlobalSetting('credits.topUpPacks');
  if (!info.setting)
    return (
      <AdminPage title={TITLE} onRefresh={() => info.q.refetch()}>
        <Loaded query={info.q}>{() => null}</Loaded>
      </AdminPage>
    );
  return <Editor key={JSON.stringify(info.value)} info={info} />;
}

function Editor({ info }: { info: Info }) {
  const canEdit = useCan(['config.edit', 'config.security.edit']);
  const [d, setD] = useState<Draft>(() => toDraft(info.value));
  const { value, errors } = useMemo(() => fromDraft(d), [d]);
  const setPack = (id: number, patch: Partial<PackDraft>) =>
    setD((x) => ({ ...x, packs: x.packs.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));

  return (
    <AdminPage
      title={TITLE}
      onRefresh={() => info.q.refetch()}
      footer={
        canEdit ? (
          <SettingSave
            settingKey="credits.topUpPacks"
            info={info}
            value={value}
            dirty={!value || JSON.stringify(value) !== JSON.stringify(info.value)}
            errors={errors}
            onDiscard={() => setD(toDraft(info.value))}
            label="Save packs"
            review={
              value ? (
                <View>
                  <Note>
                    {`Top-ups ${value.enabled ? 'on' : 'off'}. Bought credits ${
                      value.expiryDays ? `expire after ${value.expiryDays} days` : 'never expire'
                    }.`}
                  </Note>
                  {value.packs.map((p) => (
                    <Note key={p.code}>
                      {`${p.name || p.code}: ${credits(p.creditsCenti)} credits, ${Object.entries(
                        p.prices,
                      )
                        .map(([cur, minor]) => money(minor, cur))
                        .join(' or ')}${p.active ? '' : ' (off)'}`}
                    </Note>
                  ))}
                </View>
              ) : null
            }
          />
        ) : undefined
      }
    >
      <Note>
        Credits customers can buy on top of (or without) a plan. Paid through the routed provider,
        one credit grant per payment.
      </Note>
      <SettingMeta info={info} />
      <Section title="Top-ups">
        <SwitchRow
          label="Customers can buy credit packs"
          hint="Off hides the packs in the app and on the web."
          value={d.enabled}
          disabled={!canEdit}
          onChange={(enabled) => setD((x) => ({ ...x, enabled }))}
        />
        <TextField
          label="Bought credits expire after (days)"
          placeholder="Blank: never expire"
          keyboardType="number-pad"
          value={d.expiry}
          editable={canEdit}
          onChangeText={(t) => setD((x) => ({ ...x, expiry: t.replace(/\D/g, '') }))}
        />
      </Section>
      <Section
        title="Packs"
        description="Shown to customers in this order. A pack without a price in the customer's currency is not offered to them."
      >
        {!d.packs.length ? <Empty title="No packs" /> : null}
      </Section>
      {d.packs.map((p, i) => (
        <Section key={p.id}>
          <OrderHead
            index={i}
            count={d.packs.length}
            name={p.name || p.code || 'New pack'}
            editable={canEdit}
            onMove={(dir) => setD((x) => ({ ...x, packs: moveItem(x.packs, i, dir) }))}
            onRemove={() => setD((x) => ({ ...x, packs: x.packs.filter((k) => k.id !== p.id) }))}
          />
          <TextField
            label="Label"
            placeholder="e.g. 10 credits"
            value={p.name}
            editable={canEdit}
            onChangeText={(name) => setPack(p.id, { name })}
          />
          <Two>
            <TextField
              label="Code"
              value={p.code}
              editable={canEdit}
              maxLength={32}
              autoCapitalize="characters"
              autoCorrect={false}
              onChangeText={(t) =>
                setPack(p.id, { code: t.toUpperCase().replace(/[^A-Z0-9_]/g, '') })
              }
            />
            <TextField
              label="Credits"
              keyboardType="decimal-pad"
              value={p.credits}
              editable={canEdit}
              onChangeText={(t) => setPack(p.id, { credits: t })}
            />
          </Two>
          <Prices
            prices={p.prices}
            canEdit={canEdit}
            onChange={(prices) => setPack(p.id, { prices })}
          />
          <SwitchRow
            label="Active"
            value={p.active}
            disabled={!canEdit}
            onChange={(active) => setPack(p.id, { active })}
          />
        </Section>
      ))}
      {canEdit ? (
        <Button
          label="Add pack"
          size="md"
          variant="ghost"
          onPress={() =>
            setD((x) => ({
              ...x,
              packs: [
                ...x.packs,
                {
                  id: ++nextId,
                  code: `PACK_${x.packs.length + 1}`,
                  name: '',
                  credits: '10',
                  prices: [
                    { currency: 'INR', amount: '25000' },
                    { currency: 'USD', amount: '300' },
                  ],
                  active: false,
                },
              ],
            }))
          }
        />
      ) : null}
    </AdminPage>
  );
}

function Prices({
  prices,
  canEdit,
  onChange,
}: {
  prices: PackDraft['prices'];
  canEdit: boolean;
  onChange: (p: PackDraft['prices']) => void;
}) {
  const [add, setAdd] = useState('');
  return (
    <>
      {prices.map((x) => (
        <View key={x.currency} style={styles.price}>
          <View style={styles.flex}>
            <AmountField
              label={`Price in ${x.currency}`}
              currency={x.currency}
              value={x.amount}
              editable={canEdit}
              onChangeText={(amount) =>
                onChange(prices.map((k) => (k.currency === x.currency ? { ...k, amount } : k)))
              }
            />
          </View>
          {canEdit ? (
            <View style={styles.remove}>
              <IconButton
                onHeader={false}
                label={`Remove ${x.currency} price`}
                icon={<X size={18} color={color.primary} />}
                onPress={() => onChange(prices.filter((k) => k.currency !== x.currency))}
              />
            </View>
          ) : null}
        </View>
      ))}
      {canEdit ? (
        <View style={styles.add}>
          <TextField
            label="Another currency"
            placeholder="EUR"
            maxLength={3}
            autoCapitalize="characters"
            autoCorrect={false}
            value={add}
            onChangeText={(t) => setAdd(t.toUpperCase().replace(/[^A-Z]/g, ''))}
            containerStyle={styles.flex}
          />
          <Button
            label="Add price"
            size="md"
            variant="ghost"
            disabled={add.length !== 3 || prices.some((x) => x.currency === add)}
            onPress={() => {
              onChange([...prices, { currency: add, amount: '' }]);
              setAdd('');
            }}
          />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  price: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2] },
  // Level with the input, below its label.
  remove: { paddingTop: spacing[8] },
  add: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing[2] },
});
