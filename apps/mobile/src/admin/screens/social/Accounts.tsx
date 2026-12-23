import { useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { SOCIAL_INFO, type SocialAccountDto } from '@dd/shared';
import { Button } from '../../../components/ui';
import type { Tone } from '../../../theme';
import { ago, num } from '../../format';
import { Actions, AdminPage, ConfirmSheet, KV, Loaded, Note, RowCard, useAction } from '../../kit';
import { ACCOUNTS, socialAdmin, type SocialFrame } from './api';

const STATUS: Record<SocialAccountDto['status'], { label: string; tone: Tone }> = {
  NOT_SET_UP: { label: 'Not set up', tone: 'neutral' },
  READY: { label: 'Ready to connect', tone: 'review' },
  CONNECTED: { label: 'Connected', tone: 'success' },
  RECONNECT: { label: 'Connect again', tone: 'warning' },
};

export function Accounts(frame: SocialFrame) {
  const { run, busy } = useAction();
  const [leaving, setLeaving] = useState<SocialAccountDto | null>(null);
  const q = useQuery({ queryKey: ACCOUNTS, queryFn: socialAdmin.accounts });

  // The sign-in happens in the browser: look again when the app is back in front.
  const { refetch } = q;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refetch();
    });
    return () => sub.remove();
  }, [refetch]);

  const connect = (a: SocialAccountDto) =>
    void run(`connect-${a.platform}`, async () => {
      const { authorizeUrl } = await socialAdmin.connect(a.platform);
      await Linking.openURL(authorizeUrl);
    });

  return (
    <AdminPage {...frame} onRefresh={() => q.refetch()}>
      <Loaded query={q}>
        {(accounts) =>
          accounts.map((a) => {
            const info = SOCIAL_INFO[a.platform];
            const signedIn = a.status === 'CONNECTED' || a.status === 'RECONNECT';
            return (
              <RowCard
                key={a.platform}
                title={info.name}
                subtitle={signedIn ? (a.handle ?? a.name) : null}
                chip={STATUS[a.status]}
              >
                <Note>{info.note}</Note>
                {signedIn && a.followers !== null ? (
                  <KV
                    label={a.statsAt ? `Followers (${ago(a.statsAt)})` : 'Followers'}
                    value={num(a.followers)}
                  />
                ) : null}
                {a.lastError ? <Note tone="danger">{a.lastError}</Note> : null}
                {a.status === 'NOT_SET_UP' ? (
                  <Note tone="warning">
                    Add the app keys on the website first: Admin, Social media.
                  </Note>
                ) : (
                  <Actions>
                    {a.status !== 'CONNECTED' ? (
                      <Button
                        label={a.status === 'RECONNECT' ? 'Connect again' : 'Connect'}
                        size="md"
                        loading={busy === `connect-${a.platform}`}
                        onPress={() => connect(a)}
                      />
                    ) : (
                      <Button
                        label="Refresh"
                        size="md"
                        variant="ghost"
                        loading={busy === `refresh-${a.platform}`}
                        onPress={() =>
                          void run(
                            `refresh-${a.platform}`,
                            () => socialAdmin.refreshAccount(a.platform),
                            { success: `${info.name} is up to date`, invalidate: [ACCOUNTS] },
                          )
                        }
                      />
                    )}
                    {signedIn && a.profileUrl ? (
                      <Button
                        label="Open profile"
                        size="md"
                        variant="ghost"
                        onPress={() =>
                          void Linking.openURL(a.profileUrl ?? '').catch(() => undefined)
                        }
                      />
                    ) : null}
                    {signedIn ? (
                      <Button
                        label="Disconnect"
                        size="md"
                        variant="ghost"
                        onPress={() => setLeaving(a)}
                      />
                    ) : null}
                  </Actions>
                )}
              </RowCard>
            );
          })
        }
      </Loaded>
      <ConfirmSheet
        open={!!leaving}
        onClose={() => setLeaving(null)}
        requireReason={false}
        danger
        title={`Disconnect ${leaving ? SOCIAL_INFO[leaving.platform].name : ''}?`}
        description="DentaCarve forgets the sign-in, so scheduled posts for it will fail. Posts already published stay online. You can connect again at any time."
        confirmLabel="Disconnect"
        onConfirm={async () => {
          if (leaving)
            await run('disconnect', () => socialAdmin.disconnect(leaving.platform), {
              success: `${SOCIAL_INFO[leaving.platform].name} disconnected`,
              invalidate: [ACCOUNTS],
              rethrow: true,
            });
        }}
      />
    </AdminPage>
  );
}
