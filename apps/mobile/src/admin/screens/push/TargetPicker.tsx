import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { PushTargetOption } from '@dd/shared';
import { Button } from '../../../components/ui';
import { errorMessage, Note, Row, SearchField } from '../../kit';
import { PUSH, pushAdmin } from './api';
import { useDebounced } from './useDebounced';

export function TargetPicker({
  kind,
  value,
  onChange,
}: {
  kind: 'org' | 'user';
  value: PushTargetOption | null;
  onChange: (v: PushTargetOption | null) => void;
}) {
  const [q, setQ] = useState('');
  const term = useDebounced(q.trim());
  const results = useQuery({
    queryKey: [...PUSH, 'targets', kind, term],
    queryFn: () => pushAdmin.targets(kind, term),
    enabled: term.length >= 2 && !value,
  });
  if (value)
    return (
      <Row
        title={value.label}
        subtitle={`${value.devices} device(s)`}
        right={<Button label="Change" size="md" variant="ghost" onPress={() => onChange(null)} />}
      />
    );
  return (
    <>
      <SearchField
        value={q}
        onChangeText={setQ}
        placeholder={kind === 'org' ? 'Clinic or lab name' : 'Name, e-mail or phone'}
        accessibilityLabel={kind === 'org' ? 'Search organisations' : 'Search users'}
      />
      {term.length < 2 ? (
        <Note>Type at least 2 letters.</Note>
      ) : results.isError ? (
        <Note tone="danger">{errorMessage(results.error)}</Note>
      ) : results.data?.length ? (
        results.data.map((o) => (
          <Row
            key={o.id}
            title={o.label}
            subtitle={o.hint}
            chip={{ label: `${o.devices} device(s)`, tone: o.devices ? 'success' : 'neutral' }}
            onPress={() => onChange(o)}
          />
        ))
      ) : (
        <Note>{results.isSuccess ? 'No matches.' : 'Searching...'}</Note>
      )}
    </>
  );
}
