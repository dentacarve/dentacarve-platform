import { useCallback, useEffect, useState } from 'react';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useQueryClient } from '@tanstack/react-query';
import { color } from '../theme';
import { useAuth } from '../providers/AuthProvider';
import {
  handlePushTap,
  installForegroundMessageHandler,
  installPushTapHandlers,
  type ForegroundPush,
  type PushTapPayload,
} from '../lib/push';
import type { RootStackParamList, TabParamList } from './types';
import { navigationRef } from './navigationRef';
import { useDeepLinks } from './useDeepLinks';
import { TabBar } from './TabBar';
import { initialTab, isTabGated, newTabAction, shellMode, type ShellMode } from './guestGate';
import { HomeScreen } from '../screens/home/HomeScreen';
import { SignInPromptScreen } from '../screens/home/SignInPromptScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { OnboardingScreen } from '../screens/auth/OnboardingScreen';
import { CasesScreen } from '../screens/cases/CasesScreen';
import { CaseDetailScreen } from '../screens/cases/CaseDetailScreen';
import { CaseChatScreen } from '../screens/chat/CaseChatScreen';
import { PreviewScreen } from '../screens/cases/PreviewScreen';
import { RequestChangesScreen } from '../screens/cases/RequestChangesScreen';
import { PaymentScreen } from '../screens/cases/PaymentScreen';
import { NewOrderScreen } from '../screens/order/NewOrderScreen';
import { BankTransferScreen } from '../screens/payments/BankTransferScreen';
import { PaymentStatusScreen } from '../screens/payments/PaymentStatusScreen';
import { PlanScreen } from '../screens/account/PlanScreen';
import { InvoicesScreen } from '../screens/account/InvoicesScreen';
import { PdfViewerScreen } from '../screens/account/PdfViewerScreen';
import { StatementsScreen } from '../screens/account/StatementsScreen';
import { AlertsScreen } from '../screens/alerts/AlertsScreen';
import { AccountScreen } from '../screens/account/AccountScreen';
import { DeleteAccountScreen } from '../screens/account/DeleteAccountScreen';
import { NotificationPreferencesScreen } from '../screens/account/NotificationPreferencesScreen';
import { ConnectedScannersScreen } from '../screens/account/ConnectedScannersScreen';
import { AdminNavigator } from '../admin/AdminNavigator';
import { flushPendingConsent, recordSignupConsent } from '../lib/privacy';
import { api } from '../lib/api';
import { legal } from '../config/legal';
import { Alert, Linking } from 'react-native';
import { InAppBanner } from '../components/InAppBanner';
import { AnalyticsConsentPrompt } from '../components/AnalyticsConsentPrompt';
import { trackScreen } from '../lib/analytics';
import { OfflineBanner } from '../components/OfflineBanner';
import { env } from '../config/env';
import { registerNavStateGetter, t, takePendingNavState } from '../i18n';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: color.bg,
    card: color.surface,
    text: color.ink,
    border: color.border,
    primary: color.primary,
    notification: color.accent,
  },
};

function NewPlaceholder() {
  return null;
}

/**
 * Bottom tabs: Home · Cases (dashboard) · New · Alerts · Account.
 * Guests ("Skip for now") get the same bar; every tab but Home shows a
 * sign-in prompt instead of its screen (rules in ./guestGate).
 */
function MainTabs() {
  const { state, skippedLogin } = useAuth();
  const mode: ShellMode = shellMode(state.status, skippedLogin);
  const gated = (tab: 'Cases' | 'New' | 'Alerts' | 'Account') => isTabGated(mode, tab);
  return (
    <Tabs.Navigator
      initialRouteName={initialTab(mode)}
      screenOptions={{ headerShown: false }}
      tabBar={(p) => <TabBar {...p} />}
    >
      <Tabs.Screen name="Home" component={HomeScreen} />
      <Tabs.Screen name="Cases" component={gated('Cases') ? SignInPromptScreen : CasesScreen} />
      <Tabs.Screen
        name="New"
        component={gated('New') ? SignInPromptScreen : NewPlaceholder}
        listeners={({ navigation }) => ({
          tabPress: (e) => {
            if (newTabAction(mode) === 'showPrompt') return;
            e.preventDefault();
            navigation.getParent()?.navigate('NewOrder');
          },
        })}
      />
      <Tabs.Screen name="Alerts" component={gated('Alerts') ? SignInPromptScreen : AlertsScreen} />
      <Tabs.Screen
        name="Account"
        component={gated('Account') ? SignInPromptScreen : AccountScreen}
      />
    </Tabs.Navigator>
  );
}

