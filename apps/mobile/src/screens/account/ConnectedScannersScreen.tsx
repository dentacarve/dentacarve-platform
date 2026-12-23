import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Copy, FileBox, Link2, RefreshCw, ScanLine, Unplug } from 'lucide-react-native';
import type { ConnectorInfo, ScannerConnectionDto, ScannerImportDto } from '@dd/shared';
import { DetailHeader } from '../../components/DetailHeader';
import { Button, Card, Chip, Text, TextField } from '../../components/ui';
import {
  useConnectScanner,
  useDisconnectScanner,
  useIgnoreImport,
  useImportToCase,
  useRotateInboundAddress,
  useScannerConnections,
  useScannerConnectors,
  useScannerImports,
  useShareLinkImport,
  useSimulateMockScan,
  useSyncScanner,
} from '../../hooks/scannerQueries';
import { usePullRefresh } from '../../hooks/usePullRefresh';
import { isApiError } from '../../lib/api';
import { copyText } from '../../lib/clipboard';
import { formatDateTime, formatFileSize, teethLabel } from '../../lib/format';
import {
  canCreateOrder,
  connectionStatusView,
  connectorAction,
  importStatusView,
  parseTeethInput,
} from '../../lib/scannerLogic';
import { color, HIT, radius, spacing } from '../../theme';
import { t as tr, useI18n } from '../../i18n';

/** Deep link the OAuth providers send the user back to (handled by the API callback, then the app). */
const OAUTH_REDIRECT = 'dentacarve://scanners';

const failMsg = (e: unknown) => (isApiError(e) ? e.message : tr('account.common.checkConnection'));

/**
 * Phase 4 (integrations-ai): link scanner clouds, paste share links, and turn
 * imported scans into draft orders.
 */
