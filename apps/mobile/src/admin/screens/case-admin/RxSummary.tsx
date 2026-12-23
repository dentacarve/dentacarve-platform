import { View } from 'react-native';
import { useQueries, useQuery } from '@tanstack/react-query';
import { spacing } from '../../../theme';
import { titleCase } from '../../format';
import { KV, Note } from '../../kit';
import { adminApi } from '../../session';

type Opt = { value: string; label: string };

function show(v: unknown, opts?: Opt[]): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (Array.isArray(v)) return v.map((x) => show(x, opts)).join(', ') || '—';
  if (typeof v === 'object') return JSON.stringify(v);
  const s = String(v);
  const hit = opts?.find((o) => o.value === s);
  if (hit) return hit.label;
  return /^[A-Z0-9_]+$/.test(s) && s.length > 3 ? titleCase(s) : s;
}

/** "Shade (informational)" → "Shade": the hint only matters on the order form. */
const shortLabel = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, '');

/** The prescription as label / value rows, named by the case type's Rx form. */
export function RxSummary({
  rx,
  caseTypeCode,
}: {
  rx: Record<string, unknown>;
  caseTypeCode: string;
}) {
  const types = useQuery({
    queryKey: ['admin', 'catalog', 'case-types'],
    queryFn: () => adminApi().catalog.caseTypes(),
    staleTime: 5 * 60_000,
  });
  const fields = types.data?.find((t) => t.code === caseTypeCode)?.rxForm?.fields ?? [];
  const lists = [...new Set(fields.map((f) => f.optionsList).filter((x): x is string => !!x))];
  const results = useQueries({
    queries: lists.map((code) => ({
      queryKey: ['admin', 'reference-list', code],
      queryFn: () => adminApi().orgs.referenceList(code),
      staleTime: 10 * 60_000,
    })),
  });
  const entries = Object.entries(rx);
  if (!entries.length) return <Note>No Rx answers on this case.</Note>;
  return (
    <View style={{ gap: spacing[2] }}>
      {entries.map(([k, v]) => {
        const f = fields.find((x) => x.key === k);
        const opts = f?.optionsList
          ? results[lists.indexOf(f.optionsList)]?.data?.map((d) => ({
              value: d.code,
              label: d.label,
            }))
          : f?.options;
        return (
          <KV
            key={k}
            label={f ? shortLabel(f.label) : titleCase(k.replace(/([a-z])([A-Z])/g, '$1_$2'))}
            value={show(v, opts)}
          />
        );
      })}
    </View>
  );
}
