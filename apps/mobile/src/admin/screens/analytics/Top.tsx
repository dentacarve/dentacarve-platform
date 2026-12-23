import type { AnalyticsTop } from '@dd/shared';
import { num } from '../../format';
import { Empty, Row, Section } from '../../kit';
import { MoreRows } from '../reports/MoreRows';
import { CONSENT_NOTE } from './helpers';

function TopList({
  title,
  description,
  rows,
  people = 'visitors',
}: {
  title: string;
  description: string;
  rows: { key: string; count: number; visitors: number; placement?: string }[];
  people?: string;
}) {
  return (
    <Section title={title} description={description}>
      {rows.length ? (
        <MoreRows
          rows={rows}
          render={(r) => (
            <Row
              title={r.key}
              subtitle={`${num(r.visitors)} ${people}${r.placement ? ` · ${r.placement}` : ''}`}
              value={num(r.count)}
            />
          )}
        />
      ) : (
        <Empty title="Nothing recorded yet" body={CONSENT_NOTE} />
      )}
    </Section>
  );
}

export function Top({ data }: { data: AnalyticsTop }) {
  return (
    <>
      <TopList title="Top pages" description="Public pages by views." rows={data.pages} />
      <TopList
        title="Top CTAs"
        description="CTA, contact, outbound and pricing clicks."
        rows={data.ctas}
      />
      <TopList
        title="Top events"
        description="All events, including server conversions."
        rows={data.events}
        people="users"
      />
    </>
  );
}
