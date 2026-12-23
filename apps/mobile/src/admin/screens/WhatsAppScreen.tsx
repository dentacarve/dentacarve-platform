import { useState } from 'react';
import { Button } from '../../components/ui';
import { AdminPage, Loaded, Note, Pills, Section } from '../kit';
import { useAdminNav } from '../useAdminNav';
import { SettingMeta, SettingSaveBar, useSettingDraft } from './formparts/setting';
import { EventsForm } from './whatsapp/EventsForm';
import { IntakeForm } from './whatsapp/IntakeForm';

type Tab = 'events' | 'intake';

/** Template messages sent on case events, and how scans sent to our number become drafts. */
export function WhatsAppScreen() {
  const nav = useAdminNav();
  const [tab, setTab] = useState<Tab>('events');
  // Both drafts live here, so switching tabs does not lose unsaved changes.
  const events = useSettingDraft('whatsapp.events');
  const intake = useSettingDraft('whatsapp.intake');
  const channels = useSettingDraft('notifications.channels');
  const openConfig = () => nav.navigate('Config');
  const { q } = events;
  return (
    <AdminPage
      title="WhatsApp"
      onRefresh={() => q.refetch()}
      below={
        <Pills<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'events', label: events.dirty ? 'Template messages *' : 'Template messages' },
            { value: 'intake', label: intake.dirty ? 'Scan intake *' : 'Scan intake' },
          ]}
        />
      }
      footer={
        q.data ? (
          tab === 'events' ? (
            <SettingSaveBar key="events" info={events} label="Save templates" />
          ) : (
            <SettingSaveBar key="intake" info={intake} label="Save intake" />
          )
        ) : undefined
      }
    >
      <Loaded query={q}>
        {() => (
          <>
            {!channels.value.whatsapp ? (
              <Section>
                <Note tone="warning">
                  The WhatsApp notification channel is off, so no template messages are sent yet.
                  Switch it on in the Config centre once the Meta templates are approved.
                </Note>
                <Button label="Open Config centre" size="md" variant="ghost" onPress={openConfig} />
              </Section>
            ) : null}
            {tab === 'events' ? (
              <>
                <Note>
                  Each event uses an approved Meta template name and language. The template must
                  list its variables in the same order as the event. Users must also opt in and have
                  a verified mobile number.
                </Note>
                <SettingMeta info={events} onOpenConfig={openConfig} />
                <EventsForm info={events} />
              </>
            ) : (
              <>
                <Note>
                  A dentist with a verified mobile number sends a scan and a note, for example
                  “crown 36 rush”. It becomes a draft order with the file attached and a link to
                  finish it.
                </Note>
                <SettingMeta info={intake} onOpenConfig={openConfig} />
                <IntakeForm info={intake} />
              </>
            )}
          </>
        )}
      </Loaded>
    </AdminPage>
  );
}
