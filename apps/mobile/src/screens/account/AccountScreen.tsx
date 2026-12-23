import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  Bell,
  Building2,
  ChartNoAxesColumn,
  ChevronRight,
  CloudDownload,
  Coins,
  FileDown,
  FileText,
  LifeBuoy,
  LogOut,
  Mail,
  Phone,
  ReceiptText,
  ScanLine,
  Server,
  ShieldCheck,
  Smartphone,
  Star,
  Trash2,
} from 'lucide-react-native';
import { reviewConfig, storeReviewUrl } from '../../config/reviews';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import * as Sharing from 'expo-sharing';
import * as Updates from 'expo-updates';
import { maskEmail, maskPhone } from '@dd/shared';
import { Card, Chip, GradientHeader, Text } from '../../components/ui';
import { LanguageSetting } from '../../components/LanguagePicker';
import { AdminEntry } from '../../admin/AdminEntry';
import { LogoMark } from '../../components/ui/Logo';
import { useOrgs, useSubscription } from '../../hooks/queries';
import { formatCredits } from '../../lib/paymentState';
import { otaChannel, runtimeVersion, versionLabel } from '../../lib/appInfo';
import { devSettings } from '../../lib/devSettings';
import { resetMockDb } from '../../lib/mock/mockServer';
import { isPushConfigured } from '../../lib/push';
import { useAuth } from '../../providers/AuthProvider';
import { env } from '../../config/env';
import { legal } from '../../config/legal';
import {
  daysUntil,
  exportView,
  getDeletionStatus,
  latestExport,
  marketingOptIn,
  setMarketingConsent,
  startExport,
} from '../../lib/privacy';
import { downloadUrlToCache } from '../../lib/download';
import {
  getAnalyticsConsent,
  setAnalyticsConsent,
  subscribeAnalyticsConsent,
} from '../../lib/analytics';
import { isApiError } from '../../lib/api';
import { color, HIT, spacing } from '../../theme';
import { flipX, tDynamic, useI18n, type Locale } from '../../i18n';