export function ConnectedScannersScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const nav = useNavigation();
  const connectors = useScannerConnectors();
  const connections = useScannerConnections();
  const imports = useScannerImports();
  const pull = usePullRefresh(async () => {
    await Promise.all([connectors.refetch(), connections.refetch(), imports.refetch()]);
  });

  const connect = useConnectScanner();
  const disconnect = useDisconnectScanner();
  const sync = useSyncScanner();
  const simulate = useSimulateMockScan();
  const rotate = useRotateInboundAddress();
  const shareLink = useShareLinkImport();
  const toCase = useImportToCase();
  const ignore = useIgnoreImport();

  /** Email-in address revealed once (connect / rotate) — kept only in screen state. */
  const [revealed, setRevealed] = useState<{ connectionId: string; address: string } | null>(null);
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  /** Import awaiting teeth before "Create order". */
  const [teethFor, setTeethFor] = useState<string | null>(null);
  const [teethText, setTeethText] = useState('');
  const [teethError, setTeethError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Back from the scanner's OAuth page in the browser: pick up the new connection.
  const refetchConnections = connections.refetch;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refetchConnections();
    });
    return () => sub.remove();
  }, [refetchConnections]);

  const conns = (connections.data ?? []).filter((c) => c.status !== 'DISCONNECTED');

  async function onConnect(c: ConnectorInfo) {
    setBusyId(c.code);
    try {
      const res = await connect.mutateAsync(
        c.auth === 'OAUTH2'
          ? { connector: c.code, redirectUri: OAUTH_REDIRECT }
          : { connector: c.code },
      );
      if (res.authorizeUrl) {
        await Linking.openURL(res.authorizeUrl);
        return;
      }
      if (res.connection?.inboundAddress)
        setRevealed({ connectionId: res.connection.id, address: res.connection.inboundAddress });
    } catch (e) {
      Alert.alert(t('account.scanners.connectFailed', { name: c.name }), failMsg(e));
    } finally {
      setBusyId(null);
    }
  }

  function onDisconnect(c: ScannerConnectionDto) {
    Alert.alert(
      t('account.scanners.disconnectTitle', { name: c.connectorName }),
      t('account.scanners.disconnectBody'),
      [
        { text: t('common.actions.cancel'), style: 'cancel' },
        {
          text: t('account.scanners.disconnect'),
          style: 'destructive',
          onPress: () =>
            disconnect.mutate(c.id, {
              onSuccess: () => {
                if (revealed?.connectionId === c.id) setRevealed(null);
              },
              onError: (e) => Alert.alert(t('account.scanners.disconnectFailed'), failMsg(e)),
            }),
        },
      ],
    );
  }

  async function onSync(c: ScannerConnectionDto, simulated = false) {
    setBusyId(c.id);
    try {
      const r = simulated ? await simulate.mutateAsync(c.id) : await sync.mutateAsync(c.id);
      if (r.status === 'FAILED')
        Alert.alert(t('account.scanners.syncFailed'), r.error ?? t('payments.pay.tryAgain'));
      else
        Alert.alert(
          r.imported ? t('account.scanners.newScans') : t('account.main.upToDate'),
          r.imported
            ? t('account.scanners.newScansBody', { count: r.imported })
            : t('account.scanners.noNewScans'),
        );
    } catch (e) {
      Alert.alert(t('account.scanners.syncError'), failMsg(e));
    } finally {
      setBusyId(null);
    }
  }

  function onRotate(c: ScannerConnectionDto) {
    Alert.alert(t('account.scanners.rotateTitle'), t('account.scanners.rotateBody'), [
      { text: t('common.actions.cancel'), style: 'cancel' },
      {
        text: t('account.scanners.createNew'),
        onPress: () =>
          rotate.mutate(c.id, {
            onSuccess: (r) =>
              r.inboundAddress
                ? setRevealed({ connectionId: r.id, address: r.inboundAddress })
                : undefined,
            onError: (e) => Alert.alert(t('account.scanners.rotateFailed'), failMsg(e)),
          }),
      },
    ]);
  }

  async function onImportLink() {
    const url = link.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) {
      setLinkError(t('account.scanners.linkInvalid'));
      return;
    }
    setLinkError(null);
    try {
      await shareLink.mutateAsync(url);
      setLink('');
    } catch (e) {
      setLinkError(failMsg(e));
    }
  }

  async function createOrder(imp: ScannerImportDto, teeth?: number[]) {
    setBusyId(imp.id);
    try {
      const r = await toCase.mutateAsync({ id: imp.id, body: teeth ? { teeth } : {} });
      setTeethFor(null);
      setTeethText('');
      if (r.caseId) nav.navigate('CaseDetail', { caseId: r.caseId });
      else if (r.error) Alert.alert(t('account.scanners.orderFailed'), r.error);
    } catch (e) {
      Alert.alert(t('account.scanners.orderFailed'), failMsg(e));
    } finally {
      setBusyId(null);
    }
  }

  function onCreateOrder(imp: ScannerImportDto) {
    if (imp.teeth.length) return void createOrder(imp);
    setTeethFor(imp.id);
    setTeethText('');
    setTeethError(null);
  }

  function confirmTeeth(imp: ScannerImportDto) {
    const r = parseTeethInput(teethText);
    setTeethError(r.error);
    if (!r.error) void createOrder(imp, r.teeth);
  }

  const loading = connectors.isLoading || connections.isLoading;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <DetailHeader title={t('account.scanners.title')} subtitle={t('account.scanners.subtitle')} />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing[8] }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={color.primary}
          />
        }
      >
        {loading ? (
          <ActivityIndicator color={color.primary} style={{ marginTop: spacing[6] }} />
        ) : null}
        {connectors.isError || connections.isError ? (
          <Text variant="small" color={color.danger}>
            {t('account.scanners.loadFailed')}
          </Text>
        ) : null}

        {conns.length ? (
          <>
            <Text variant="label" color={color.inkMuted} style={styles.label}>
              {t('account.scanners.yourConnections')}
            </Text>
            {conns.map((c) => {
              const st = connectionStatusView(c.status);
              const busy = busyId === c.id;
              const address = revealed?.connectionId === c.id ? revealed.address : null;
              return (
                <Card key={c.id} style={{ gap: spacing[3] }}>
                  <View style={styles.row}>
                    <ScanLine size={20} color={color.primary} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="body" weight="700" numberOfLines={1}>
                        {c.displayName ?? c.connectorName}
                      </Text>
                      <Text variant="caption" color={color.inkMuted}>
                        {c.lastSyncAt
                          ? `${t('account.scanners.lastSync', { date: formatDateTime(c.lastSyncAt) })}${c.lastSyncStatus ? ` · ${c.lastSyncStatus.toLowerCase()}` : ''}`
                          : t('account.scanners.notSynced')}
                        {` · ${c.importsCount === 1 ? t('account.scanners.scanCountOne') : t('account.scanners.scanCount', { count: c.importsCount })}`}
                      </Text>
                    </View>
                    <Chip label={st.label} tone={st.tone} />
                  </View>
                  {c.lastError ? (
                    <Text variant="caption" color={color.danger}>
                      {c.lastError}
                    </Text>
                  ) : null}

                  {c.connector === 'SHARE_LINK' ? (
                    address ? (
                      <View style={styles.reveal}>
                        <Text variant="caption" color={color.inkMuted}>
                          {t('account.scanners.forwardEmails')}
                        </Text>
                        <Pressable
                          onPress={() =>
                            void copyText(address).then((how) =>
                              how === 'copied'
                                ? Alert.alert(t('common.actions.copied'), address)
                                : undefined,
                            )
                          }
                          accessibilityRole="button"
                          accessibilityLabel={t('payments.bank.copyA11y', { label: address })}
                          style={styles.copyRow}
                        >
                          <Text variant="small" weight="700" selectable style={{ flex: 1 }}>
                            {address}
                          </Text>
                          <Copy size={18} color={color.primary} />
                        </Pressable>
                      </View>
                    ) : (
                      <Text variant="caption" color={color.inkMuted}>
                        {t('account.scanners.emailInOn')}
                      </Text>
                    )
                  ) : null}

                  <View style={styles.actions}>
                    {c.connector !== 'SHARE_LINK' ? (
                      <Button
                        label={t('account.scanners.syncNow')}
                        size="md"
                        variant="secondary"
                        loading={busy}
                        icon={<RefreshCw size={16} color={color.onDark} />}
                        onPress={() => void onSync(c)}
                      />
                    ) : (
                      <Button
                        label={t('account.scanners.newAddress')}
                        size="md"
                        variant="ghost"
                        loading={rotate.isPending}
                        onPress={() => onRotate(c)}
                      />
                    )}
                    {c.connector === 'MOCK' && __DEV__ ? (
                      <Button
                        label={t('account.scanners.simulate')}
                        size="md"
                        variant="ghost"
                        disabled={busy}
                        onPress={() => void onSync(c, true)}
                      />
                    ) : null}
                    <Pressable
                      onPress={() => onDisconnect(c)}
                      accessibilityRole="button"
                      accessibilityLabel={t('account.scanners.disconnectA11y', {
                        name: c.connectorName,
                      })}
                      style={styles.textBtn}
                    >
                      <Unplug size={16} color={color.danger} />
                      <Text variant="small" weight="600" color={color.danger}>
                        {t('account.scanners.disconnect')}
                      </Text>
                    </Pressable>
                  </View>
                </Card>
              );
            })}
          </>
        ) : null}

        {connectors.data?.length ? (
          <>
            <Text variant="label" color={color.inkMuted} style={styles.label}>
              {t('account.scanners.addScanner')}
            </Text>
            <Card style={{ paddingVertical: spacing[1] }}>
              {connectors.data.map((c) => {
                const action = connectorAction(c, connections.data ?? []);
                return (
                  <View key={c.code} style={[styles.row, styles.connector]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        variant="body"
                        weight="600"
                        color={action === 'coming-soon' ? color.inkMuted : color.ink}
                      >
                        {c.name}
                      </Text>
                      <Text variant="caption" color={color.inkMuted} numberOfLines={2}>
                        {c.description}
                      </Text>
                    </View>
                    {action === 'connect' ? (
                      <Button
                        label={t('account.scanners.connect')}
                        size="md"
                        variant="secondary"
                        loading={busyId === c.code}
                        onPress={() => void onConnect(c)}
                      />
                    ) : action === 'connected' ? (
                      <Chip label={t('account.scanners.connection.ACTIVE')} tone="success" />
                    ) : (
                      <Chip label={t('account.scanners.comingSoon')} tone="neutral" />
                    )}
                  </View>
                );
              })}
            </Card>
          </>
        ) : null}

        <Text variant="label" color={color.inkMuted} style={styles.label}>
          {t('account.scanners.pasteLink')}
        </Text>
        <Card style={{ gap: spacing[3] }}>
          <Text variant="caption" color={color.inkMuted}>
            {t('account.scanners.pasteLinkHelp')}
          </Text>
          <TextField
            value={link}
            onChangeText={(v) => {
              setLink(v);
              setLinkError(null);
            }}
            placeholder="https://…"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            error={linkError}
            leading={<Link2 size={18} color={color.inkMuted} />}
            accessibilityLabel={t('account.scanners.linkA11y')}
          />
          <Button
            label={t('account.scanners.import.action')}
            size="md"
            loading={shareLink.isPending}
            disabled={!link.trim()}
            onPress={() => void onImportLink()}
          />
        </Card>

        <Text variant="label" color={color.inkMuted} style={styles.label}>
          {t('account.scanners.importedScans')}
        </Text>
        {imports.isLoading ? <ActivityIndicator color={color.primary} /> : null}
        {imports.data && !imports.data.length ? (
          <Text variant="small" color={color.inkMuted} style={{ paddingHorizontal: 4 }}>
            {t('account.scanners.noImports')}
          </Text>
        ) : null}
        {(imports.data ?? []).map((imp) => {
          const st = importStatusView(imp.status);
          const busy = busyId === imp.id;
          return (
            <Card key={imp.id} style={{ gap: spacing[2] }}>
              <View style={styles.row}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="body" weight="700" numberOfLines={1}>
                    {imp.title ?? imp.patientRef ?? t('account.scanners.scan')}
                  </Text>
                  <Text variant="caption" color={color.inkMuted}>
                    {connectorLabel(imp, connectors.data)}
                    {imp.scannedAt
                      ? ` · ${t('account.scanners.scannedAt', { date: formatDateTime(imp.scannedAt) })}`
                      : ''}
                    {imp.teeth.length ? ` · ${teethLabel(imp.teeth)}` : ''}
                  </Text>
                </View>
                <Chip label={st.label} tone={st.tone} />
              </View>
              {imp.files.map((f) => (
                <View key={f.externalFileId} style={styles.fileRow}>
                  <FileBox size={16} color={color.inkMuted} />
                  <Text variant="small" numberOfLines={1} style={{ flex: 1 }}>
                    {f.name}
                  </Text>
                  <Text variant="caption" color={color.inkMuted}>
                    {f.kind.replace(/_/g, ' ').toLowerCase()}
                    {f.sizeBytes != null ? ` · ${formatFileSize(f.sizeBytes)}` : ''}
                  </Text>
                </View>
              ))}
              {imp.error ? (
                <Text variant="caption" color={color.danger}>
                  {imp.error}
                </Text>
              ) : null}

              {teethFor === imp.id ? (
                <View style={{ gap: spacing[2] }}>
                  <TextField
                    label={t('account.scanners.teeth.label')}
                    value={teethText}
                    onChangeText={(v) => {
                      setTeethText(v);
                      setTeethError(null);
                    }}
                    placeholder={t('account.scanners.teeth.placeholder')}
                    keyboardType="numbers-and-punctuation"
                    error={teethError}
                    autoFocus
                  />
                  <View style={styles.actions}>
                    <Button
                      label={t('account.scanners.createOrder')}
                      size="md"
                      loading={busy}
                      onPress={() => confirmTeeth(imp)}
                    />
                    <Button
                      label={t('common.actions.cancel')}
                      size="md"
                      variant="ghost"
                      onPress={() => setTeethFor(null)}
                    />
                  </View>
                </View>
              ) : canCreateOrder(imp.status) ? (
                <View style={styles.actions}>
                  <Button
                    label={t('account.scanners.createOrder')}
                    size="md"
                    loading={busy}
                    onPress={() => onCreateOrder(imp)}
                  />
                  <Pressable
                    onPress={() =>
                      ignore.mutate(imp.id, {
                        onError: (e) => Alert.alert(t('account.scanners.ignoreFailed'), failMsg(e)),
                      })
                    }
                    accessibilityRole="button"
                    style={styles.textBtn}
                  >
                    <Text variant="small" weight="600" color={color.inkMuted}>
                      {t('account.scanners.ignore')}
                    </Text>
                  </Pressable>
                </View>
              ) : (imp.status === 'IMPORTED' || imp.status === 'ATTACHED') && imp.caseId ? (
                <View style={styles.actions}>
                  <Text variant="small" weight="600" style={{ flex: 1 }}>
                    {imp.caseReference ?? t('payments.pay.case')}
                  </Text>
                  <Button
                    label={t('account.scanners.openCase')}
                    size="md"
                    variant="secondary"
                    onPress={() => nav.navigate('CaseDetail', { caseId: imp.caseId! })}
                  />
                </View>
              ) : null}
            </Card>
          );
        })}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function connectorLabel(imp: ScannerImportDto, connectors: ConnectorInfo[] | undefined): string {
  return (
    connectors?.find((c) => c.code === imp.connector)?.name ??
    imp.connector.replace(/_/g, ' ').toLowerCase()
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  body: { paddingHorizontal: spacing[4], gap: spacing[3], paddingTop: spacing[2] },
  label: { paddingHorizontal: 4, marginTop: spacing[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  connector: { minHeight: HIT + 16, paddingVertical: spacing[2] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing[2] },
  textBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: HIT,
    paddingHorizontal: spacing[2],
  },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: 28 },
  reveal: {
    gap: spacing[2],
    padding: spacing[3],
    borderRadius: radius.md,
    backgroundColor: color.accentSoft,
  },
  copyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], minHeight: HIT },
});
