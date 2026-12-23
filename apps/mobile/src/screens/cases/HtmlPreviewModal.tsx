import { useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Share2, X } from 'lucide-react-native';
import type { File } from 'expo-file-system';
import { IconButton, Text } from '../../components/ui';
import { color, spacing } from '../../theme';
import { shareDesignHtml } from './designHtml';
import { useI18n } from '../../i18n';

/**
 * Full-screen in-app view of a draft's HTML 3D file (exocad webview: a single
 * file with its own viewer). Loaded from the local cache copy, so nothing
 * else on the device is reachable from the page.
 */
export function HtmlPreviewModal({
  file,
  title,
  onClose,
}: {
  file: File | null;
  title: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const dir = file ? file.uri.slice(0, file.uri.lastIndexOf('/') + 1) : undefined;
  return (
    <Modal visible={!!file} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.head}>
          <Text variant="h3" color={color.onDark} style={{ flex: 1 }} numberOfLines={1}>
            {title}
          </Text>
          {file ? (
            <IconButton
              icon={<Share2 size={20} color={color.onDark} />}
              label={t('cases.html.share')}
              onPress={() => void shareDesignHtml(file, title)}
            />
          ) : null}
          <IconButton
            icon={<X size={20} color={color.onDark} />}
            label={t('common.actions.close')}
            onPress={onClose}
          />
        </View>
        {file ? (
          <WebView
            source={{ uri: file.uri }}
            originWhitelist={['file://*', 'about:*']}
            allowFileAccess
            allowingReadAccessToURL={dir}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            javaScriptEnabled
            domStorageEnabled
            onLoadEnd={() => setLoading(false)}
            style={styles.web}
            containerStyle={styles.web}
          />
        ) : null}
        {loading ? (
          <ActivityIndicator style={StyleSheet.absoluteFill} color={color.onDark} />
        ) : null}
        <View style={{ height: insets.bottom }} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.surfaceDark },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
  web: { flex: 1, backgroundColor: 'transparent' },
});