export function AccountScreen() {
  const insets = useSafeAreaInsets();
  const { state, signOut } = useAuth();
  const { t, locale } = useI18n();
  const me = state.me;
  const nav = useNavigation();
  const { data: orgs } = useOrgs();
  const org = orgs?.[0];
  const { data: sub } = useSubscription();
  const [mock, setMock] = useState(devSettings.isMock());
  const [exporting, setExporting] = useState(false);
  const qc = useQueryClient();
  const exp = useQuery({
    queryKey: ['me', 'export'],
    queryFn: latestExport,
    retry: 0,
    // Keep polling while an export is being prepared.
    refetchInterval: (q) => (q.state.data?.status === 'QUEUED' ? 4_000 : false),
  });
  const expView = exportView(exp.data);
  const consents = useQuery({
    queryKey: ['me', 'consents'],
    queryFn: () => api().me.getConsents(),
    retry: 0,
  });
  const marketing = marketingOptIn(consents.data);
  // Usage analytics: device choice (default off), recorded via /v1/me/consents.
  const [analyticsOn, setAnalyticsOn] = useState(!!getAnalyticsConsent()?.analytics);
  useEffect(() => subscribeAnalyticsConsent((c) => setAnalyticsOn(!!c?.analytics)), []);
  const deletion = useQuery({
    queryKey: ['me', 'deletion-request'],
    queryFn: getDeletionStatus,
    retry: 0,
    staleTime: 60_000,
  });
  const deletionPending = deletion.data?.state === 'PENDING';
  // Developer switches (demo data, OTA channel) are hidden in store builds from main.
  const showDevTools = __DEV__ || env.gitBranch !== 'main' || mock;
  useEffect(() => devSettings.subscribe(() => setMock(devSettings.isMock())), []);

  const initials = (me?.name ?? '?')
    .replace(/^Dr\.?\s+/i, '')
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  async function checkUpdate() {
    if (!Updates.isEnabled) {
      Alert.alert(t('account.main.updatesTitle'), t('account.main.updatesOff'));
      return;
    }
    try {
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) {
        Alert.alert(
          t('account.main.upToDate'),
          t('account.main.latestBundle', { channel: otaChannel() }),
        );
        return;
      }
      await Updates.fetchUpdateAsync();
      Alert.alert(t('account.main.updateReady'), t('account.main.restartToApply'), [
        { text: t('common.language.restartLater'), style: 'cancel' },
        { text: t('account.main.restart'), onPress: () => void Updates.reloadAsync() },
      ]);
    } catch (e) {
      Alert.alert(t('account.main.updateFailed'), e instanceof Error ? e.message : String(e));
    }
  }

  /** Async personal-data export: start (or reuse a ready one) → download the ZIP → share sheet. */
  async function exportData() {
    setExporting(true);
    try {
      let v = expView;
      if (v.kind !== 'ready' && v.kind !== 'pending') {
        const e = await startExport();
        qc.setQueryData(['me', 'export'], e);
        v = exportView(e);
      }
      if (v.kind === 'pending') {
        Alert.alert(t('account.main.exportPreparingTitle'), t('account.main.exportPreparingBody'));
        return;
      }
      if (v.kind === 'failed') {
        Alert.alert(t('account.main.exportFailed'), v.message ?? t('account.main.tryLater'));
        return;
      }
      if (v.kind !== 'ready') return;
      const file = await downloadUrlToCache(
        v.url,
        `dentacarve-data-${new Date().toISOString().slice(0, 10)}.zip`,
      );
      if (await Sharing.isAvailableAsync())
        await Sharing.shareAsync(file.uri, {
          dialogTitle: t('account.main.exportDialogTitle'),
          UTI: 'public.zip-archive',
          mimeType: 'application/zip',
        });
    } catch (e) {
      Alert.alert(
        t('account.main.exportError'),
        isApiError(e) ? e.message : t('account.common.checkConnection'),
      );
    } finally {
      setExporting(false);
    }
  }

  async function toggleMarketing(v: boolean) {
    try {
      await setMarketingConsent(v);
      await qc.invalidateQueries({ queryKey: ['me', 'consents'] });
    } catch (e) {
      Alert.alert(
        t('account.common.saveFailed'),
        isApiError(e) ? e.message : t('payments.pay.tryAgain'),
      );
    }
  }

  function confirmSignOut() {
    Alert.alert(t('account.main.signOutTitle'), t('account.main.signOutBody'), [
      { text: t('common.actions.cancel'), style: 'cancel' },
      { text: t('common.actions.signOut'), style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  function toggleMock(v: boolean) {
    Alert.alert(
      v ? t('account.main.toDemo') : t('account.main.toLive'),
      t('account.main.willSignOut'),
      [
        { text: t('common.actions.cancel'), style: 'cancel' },
        {
          text: t('account.main.switch'),
          onPress: async () => {
            await signOut();
            devSettings.setMock(v);
          },
        },
      ],
    );
  }

  return (
    <View style={styles.root}>
      <GradientHeader bottomPad={56}>
        <View style={styles.profile}>
          <View style={styles.avatar}>
            <Text variant="h3" weight="700" color={color.onAccent}>
              {initials}
            </Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="h3" color={color.onHero} numberOfLines={1} accessibilityRole="header">
              {me?.name ?? t('account.main.yourAccount')}
            </Text>
            <Text variant="small" color={color.onHeroMuted} numberOfLines={1}>
              {me?.memberships[0]?.organizationName ?? ''}
              {me?.memberships[0]?.roleCode
                ? ` · ${roleName(me.memberships[0].roleCode, locale)}`
                : ''}
            </Text>
          </View>
        </View>
      </GradientHeader>
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing[8] }]}
      >
        <Text variant="label" color={color.inkMuted} style={styles.label}>
          {t('account.main.organisation')}
        </Text>
        <Card style={styles.group}>
          <Row
            icon={<Building2 size={20} color={color.primary} />}
            title={org?.displayName ?? me?.memberships[0]?.organizationName ?? '—'}
            detail={
              org
                ? `${org.typeCode.charAt(0) + org.typeCode.slice(1).toLowerCase()} · ${org.countryCode} · ${t('account.main.billingCurrency', { currency: org.billingCurrency })}`
                : undefined
            }
          />
        </Card>

        <Text variant="label" color={color.inkMuted} style={styles.label}>
          {t('account.main.scanners')}
        </Text>
        <Card style={styles.group}>
          <Row
            icon={<ScanLine size={20} color={color.primary} />}
            title={t('account.scanners.title')}
            detail={t('account.main.scannersDetail')}
            onPress={() => nav.navigate('ConnectedScanners')}
          />
        </Card>

        <Text variant="label" color={color.inkMuted} style={styles.label}>
          {t('account.main.billing')}
        </Text>
        <Card style={styles.group}>
          <Row
            icon={<Coins size={20} color={color.primary} />}
            title={t('account.plan.title')}
            detail={
              sub
                ? `${sub.plan.name} · ${t('account.main.creditsLeft', { credits: formatCredits(sub.creditsBalanceCenti) })}`
                : t('account.main.payPerCase')
            }
            onPress={() => nav.navigate('Plan')}
          />
          <Row
            icon={<ReceiptText size={20} color={color.primary} />}
            title={t('account.invoices.title')}
            detail={t('account.main.invoicesDetail')}
            onPress={() => nav.navigate('Invoices')}
          />
          <Row
            icon={<FileText size={20} color={color.primary} />}
            title={t('account.statements.title')}
            detail={t('account.main.statementsDetail')}
            onPress={() => nav.navigate('Statements')}
          />
        </Card>

        <Text variant="label" color={color.inkMuted} style={styles.label}>
          {t('account.notifications.title')}
        </Text>
        <Card style={styles.group}>
          <Row
            icon={<Bell size={20} color={color.primary} />}
            title={t('account.main.notificationPrefs')}
            detail={t('account.main.notificationPrefsDetail')}
            onPress={() => nav.navigate('NotificationPreferences')}
          />
        </Card>

        <Text variant="label" color={color.inkMuted} style={styles.label}>
          {t('account.main.signInMethods')}
        </Text>
        <Card style={styles.group}>
          {(me?.identifiers ?? []).map((idf) => (
            <Row
              key={idf.id}
              icon={
                idf.type === 'PHONE' ? (
                  <Phone size={20} color={color.primary} />
                ) : (
                  <Mail size={20} color={color.primary} />
                )
              }
              title={idf.type === 'PHONE' ? maskPhone(idf.value) : maskEmail(idf.value)}
              detail={idf.isPrimary ? t('account.main.primary') : t('account.main.linked')}
              right={
                idf.verified ? (
                  <Chip label={t('account.main.verified')} tone="success" />
                ) : (
                  <Chip label={t('account.main.unverified')} tone="warning" />
                )
              }
            />
          ))}
        </Card>

        <Text variant="label" color={color.inkMuted} style={styles.label}>
          {t('account.main.privacyData')}
        </Text>
        <Card style={styles.group}>
          <Row
            icon={<FileDown size={20} color={color.primary} />}
            title={t('account.main.downloadData')}
            detail={
              expView.kind === 'ready'
                ? t('account.main.exportReady')
                : expView.kind === 'pending'
                  ? t('account.main.exportPreparing')
                  : t('account.main.exportContents')
            }
            onPress={exporting ? undefined : () => void exportData()}
            right={
              exporting || expView.kind === 'pending' ? (
                <ActivityIndicator color={color.primary} />
              ) : undefined
            }
          />
          <Row
            icon={<Mail size={20} color={color.primary} />}
            title={t('account.main.marketing')}
            detail={t('account.main.marketingDetail')}
            right={
              <Switch
                value={marketing}
                onValueChange={(v) => void toggleMarketing(v)}
                disabled={!consents.data}
                trackColor={{ true: color.accent, false: color.border }}
                thumbColor={color.surfaceRaised}
                accessibilityLabel={t('account.main.marketing')}
              />
            }
          />
          <Row
            icon={<ChartNoAxesColumn size={20} color={color.primary} />}
            title={t('account.main.analytics')}
            detail={t('account.main.analyticsDetail')}
            right={
              <Switch
                value={analyticsOn}
                onValueChange={(v) => {
                  setAnalyticsConsent({ analytics: v });
                }}
                trackColor={{ true: color.accent, false: color.border }}
                thumbColor={color.surfaceRaised}
                accessibilityLabel={t('account.main.analytics')}
                testID="analytics-toggle"
              />
            }
          />
          <Row
            icon={<Trash2 size={20} color={color.danger} />}
            title={t('account.delete.title')}
            detail={
              deletionPending
                ? t('account.main.deletionScheduled', {
                    days:
                      daysUntil(deletion.data?.scheduledFor ?? null) ?? deletion.data?.graceDays,
                  })
                : t('account.main.deleteDetail')
            }
            right={
              deletionPending ? <Chip label={t('account.main.pending')} tone="danger" /> : undefined
            }
            onPress={() => nav.navigate('DeleteAccount')}
          />
        </Card>

        <LanguageSetting />

        <Text variant="label" color={color.inkMuted} style={styles.label}>
          {t('account.main.legalSupport')}
        </Text>
        <Card style={styles.group}>
          <Row
            icon={<ShieldCheck size={20} color={color.primary} />}
            title={t('account.main.privacyPolicy')}
            detail={legal.privacyUrl.replace(/^https:\/\//, '')}
            onPress={() => void Linking.openURL(legal.privacyUrl)}
          />
          <Row
            icon={<FileText size={20} color={color.primary} />}
            title={t('account.main.terms')}
            detail={legal.termsUrl.replace(/^https:\/\//, '')}
            onPress={() => void Linking.openURL(legal.termsUrl)}
          />
          <Row
            icon={<LifeBuoy size={20} color={color.primary} />}
            title={t('account.main.help')}
            detail={legal.supportEmail}
            onPress={() => void Linking.openURL(`mailto:${legal.supportEmail}`)}
          />
          <Row
            icon={<Star size={20} color={color.primary} />}
            title={t('account.main.rate', { brand: env.brandName })}
            detail={
              Platform.OS === 'ios'
                ? t('account.main.reviewAppStore')
                : t('account.main.reviewPlay')
            }
            onPress={() => void Linking.openURL(storeReviewUrl(Platform.OS))}
          />
          {reviewConfig.googleReviewUrl ? (
            <Row
              icon={<Star size={20} color={color.primary} />}
              title={t('account.main.reviewGoogle')}
              detail={t('account.main.reviewGoogleDetail')}
              onPress={() => void Linking.openURL(reviewConfig.googleReviewUrl)}
            />
          ) : null}
        </Card>

        <Text variant="label" color={color.inkMuted} style={styles.label}>
          {t('account.main.app')}
        </Text>
        <Card style={styles.group}>
          <AdminEntry>
            <Row
              icon={<Smartphone size={20} color={color.primary} />}
              title={t('account.main.version')}
              detail={versionLabel()}
            />
          </AdminEntry>
          <Row
            icon={<CloudDownload size={20} color={color.primary} />}
            title={t('account.main.otaChannel')}
            detail={`${otaChannel()} · ${t('account.main.runtime', { version: runtimeVersion() || '1' })}`}
            onPress={checkUpdate}
          />
          {isPushConfigured() || showDevTools ? (
            <Row
              icon={<ShieldCheck size={20} color={color.primary} />}
              title={t('account.notifications.push')}
              detail={
                isPushConfigured() ? t('account.main.pushOn') : t('account.main.pushNotConfigured')
              }
            />
          ) : null}
          {showDevTools ? (
            <Row
              icon={<Server size={20} color={color.primary} />}
              title={t('account.main.demoMode')}
              detail={mock ? t('account.main.sampleData') : `API ${devSettings.apiBaseUrl()}`}
              right={
                <Switch
                  value={mock}
                  onValueChange={toggleMock}
                  trackColor={{ true: color.accent, false: color.border }}
                  thumbColor={color.surfaceRaised}
                  accessibilityLabel={t('account.main.demoMode')}
                />
              }
            />
          ) : null}
          {mock ? (
            <Row
              icon={<Server size={20} color={color.inkMuted} />}
              title={t('account.main.resetSample')}
              onPress={() => {
                resetMockDb();
                Alert.alert(t('account.main.sampleResetTitle'), t('account.main.sampleResetBody'), [
                  { text: t('common.actions.ok'), onPress: () => void signOut() },
                ]);
              }}
            />
          ) : null}
        </Card>

        <Pressable onPress={confirmSignOut} style={styles.signOut} accessibilityRole="button">
          <LogOut size={20} color={color.danger} />
          <Text variant="body" weight="700" color={color.danger}>
            {t('common.actions.signOut')}
          </Text>
        </Pressable>
        <View style={styles.brand}>
          <LogoMark size={28} />
          <Text variant="caption" color={color.inkMuted} align="center">
            {env.brandName} · {locale === 'en' ? env.tagline : t('common.tagline')}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function Row({
  icon,
  title,
  detail,
  right,
  onPress,
}: {
  icon: React.ReactNode;
  title: string;
  detail?: string;
  right?: React.ReactNode;
  onPress?: () => void;
}) {
  const body = (
    <View style={styles.row}>
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="body" weight="600" numberOfLines={1}>
          {title}
        </Text>
        {detail ? (
          <Text variant="caption" color={color.inkMuted} numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      {right ??
        (onPress ? <ChevronRight size={18} color={color.inkMuted} style={flipX()} /> : null)}
    </View>
  );
  return onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail ?? ''}`}
    >
      {body}
    </Pressable>
  ) : (
    body
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: color.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: spacing[4], gap: spacing[2] },
  label: { paddingHorizontal: 4, marginTop: spacing[3] },
  group: { paddingVertical: spacing[1] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: HIT + 12,
    paddingVertical: spacing[2],
  },
  signOut: {
    flexDirection: 'row',
    gap: spacing[2],
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: HIT + 8,
    marginTop: spacing[4],
  },
  brand: { alignItems: 'center', gap: spacing[2], marginTop: spacing[2] },
});

/** Role code → name in the app's language (unknown codes shown as words). */
function roleName(code: string, locale: Locale): string {
  return (
    tDynamic(`account.roles.${code}`, undefined, locale) ??
    code.replace(/^ORG_/, '').replace(/_/g, ' ').toLowerCase()
  );
}
