import { useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { SettingValue } from '@dd/shared';
import { Button, Chip, TextField } from '../../components/ui';
import { spacing, type Tone } from '../../theme';
import { useCan } from '../AdminAuthProvider';
import {
  AdminPage,
  Empty,
  Loaded,
  Note,
  Row,
  Section,
  SelectField,
  SwitchRow,
  Two,
  type Option,
} from '../kit';
import { adminApi } from '../session';
import { useDebounced } from './finance/hooks';
import {
  type GlobalSetting,
  issuesOf,
  moveItem,
  OrderHead,
  SettingMeta,
  SettingSave,
  useGlobalSetting,
} from './finance/setting';

type Routing = SettingValue<'payments.routing'>;
type Rule = Routing['rules'][number];
type RoutedProvider = Routing['defaultProvider'];
type Info = GlobalSetting<'payments.routing'>;

const TITLE = 'Payment routing';
const PROVIDERS: Option<RoutedProvider>[] = [
  { value: 'RAZORPAY', label: 'Razorpay' },
  { value: 'STRIPE', label: 'Stripe' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
];
const NAME: Record<string, string> = {
  RAZORPAY: 'Razorpay',
  STRIPE: 'Stripe',
  BANK_TRANSFER: 'Bank transfer',
  TEST: 'Test provider',
};
const TONE: Record<string, Tone> = { RAZORPAY: 'review', STRIPE: 'success', TEST: 'warning' };
const PREVIEW_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
const ANY = 'ANY';
const COUNTRIES: Option[] = [
  { value: ANY, label: 'Any / unknown country' },
  { value: 'IN', label: 'India (IN)' },
  { value: 'US', label: 'United States (US)' },
  { value: 'GB', label: 'United Kingdom (GB)' },
  { value: 'AE', label: 'UAE (AE)' },
  { value: 'DE', label: 'Germany (DE)' },
];

const letters = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '');

/** Blank fields are left out: the API reads a missing field as "any". */
function clean(r: Rule): Rule {
  return {
    provider: r.provider,
    ...(r.currency ? { currency: r.currency } : {}),
    ...(r.country ? { country: r.country } : {}),
  };
}

/** Which online provider takes a payment: first matching rule wins, else the default. */
export function PaymentRoutingScreen() {
  const info = useGlobalSetting('payments.routing');
  if (!info.setting)
    return (
      <AdminPage title={TITLE} onRefresh={() => info.q.refetch()}>
        <Loaded query={info.q}>{() => null}</Loaded>
      </AdminPage>
    );
  return <Editor key={JSON.stringify(info.value)} info={info} />;
}

function Editor({ info }: { info: Info }) {
  // Marked sensitive: the API accepts changes only from security admins.
  const canEdit = useCan('config.security.edit');
  const [v, setV] = useState<Routing>(info.value);
  const setRule = (i: number, patch: Partial<Rule>) =>
    setV((x) => ({
      ...x,
      rules: x.rules.map((r, k) => (k === i ? clean({ ...r, ...patch }) : r)),
    }));
  const errors = [
    ...issuesOf('payments.routing', v),
    ...v.rules.flatMap((r, i) =>
      !r.currency && !r.country
        ? [`Rule ${i + 1}: set a currency or a country (an empty rule matches everything)`]
        : [],
    ),
  ];
  return (
    <AdminPage
      title={TITLE}
      onRefresh={() => info.q.refetch()}
      footer={
        canEdit ? (
          <SettingSave
            settingKey="payments.routing"
            info={info}
            value={v}
            dirty={JSON.stringify(v) !== JSON.stringify(info.value)}
            errors={errors}
            onDiscard={() => setV(info.value)}
            label="Save routing"
            review={
              <View>
                {v.rules.map((r, i) => (
                  <Note key={i}>
                    {`${i + 1}. ${r.currency ?? 'Any currency'}, ${r.country ?? 'any country'}: ${NAME[r.provider]}`}
                  </Note>
                ))}
                <Note>{`Otherwise: ${NAME[v.defaultProvider]}`}</Note>
                <Note>
                  {`Fall back to bank transfer: ${v.fallbackToBankTransfer ? 'on' : 'off'}`}
                </Note>
              </View>
            }
          />
        ) : undefined
      }
    >
      <Note>
        Which online provider takes a payment. Rules are checked top to bottom. The first match
        wins, otherwise the default applies.
      </Note>
      <SettingMeta info={info} />
      <Section
        title="Rules"
        description="Match on currency, on the country of the customer's organisation, or both."
      >
        {!v.rules.length ? (
          <Empty title="No rules: every payment uses the default provider" />
        ) : null}
      </Section>
      {v.rules.map((r, i) => (
        <Section key={i}>
          <OrderHead
            index={i}
            count={v.rules.length}
            name={`Rule ${i + 1}`}
            editable={canEdit}
            onMove={(d) => setV((x) => ({ ...x, rules: moveItem(x.rules, i, d) }))}
            onRemove={() => setV((x) => ({ ...x, rules: x.rules.filter((_, k) => k !== i) }))}
          />
          <Two>
            <TextField
              label="Currency"
              placeholder="any"
              value={r.currency ?? ''}
              editable={canEdit}
              maxLength={3}
              autoCapitalize="characters"
              autoCorrect={false}
              onChangeText={(t) => setRule(i, { currency: letters(t) })}
            />
            <TextField
              label="Country"
              placeholder="any"
              value={r.country ?? ''}
              editable={canEdit}
              maxLength={2}
              autoCapitalize="characters"
              autoCorrect={false}
              onChangeText={(t) => setRule(i, { country: letters(t) })}
            />
          </Two>
          <SelectField
            label="Provider"
            value={r.provider}
            options={PROVIDERS}
            disabled={!canEdit}
            onChange={(provider) => setRule(i, { provider })}
          />
        </Section>
      ))}
      {canEdit ? (
        <Button
          label="Add rule"
          size="md"
          variant="ghost"
          onPress={() =>
            setV((x) => ({ ...x, rules: [...x.rules, { currency: 'USD', provider: 'STRIPE' }] }))
          }
        />
      ) : null}
      <Section title="When no rule matches">
        <SelectField
          label="Default provider"
          value={v.defaultProvider}
          options={PROVIDERS}
          disabled={!canEdit}
          onChange={(defaultProvider) => setV((x) => ({ ...x, defaultProvider }))}
        />
        <SwitchRow
          label="Fall back to bank transfer"
          hint="In production, when the routed provider has no keys or cannot charge the currency."
          value={v.fallbackToBankTransfer}
          disabled={!canEdit}
          onChange={(fallbackToBankTransfer) => setV((x) => ({ ...x, fallbackToBankTransfer }))}
        />
      </Section>
      <Preview routing={v} />
    </AdminPage>
  );
}

function Preview({ routing }: { routing: Routing }) {
  const [country, setCountry] = useState('IN');
  const draft = useDebounced(JSON.stringify(routing), 400);
  const valid = issuesOf('payments.routing', JSON.parse(draft)).length === 0;
  const q = useQuery({
    queryKey: ['admin', 'route-preview', country, draft],
    queryFn: () =>
      adminApi().admin.paymentRoutePreview({
        currencies: PREVIEW_CURRENCIES,
        country: country === ANY ? undefined : country,
        routing: JSON.parse(draft) as Routing,
      }),
    enabled: valid,
    placeholderData: (prev) => prev,
  });
  return (
    <Section
      title="Right now"
      description="What a customer would get with the rules above (unsaved changes included), given the keys and payment methods on the API."
    >
      <SelectField
        label="Customer country"
        value={country}
        options={COUNTRIES}
        onChange={setCountry}
      />
      {!valid ? (
        <Note>Fix the rules to see the preview.</Note>
      ) : (
        <Loaded query={q}>
          {(d) => (
            <View style={{ gap: spacing[3] }}>
              {d.forcedProvider ? (
                <Note tone="warning">
                  {`PAYMENT_PROVIDER=${d.forcedProvider.toLowerCase()} is set on the API: every payment uses ${NAME[d.forcedProvider] ?? d.forcedProvider} and these rules are ignored.`}
                </Note>
              ) : !d.production ? (
                <Note>
                  Local / staging API: a provider without keys is simulated by the test provider. In
                  production the bank transfer fallback applies instead.
                </Note>
              ) : null}
              {d.items.map((it) => (
                <Row
                  key={it.currency}
                  title={it.currency}
                  subtitle={it.reason}
                  meta={
                    it.simulated
                      ? `Simulating ${NAME[it.routedProvider] ?? it.routedProvider}`
                      : null
                  }
                  right={<Chip label={NAME[it.provider] ?? it.provider} tone={TONE[it.provider]} />}
                />
              ))}
            </View>
          )}
        </Loaded>
      )}
    </Section>
  );
}
