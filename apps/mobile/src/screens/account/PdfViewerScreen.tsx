import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { type RouteProp, useRoute } from '@react-navigation/native';
import { WebView } from 'react-native-webview';
import { Share } from 'lucide-react-native';
import { DetailHeader } from '../../components/DetailHeader';
import { IconButton } from '../../components/ui';
import { sharePdf } from '../../lib/pdf';
import { color } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';
import { useI18n } from '../../i18n';

/** In-app PDF preview (iOS WKWebView renders PDFs from the cache) + share. */
export function PdfViewerScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'PdfViewer'>>();
  const { t } = useI18n();
  const dir = params.uri.slice(0, params.uri.lastIndexOf('/') + 1);
  return (
    <View style={styles.root}>
      <DetailHeader
        title={params.title}
        bottomPad={32}
        right={
          <IconButton
            icon={<Share size={20} color={color.onHero} />}
            label={t('account.pdf.share')}
            onPress={() => void sharePdf(params.uri, params.title)}
          />
        }
      />
      <WebView
        source={{ uri: params.uri }}
        // The header already clears the notch: no extra safe-area gap above the page.
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        originWhitelist={['*']}
        allowingReadAccessToURL={dir}
        allowFileAccess
        allowFileAccessFromFileURLs
        startInLoadingState
        renderLoading={() => (
          <View style={styles.loading}>
            <ActivityIndicator color={color.primary} />
          </View>
        )}
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  web: { flex: 1, backgroundColor: color.surface },
  loading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
});
