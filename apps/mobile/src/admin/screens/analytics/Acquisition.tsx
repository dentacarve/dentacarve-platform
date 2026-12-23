import type { AnalyticsAcquisition } from '@dd/shared';
import { Text } from '../../../components/ui';
import { num } from '../../format';
import { Bars, Empty, Note, Row, Section, SERIES } from '../../kit';
import { MoreRows } from '../reports/MoreRows';
import { CONSENT_NOTE, signupsBySource, touchComparison } from './helpers';

export function Acquisition({ data }: { data: AnalyticsAcquisition }) {
  if (!data.rows.length && !data.lastTouch.length)
    return (
      <Section title="Acquisition">
        <Empty title="No traffic sources yet" body={CONSENT_NOTE} />
      </Section>
    );
  const bySource = signupsBySource(data);
  const touches = touchComparison(data).slice(0, 10);
  return (
    <>
      <Section title="Sign-ups by source">
        {bySource.length ? (
          <>
            <Text variant="small" weight="600">
              First touch
            </Text>
            <Bars format={num} data={bySource.map((s) => ({ label: s.source, value: s.first }))} />
            <Text variant="small" weight="600">
              Last touch
            </Text>
            <Bars
              format={num}
              hue={SERIES[1]}
              data={bySource.map((s) => ({ label: s.source, value: s.last }))}
            />
          </>
        ) : (
          <Note>No sign-ups in this period.</Note>
        )}
      </Section>
      <Section title="First vs last touch">
        {touches.length ? (
          touches.map((r) => {
            const delta = r.last - r.first;
            return (
              <Row
                key={`${r.source}/${r.medium}`}
                title={`${r.source} / ${r.medium}`}
                subtitle={`First ${num(r.first)} · Last ${num(r.last)}`}
                value={delta > 0 ? `+${delta}` : String(delta)}
              />
            );
          })
        ) : (
          <Note>No sign-ups in this period.</Note>
        )}
      </Section>
      <Section
        title="Acquisition"
        description="Sessions by the visit's source; sign-ups and orders by the account's first touch (UTM / referrer). Sessions are on the right."
      >
        <MoreRows
          rows={data.rows}
          render={(r) => (
            <Row
              title={r.source}
              subtitle={`${r.medium} · ${r.campaign}`}
              meta={`Visitors ${num(r.visitors)} · Sign-ups ${num(r.signups)} · Orders ${num(r.orders)}`}
              value={num(r.sessions)}
            />
          )}
        />
      </Section>
    </>
  );
}
