import { useState } from 'react';
import { Alert, View } from 'react-native';
import { CommonActions } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { LogOut } from 'lucide-react-native';
import { Button, Text } from '../components/ui';
import { color, spacing } from '../theme';
import { useAdminAuth, useCan } from './AdminAuthProvider';
import { AdminPage, Row, SearchField, Section, Stats } from './kit';
import { menuFor } from './menu';
import { adminApi } from './session';
import { useAdminNav } from './useAdminNav';

/** First admin screen: today's numbers, then every section this person may open. */
export function AdminMenuScreen() {
  const nav = useAdminNav();
  const { state, signOut } = useAdminAuth();
  const [q, setQ] = useState('');
  const canCases = useCan('case.view.all');
  const canPay = useCan(['payment.verify', 'payment.view']);
  const kpis = useQuery({
    queryKey: ['admin', 'kpis', 14],
    queryFn: () => adminApi().admin.dashboard({ days: 14 }),
  });
  const groups = menuFor(state.permissions)
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => i.label.toLowerCase().includes(q.trim().toLowerCase())),
    }))
    .filter((g) => g.items.length);
  const k = kpis.data;

  return (
    <AdminPage
      title="Admin"
      subtitle={state.me?.name ?? undefined}
      onRefresh={() => kpis.refetch()}
      below={<SearchField value={q} onChangeText={setQ} placeholder="Find a section" />}
    >
      {k && !q ? (
        <Stats
          items={[
            {
              label: 'SLA at risk',
              value: String(k.sla.atRisk),
              note: `${k.sla.breached} late`,
              warn: k.sla.atRisk + k.sla.breached > 0,
              onPress: canCases ? () => nav.navigate('Cases') : undefined,
            },
            {
              label: 'Bank transfers to verify',
              value: String(k.pendingBankTransfers),
              warn: k.pendingBankTransfers > 0,
              onPress: canPay ? () => nav.navigate('Payments') : undefined,
            },
          ]}
        />
      ) : null}
      {groups.map((g) => (
        <Section key={g.group} title={g.group}>
          <View>
            {g.items.map((i) => (
              <Row
                key={i.screen}
                title={i.label}
                icon={<i.icon size={20} color={color.primary} />}
                onPress={() => nav.dispatch(CommonActions.navigate(i.screen))}
              />
            ))}
          </View>
        </Section>
      ))}
      {!groups.length ? (
        <Text variant="small" color={color.inkMuted} align="center">
          No section with that name
        </Text>
      ) : null}
      <View style={{ paddingTop: spacing[2] }}>
        <Button
          label="Sign out of admin"
          variant="ghost"
          icon={<LogOut size={18} color={color.link} />}
          onPress={() =>
            Alert.alert('Sign out of admin?', 'You stay signed in to the rest of the app.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
            ])
          }
        />
      </View>
    </AdminPage>
  );
}
