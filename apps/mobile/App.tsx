import { useCallback, useEffect, useState } from 'react';
import { AppState, StatusBar, type AppStateStatus } from 'react-native';
import * as Updates from 'expo-updates';
import { useUpdates } from 'expo-updates';
import { AppProviders } from './src/providers/AppProviders';
import { RootNavigator } from './src/navigation/RootNavigator';
import { SplashScreen } from './src/screens/splash/SplashScreen';
import { ForceUpdateScreen } from './src/screens/update/ForceUpdateScreen';
import { useAuth } from './src/providers/AuthProvider';
import { ensureOtaRolloutBucket } from './src/lib/ota';
import { checkAppVersion, gateOf, type VersionCheckResult } from './src/lib/appVersion';
import { UpdateBanner } from './src/components/UpdateBanner';
import { installGlobalErrorHandler } from './src/lib/errorReporting';
import { initAnalytics } from './src/lib/analytics';
import { initI18n, useI18n } from './src/i18n';
import { applyDevHowto } from './src/lib/devHowto';

installGlobalErrorHandler();
initAnalytics();
// Saved / device language + RTL direction before the first render.
initI18n();
applyDevHowto();

/**
 * App shell — the earlier app App.tsx, trimmed to what DentaCarve needs:
 *  - animated JS splash on cold start (session restores underneath)
 *  - OTA: apply a downloaded update ONLY while the splash is up (never yank
 *    the JS context mid-session — e.g. during an upload or payment)
 *  - version gate (GET /v1/app/version-check on launch + every foreground):
 *    soft = dismissible banner once per session, force = full-screen block
 *    (dev builds get a "continue" escape hatch), never on a network error
 */
function Shell() {
  const { state } = useAuth();
  const { locale } = useI18n();
  const [splashDone, setSplashDone] = useState(false);
  const { isUpdatePending } = useUpdates();

  useEffect(() => {
    void ensureOtaRolloutBucket();
  }, []);

  useEffect(() => {
    if (splashDone) return;
    if (isUpdatePending && Updates.isEnabled) Updates.reloadAsync().catch(() => undefined);
  }, [isUpdatePending, splashDone]);

  const [versionInfo, setVersionInfo] = useState<VersionCheckResult | null>(null);
  const [softDismissed, setSoftDismissed] = useState(false);
  const [devBypass, setDevBypass] = useState(false);
  const runVersionCheck = useCallback(async () => {
    const result = await checkAppVersion();
    // Keep the last good answer on a network error (null) — never un-gate offline.
    if (result) setVersionInfo(result);
  }, []);
  useEffect(() => {
    void runVersionCheck();
    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      if (s === 'active') void runVersionCheck();
    });
    return () => sub.remove();
  }, [runVersionCheck]);

  const gate = gateOf(versionInfo);
  if (gate === 'force' && versionInfo && !devBypass) {
    return (
      <ForceUpdateScreen
        storeUrl={versionInfo.native.storeUrl}
        message={versionInfo.native.message}
        version={versionInfo.native.latestVersionName}
        onContinueDev={__DEV__ ? () => setDevBypass(true) : undefined}
      />
    );
  }
  if (!splashDone)
    return <SplashScreen ready={state.status !== 'loading'} onDone={() => setSplashDone(true)} />;
  return (
    <>
      {/* Keyed by language: a switch re-renders every screen (navigation state is restored). */}
      <RootNavigator key={locale} />
      {gate === 'soft' && versionInfo && !softDismissed ? (
        <UpdateBanner
          version={versionInfo.native.latestVersionName}
          message={versionInfo.native.message}
          storeUrl={versionInfo.native.storeUrl}
          onDismiss={() => setSoftDismissed(true)}
        />
      ) : null}
    </>
  );
}

export default function App() {
  return (
    <AppProviders>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <Shell />
    </AppProviders>
  );
}
