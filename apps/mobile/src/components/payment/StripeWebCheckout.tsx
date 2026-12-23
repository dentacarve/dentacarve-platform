import { useRef } from 'react';
import { ActivityIndicator, Linking, Modal, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Lock, X } from 'lucide-react-native';
import { IconButton, Text } from '../ui';
import { stripeReturn } from '../../lib/paymentState';
import type { StripeCheckout } from '../../lib/checkoutLogic';
import { color, font, spacing } from '../../theme';
import { useI18n } from '../../i18n';

export type StripeExit = { kind: 'success'; sessionId: string } | { kind: 'cancel' };

/**
 * Stripe Checkout (hosted page) in a WebView — no native Stripe SDK, same
 * reasoning as RazorpayWebCheckout. The page returns to our web success /
 * cancel URL; we intercept that navigation (shared `stripeReturn`) instead of
 * loading it, and hand the session id back. The caller re-reads the session
 * on the server before trusting anything (the earlier app "settledByWebhook").
 */
export function StripeWebCheckout({
  checkout,
  onExit,
}: {
  checkout: StripeCheckout | null;
  onExit: (exit: StripeExit) => void;
}) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const done = useRef(false);

  function finish(exit: StripeExit) {
    if (done.current) return;
    done.current = true;
    onExit(exit);
  }

  return (
    <Modal
      visible={!!checkout}
      animationType="slide"
      presentationStyle="fullScreen"
      onShow={() => {
        done.current = false;
      }}
      onRequestClose={() => finish({ kind: 'cancel' })}
    >
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.head}>
          <Lock size={16} color={color.success} />
          <Text variant="body" weight="700" style={{ flex: 1 }}>
            {t('payments.checkout.secureCard')}
          </Text>
          <IconButton
            icon={<X size={20} color={color.ink} />}
            label={t('payments.checkout.close')}
            onHeader={false}
            onPress={() => finish({ kind: 'cancel' })}
          />
        </View>
        {checkout ? (
          <WebView
            source={{ uri: checkout.checkoutUrl }}
            javaScriptEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
            startInLoadingState
            renderLoading={() => (
              <ActivityIndicator style={StyleSheet.absoluteFill} color={color.primary} />
            )}
            onShouldStartLoadWithRequest={(req) => {
              const r = stripeReturn(req.url);
              if (r) {
                finish(
                  r.kind === 'success'
                    ? { kind: 'success', sessionId: r.sessionId }
                    : { kind: 'cancel' },
                );
                return false;
              }
              if (/^(https?|about|data|blob):/i.test(req.url)) return true;
              // Bank-app / wallet redirects belong to the OS.
              void Linking.openURL(req.url).catch(() => undefined);
              return false;
            }}
            style={{ backgroundColor: color.bg }}
          />
        ) : null}
        <Text
          variant="caption"
          color={color.inkMuted}
          align="center"
          style={{
            padding: spacing[2],
            paddingBottom: insets.bottom + spacing[2],
            fontFamily: font.body500,
          }}
        >
          {t('payments.checkout.processedBy', { provider: 'Stripe' })}
        </Text>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
});
