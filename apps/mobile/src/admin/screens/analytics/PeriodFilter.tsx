import type { AnalyticsRangeQuery } from '@dd/shared';
import { DateRange, Note, Pills, Section, SelectField } from '../../kit';
import { lastDays, matchingPreset, type Range, RANGE_PRESETS } from './helpers';

export type AnalyticsPlatform = NonNullable<AnalyticsRangeQuery['platform']> | '';

export function PeriodFilter({
  range,
  onRange,
  platform,
  onPlatform,
  problem,
}: {
  range: Range;
  onRange: (r: Range) => void;
  platform: AnalyticsPlatform;
  /** Left out where the platform does not filter anything (events have their own source filter). */
  onPlatform?: (p: AnalyticsPlatform) => void;
  problem?: string | null;
}) {
  return (
    <Section>
      <Pills
        options={RANGE_PRESETS.map((d) => ({ value: String(d), label: `Last ${d} days` }))}
        value={String(matchingPreset(range) ?? '')}
        onChange={(d) => onRange(lastDays(Number(d)))}
      />
      <DateRange from={range.from} to={range.to} onChange={onRange} />
      {problem ? <Note tone="danger">{problem}</Note> : null}
      {onPlatform ? (
        <SelectField<AnalyticsPlatform>
          label="Platform"
          value={platform}
          onChange={onPlatform}
          options={[
            { value: '', label: 'All' },
            { value: 'web', label: 'Web' },
            { value: 'ios', label: 'iOS' },
            { value: 'android', label: 'Android' },
          ]}
        />
      ) : null}
      <Note>Days are UTC. Staff pages are left out of visitor and page counts.</Note>
    </Section>
  );
}
