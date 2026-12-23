import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Note, Pills, Section } from '../kit';
import { PUSH, pushAdmin, type PushFrame } from './push/api';
import { Campaigns } from './push/Campaigns';
import { Composer } from './push/Composer';
import { Devices } from './push/Devices';
import { type Draft, fromRequest } from './push/draft';
import { PushAnalytics } from './push/PushAnalytics';

const TABS = [
  { value: 'compose', label: 'Compose' },
  { value: 'campaigns', label: 'Campaigns' },
  { value: 'devices', label: 'Devices' },
  { value: 'analytics', label: 'Analytics' },
] as const;
type Tab = (typeof TABS)[number]['value'];

export function PushScreen() {
  const [tab, setTab] = useState<Tab>('compose');
  // Kept here so a half-written message survives a look at another tab.
  const [draft, setDraft] = useState<Draft>(() => fromRequest());
  const stats = useQuery({ queryKey: [...PUSH, 'stats'], queryFn: pushAdmin.stats });

  const frame: PushFrame = {
    title: 'Push notifications',
    below: <Pills options={TABS} value={tab} onChange={setTab} />,
    notice:
      stats.data?.provider === 'LOG' ? (
        <Section>
          <Note tone="warning">
            Firebase is not configured on the API. Pushes are written to the API log instead of
            being delivered. Campaigns, counts and the device registry still work.
          </Note>
        </Section>
      ) : null,
  };

  if (tab === 'campaigns')
    return (
      <Campaigns
        {...frame}
        onReuse={(r) => {
          setDraft(fromRequest(r));
          setTab('compose');
        }}
      />
    );
  if (tab === 'devices') return <Devices {...frame} />;
  if (tab === 'analytics') return <PushAnalytics {...frame} stats={stats} />;
  return (
    <Composer
      {...frame}
      draft={draft}
      onChange={(p) => setDraft((d) => ({ ...d, ...p }))}
      onSent={() => {
        setDraft(fromRequest());
        setTab('campaigns');
      }}
    />
  );
}