export function RootNavigator() {
  const { state, skippedLogin } = useAuth();
  const mode = shellMode(state.status, skippedLogin);
  const qc = useQueryClient();
  const [banner, setBanner] = useState<ForegroundPush | null>(null);
  // Language switch re-mounts this navigator (App.tsx keys it by locale): restore where the user was.
  const [initialNavState] = useState(takePendingNavState);
  useEffect(() => {
    registerNavStateGetter(() =>
      navigationRef.isReady() ? navigationRef.getRootState() : undefined,
    );
    return () => registerNavStateGetter(null);
  }, []);
  // The analytics question waits until the terms question (if any) is answered: one pop-up at a time.
  const [termsSettled, setTermsSettled] = useState(false);
  const promptSignIn = useCallback(() => {
    // Guests browse Home; a case link needs a session, so ask them to sign in.
    if (mode === 'guest' && navigationRef.isReady()) navigationRef.navigate('Login');
  }, [mode]);
  const { onNavigationReady } = useDeepLinks(state.status === 'signedIn', promptSignIn);

  const routePush = useCallback((p: PushTapPayload) => {
    if (handlePushTap(p)) return; // admin broadcast: open receipt + its link
    if (!navigationRef.isReady()) return;
    if (p.caseId) navigationRef.navigate('CaseDetail', { caseId: p.caseId });
    else navigationRef.navigate('Main', { screen: 'Alerts' });
  }, []);

  useEffect(() => {
    // Consent captured at sign-up but not yet stored (offline / endpoint not live): retry once signed in.
    setTermsSettled(false);
    if (state.status !== 'signedIn') return;
    let live = true;
    const settled = () => {
      if (live) setTermsSettled(true);
    };
    void (async () => {
      await flushPendingConsent();
      // Existing users (invited, or signed up before consent capture) and
      // policy-version bumps: ask once to accept the current Terms + Privacy.
      try {
        const c = await api().me.getConsents();
        if (!c.needsAcceptance) return settled();
        const marketing = !!c.current.find((x) => x.kind === 'MARKETING')?.granted;
        Alert.alert(
          t('common.consent.title'),
          t('common.consent.body', { brand: env.brandName }),
          [
            {
              text: t('common.consent.readPrivacy'),
              onPress: () => void Linking.openURL(legal.privacyUrl),
            },
            {
              text: t('common.consent.readTerms'),
              onPress: () => void Linking.openURL(legal.termsUrl),
            },
            {
              text: t('common.consent.accept'),
              style: 'default',
              onPress: () => {
                void recordSignupConsent(marketing);
                settled();
              },
            },
          ],
          { cancelable: false },
        );
      } catch {
        /* offline / older API: ask next launch */
        settled();
      }
    })();
    return () => {
      live = false;
    };
  }, [state.status]);

  useEffect(() => {
    if (state.status !== 'signedIn') return;
    const offTap = installPushTapHandlers(routePush);
    const offFg = installForegroundMessageHandler((m) => {
      setBanner(m);
      void qc.invalidateQueries();
    });
    return () => {
      offTap();
      offFg();
    };
  }, [state.status, routePush, qc]);

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={navTheme}
      initialState={initialNavState}
      onReady={() => {
        onNavigationReady();
        trackScreen(navigationRef.getCurrentRoute()?.name);
      }}
      onStateChange={() => trackScreen(navigationRef.getCurrentRoute()?.name)}
    >
      <Stack.Navigator
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }}
      >
        {/* navigationKey: the full-screen and modal Login are different screens, so
            "Skip for now" (login → guest) drops the full-screen one and shows Main. */}
        {mode === 'login' || mode === 'loading' ? (
          <Stack.Screen name="Login" navigationKey="login-root" component={LoginScreen} />
        ) : mode === 'guest' ? (
          <>
            <Stack.Screen name="Main" component={MainTabs} />
            <Stack.Screen
              name="Login"
              navigationKey="login-modal"
              component={LoginScreen}
              options={{ presentation: 'modal' }}
            />
          </>
        ) : mode === 'onboarding' ? (
          <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        ) : (
          <>
            <Stack.Screen name="Main" component={MainTabs} />
            <Stack.Screen name="CaseDetail" component={CaseDetailScreen} />
            <Stack.Screen name="CaseChat" component={CaseChatScreen} />
            {/* No swipe-back: sideways drags rotate the 3D model. */}
            <Stack.Screen
              name="Preview"
              component={PreviewScreen}
              options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}
            />
            <Stack.Screen
              name="RequestChanges"
              component={RequestChangesScreen}
              options={{ presentation: 'modal' }}
            />
            <Stack.Screen
              name="Payment"
              component={PaymentScreen}
              options={{ presentation: 'modal' }}
            />
            <Stack.Screen name="BankTransfer" component={BankTransferScreen} />
            <Stack.Screen
              name="PaymentStatus"
              component={PaymentStatusScreen}
              options={{ gestureEnabled: false }}
            />
            <Stack.Screen name="Plan" component={PlanScreen} />
            <Stack.Screen name="Invoices" component={InvoicesScreen} />
            <Stack.Screen name="Statements" component={StatementsScreen} />
            <Stack.Screen name="PdfViewer" component={PdfViewerScreen} />
            <Stack.Screen
              name="NewOrder"
              component={NewOrderScreen}
              options={{ presentation: 'fullScreenModal' }}
            />
            <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} />
            <Stack.Screen
              name="NotificationPreferences"
              component={NotificationPreferencesScreen}
            />
            <Stack.Screen name="ConnectedScanners" component={ConnectedScannersScreen} />
          </>
        )}
        {/* In every mode: staff do not need a customer account to open it. */}
        <Stack.Screen name="Admin" component={AdminNavigator} />
      </Stack.Navigator>
      <OfflineBanner />
      <AnalyticsConsentPrompt enabled={state.status === 'signedIn' && termsSettled} />
      {banner ? (
        <InAppBanner
          title={banner.title}
          body={banner.body}
          onPress={() => {
            if (banner.tap) routePush(banner.tap);
            setBanner(null);
          }}
          onDismiss={() => setBanner(null)}
        />
      ) : null}
    </NavigationContainer>
  );
}
