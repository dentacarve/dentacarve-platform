import { type PropsWithChildren, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Button, Text } from '../components/ui';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import { versionLabel } from '../lib/appInfo';
import { copyText } from '../lib/clipboard';
import { getDeviceId } from '../lib/deviceId';
import { alpha, color, radius, spacing } from '../theme';
import { CHECK_TAPS, TAP_PAUSE_MS, tapOutcome, type Trust } from './tapGate';

/**
 * Wraps the app version label. Nothing on screen reacts to the taps, so
 * customers never notice it (rules in ./tapGate). The server is asked only
 * after a few quick taps; when it cannot be reached the phone counts as not listed.
 */
export function AdminEntry({ children }: PropsWithChildren) {
  const nav = useNavigation();
  const { t } = useI18n();
  const taps = useRef(0);
  const trusted = useRef<Trust>(null);
  const checking = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const reset = () => {
    taps.current = 0;
    trusted.current = null;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  function settle() {
    const next = tapOutcome(taps.current, trusted.current);
    if (next === 'wait') return;
    reset();
    if (next === 'open') nav.navigate('Admin');
    else
      void getDeviceId().then((id) => {
        setCopied(false);
        setDeviceId(id);
      });
  }

  async function check() {
    if (checking.current || trusted.current !== null) return;
    checking.current = true;
    try {
      trusted.current = (await api().app.deviceTrust(await getDeviceId())).trusted;
    } catch {
      trusted.current = false;
    } finally {
      checking.current = false;
    }
    if (taps.current) settle();
  }

  function onTap() {
    taps.current += 1;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(function pause() {
      // Five taps done but the answer is still on its way: wait for it.
      if (checking.current) timer.current = setTimeout(pause, 500);
      else reset();
    }, TAP_PAUSE_MS);
    if (taps.current >= CHECK_TAPS) void check();
    settle();
  }

  return (
    <>
      <Pressable onPress={onTap} accessible={false} testID="app-version">
        {children}
      </Pressable>
      <Modal
        visible={!!deviceId}
        transparent
        animationType="fade"
        onRequestClose={() => setDeviceId(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.card} accessibilityViewIsModal>
            <Text variant="h3" weight="700" accessibilityRole="header">
              {t('account.main.deviceIdTitle')}
            </Text>
            <Text variant="small" color={color.inkMuted}>
              {t('account.main.deviceIdBody')}
            </Text>
            <Text variant="body" weight="600" selectable style={styles.id} testID="device-id">
              {deviceId}
            </Text>
            <Button
              label={t(copied ? 'account.main.deviceIdCopied' : 'account.main.deviceIdCopy')}
              onPress={() => {
                if (deviceId)
                  void copyText(deviceId).then((r) => r === 'copied' && setCopied(true));
              }}
            />
            <Button
              label={t('common.actions.close')}
              variant="ghost"
              onPress={() => setDeviceId(null)}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

/** Small version line for signed-out screens. */
export function VersionLine() {
  return (
    <AdminEntry>
      <Text variant="caption" color={color.inkMuted} align="center" style={styles.line}>
        {versionLabel()}
      </Text>
    </AdminEntry>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing[5],
    backgroundColor: alpha(color.primary, 0.45),
  },
  card: {
    backgroundColor: color.bg,
    borderRadius: radius.cardLg,
    padding: spacing[5],
    gap: spacing[3],
  },
  id: {
    backgroundColor: color.surface,
    borderRadius: radius.md,
    padding: spacing[3],
    writingDirection: 'ltr',
  },
  line: { padding: spacing[3] },
});
