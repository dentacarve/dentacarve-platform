import { useMemo, useRef } from 'react';
import { ActivityIndicator, Linking, Modal, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Lock, X } from 'lucide-react-native';
import { IconButton, Text } from '../ui';
import type { CheckoutOutcome } from '../../lib/paymentState';
import { color, font, palette, spacing } from '../../theme';
import { useI18n } from '../../i18n';

export interface RazorpayCheckoutOptions {
  key: string;
  order_id?: string;
  subscription_id?: string;
  amount?: number;
  currency?: string;
  name: string;
  description?: string;
  prefill?: { name?: string; email?: string; contact?: string };
  notes?: Record<string, string>;
}

/**
 * Razorpay Standard Checkout in a WebView. react-native-razorpay (what the earlier
 * app ships) is a native SDK — adding it means a pod install + Gradle fetch
 * of the Razorpay SDK, which this repo avoids (slow Maven/CocoaPods mirrors,
 * OTA-only fixes). checkout.js in react-native-webview (already linked) gives
 * the same sheet: cards, UPI (intent links are handed to the OS), netbanking.
 *
 * Every exit goes to `onExit`; the caller then asks the server what actually
 * happened before trusting it (the earlier app "settledByWebhook").
 */
export function RazorpayWebCheckout({
  visible,
  options,
  onExit,
}: {
  visible: boolean;
  options: RazorpayCheckoutOptions | null;
  onExit: (outcome: CheckoutOutcome) => void;
}) {
  const insets = useSafeAreaInsets();
  const { t, locale } = useI18n();
  const done = useRef(false);
  const lastFailure = useRef<{ description?: string; code?: string } | null>(null);

  const html = useMemo(() => {
    if (!options) return '';
    const opts = {
      ...options,
      theme: { color: palette.forest700, backdrop_color: palette.forest950 },
      modal: { escape: false, confirm_close: true },
      retry: { enabled: true },
    };
    // Every value is JSON-encoded, never concatenated into script text.
    const esc = (s: string) => s.replace(/[<>&]/g, (c) => `&#${c.charCodeAt(0)};`);
    const loadError = JSON.stringify(t('payments.checkout.loadError')).replace(/</g, '\\u003c');
    return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>html,body{margin:0;height:100%;background:${color.bg};font-family:-apple-system,system-ui,sans-serif;color:${color.ink}}#m{display:flex;height:100%;align-items:center;justify-content:center;font-size:15px;color:${color.inkMuted}}</style></head><body><div id="m">${esc(t('payments.checkout.opening'))}</div><script>
function post(m){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(m));}
var o=${JSON.stringify(opts).replace(/</g, '\\u003c')};
o.handler=function(r){post({type:'success',payload:r});};
o.modal.ondismiss=function(){post({type:'dismissed'});};
var s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';
s.onload=function(){try{var r=new Razorpay(o);r.on('payment.failed',function(e){var x=(e&&e.error)||{};post({type:'attempt_failed',description:x.description||'',code:x.code||''});});r.open();post({type:'opened'});}catch(e){post({type:'error',description:String(e&&e.message||e)});}};
s.onerror=function(){post({type:'error',description:${loadError}});};
document.head.appendChild(s);
</script></body></html>`;
    // locale: rebuild the page text when the language changes
  }, [options, t, locale]);

  function finish(outcome: CheckoutOutcome) {
    if (done.current) return;
    done.current = true;
    onExit(outcome);
  }

  function onMessage(e: WebViewMessageEvent) {
    let m: { type?: string; payload?: Record<string, string>; description?: string; code?: string };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.type === 'success') finish({ kind: 'success', payload: m.payload ?? {} });
    else if (m.type === 'attempt_failed')
      lastFailure.current = { description: m.description, code: m.code };
    else if (m.type === 'dismissed') {
      // Closing after a failed attempt is a failure the customer should see; a
      // plain close is a cancel. Either way the caller re-checks the server.
      const f = lastFailure.current;
      finish(
        f ? { kind: 'error', description: f.description, code: f.code } : { kind: 'dismissed' },
      );
    } else if (m.type === 'error') finish({ kind: 'error', description: m.description });
  }

  return (
    <Modal
      visible={visible && !!options}
      animationType="slide"
      presentationStyle="fullScreen"
      onShow={() => {
        done.current = false;
        lastFailure.current = null;
      }}
      onRequestClose={() => finish({ kind: 'dismissed' })}
    >
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.head}>
          <Lock size={16} color={color.success} />
          <Text variant="body" weight="700" style={{ flex: 1 }}>
            {t('payments.checkout.secure')}
          </Text>
          <IconButton
            icon={<X size={20} color={color.ink} />}
            label={t('payments.checkout.close')}
            onDark={false}
            onPress={() => finish({ kind: 'dismissed' })}
          />
        </View>
        {html ? (
          <WebView
            originWhitelist={['*']}
            source={{ html, baseUrl: 'https://checkout.razorpay.com' }}
            onMessage={onMessage}
            javaScriptEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
            startInLoadingState
            renderLoading={() => (
              <ActivityIndicator style={StyleSheet.absoluteFill} color={color.primary} />
            )}
            onShouldStartLoadWithRequest={(req) => {
              // UPI apps / intents (upi://, tez://, phonepe://, intent://) belong to the OS.
              if (/^(https?|about|data|blob):/i.test(req.url)) return true;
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
          {t('payments.checkout.processedBy', { provider: 'Razorpay' })}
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
