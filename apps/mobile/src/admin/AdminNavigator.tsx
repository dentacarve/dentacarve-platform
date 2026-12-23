import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Button } from '../components/ui';
import { color } from '../theme';
import { useAdminAuth } from './AdminAuthProvider';
import { AdminLoginScreen } from './AdminLoginScreen';
import { AdminMenuScreen } from './AdminMenuScreen';
import { AdminPage, Empty, Loading, ToastHost } from './kit';
import { ADMIN_MENU, type AdminSection } from './menu';
import { hasAny } from './session';
import type { AdminStackParamList } from './types';
import { AiScreen } from './screens/AiScreen';
import { AnalyticsScreen } from './screens/AnalyticsScreen';
import { AuditScreen } from './screens/AuditScreen';
import { CaseAdminScreen } from './screens/CaseAdminScreen';
import { CaseTypesScreen } from './screens/CaseTypesScreen';
import { CasesScreen } from './screens/CasesScreen';
import { ChatThreadScreen } from './screens/ChatThreadScreen';
import { ChatsScreen } from './screens/ChatsScreen';
import { ConfigScreen } from './screens/ConfigScreen';
import { CreditPacksScreen } from './screens/CreditPacksScreen';
import { DesignersScreen } from './screens/DesignersScreen';
import { ExpensesScreen } from './screens/ExpensesScreen';
import { IntegrationsScreen } from './screens/IntegrationsScreen';
import { InvoicesScreen } from './screens/InvoicesScreen';
import { MonitoringScreen } from './screens/MonitoringScreen';
import { OrgsScreen } from './screens/OrgsScreen';
import { OverviewScreen } from './screens/OverviewScreen';
import { PaymentRoutingScreen } from './screens/PaymentRoutingScreen';
import { PaymentsScreen } from './screens/PaymentsScreen';
import { PlansScreen } from './screens/PlansScreen';
import { PricingScreen } from './screens/PricingScreen';
import { PushScreen } from './screens/PushScreen';
import { ReleasesScreen } from './screens/ReleasesScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { RolesScreen } from './screens/RolesScreen';
import { SocialScreen } from './screens/SocialScreen';
import { TemplatesScreen } from './screens/TemplatesScreen';
import { TiersScreen } from './screens/TiersScreen';
import { TrustedDevicesScreen } from './screens/TrustedDevicesScreen';
import { UsersScreen } from './screens/UsersScreen';
import { WhatsAppScreen } from './screens/WhatsAppScreen';
import { WorkflowScreen } from './screens/WorkflowScreen';

const Stack = createNativeStackNavigator<AdminStackParamList>();

const SECTIONS: Record<AdminSection, () => React.JSX.Element> = {
  Overview: OverviewScreen,
  Monitoring: MonitoringScreen,
  Cases: CasesScreen,
  Designers: DesignersScreen,
  Chats: ChatsScreen,
  Payments: PaymentsScreen,
  Invoices: InvoicesScreen,
  PaymentRouting: PaymentRoutingScreen,
  CreditPacks: CreditPacksScreen,
  Reports: ReportsScreen,
  Expenses: ExpensesScreen,
  Analytics: AnalyticsScreen,
  Config: ConfigScreen,
  CaseTypes: CaseTypesScreen,
  Tiers: TiersScreen,
  Pricing: PricingScreen,
  Workflow: WorkflowScreen,
  Plans: PlansScreen,
  Templates: TemplatesScreen,
  WhatsApp: WhatsAppScreen,
  Integrations: IntegrationsScreen,
  Ai: AiScreen,
  Releases: ReleasesScreen,
  Push: PushScreen,
  Social: SocialScreen,
  Orgs: OrgsScreen,
  Users: UsersScreen,
  Roles: RolesScreen,
  TrustedDevices: TrustedDevicesScreen,
  Audit: AuditScreen,
};

/**
 * The admin area. Opened only from the hidden entry (AdminEntry.tsx); shows the
 * staff sign-in first, then the same sections as the website, by permission.
 */
export function AdminNavigator() {
  const { state, restore } = useAdminAuth();
  useEffect(() => {
    void restore();
  }, [restore]);

  let body: React.JSX.Element;
  if (state.status === 'loading')
    body = (
      <AdminPage title="Admin">
        <Loading />
      </AdminPage>
    );
  else if (state.status === 'offline')
    body = (
      <AdminPage title="Admin">
        <Empty title="Cannot reach the server" body="Check your connection and try again." />
        <Button label="Try again" onPress={() => void restore()} />
      </AdminPage>
    );
  else if (state.status === 'signedOut') body = <AdminLoginScreen />;
  else
    body = (
      <Stack.Navigator
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }}
      >
        <Stack.Screen name="Menu" component={AdminMenuScreen} />
        {ADMIN_MENU.filter((m) => hasAny(state.permissions, m.permissions)).map((m) => (
          <Stack.Screen key={m.screen} name={m.screen} component={SECTIONS[m.screen]} />
        ))}
        {hasAny(state.permissions, 'case.view.all') ? (
          <Stack.Screen name="CaseAdmin" component={CaseAdminScreen} />
        ) : null}
        {hasAny(state.permissions, 'chat.moderate') ? (
          <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
        ) : null}
      </Stack.Navigator>
    );
  return (
    // The console is English: left to right even when the app is in Arabic.
    <View style={styles.root}>
      {body}
      <ToastHost />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, direction: 'ltr' } });
