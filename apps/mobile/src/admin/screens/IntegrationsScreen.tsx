import { useState } from 'react';
import { Pills } from '../kit';
import { ConnectorsTab } from './integrations/ConnectorsTab';
import { ConnectionsTab } from './integrations/ConnectionsTab';
import { SyncLogTab } from './integrations/SyncLogTab';

type Tab = 'connectors' | 'connections' | 'log';

/** Which scanner clouds customers can connect, polling, and every sync attempt. */
export function IntegrationsScreen() {
  const [tab, setTab] = useState<Tab>('connectors');
  const pills = (
    <Pills<Tab>
      value={tab}
      onChange={setTab}
      options={[
        { value: 'connectors', label: 'Connectors' },
        { value: 'connections', label: 'Connections' },
        { value: 'log', label: 'Sync log' },
      ]}
    />
  );
  if (tab === 'connections') return <ConnectionsTab pills={pills} />;
  if (tab === 'log') return <SyncLogTab pills={pills} />;
  return <ConnectorsTab pills={pills} />;
}
