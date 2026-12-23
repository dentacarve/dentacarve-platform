import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { Download, FileBox, Share2 } from 'lucide-react-native';
import type { CaseDetail } from '@dd/shared';
import { Card, Text } from './ui';
import { downloadAndShare } from '../lib/download';
import { formatFileSize } from '../lib/format';
import { color, spacing } from '../theme';
import { useI18n } from '../i18n';

export const OUTPUT_KINDS = new Set([
  'OUTPUT_RESTORATION',
  'OUTPUT_MODEL',
  'OUTPUT_SIDECAR',
  'OUTPUT_PROJECT',
  'OUTPUT_GUIDE_PDF',
  'CASE_SUMMARY_PDF',
]);

export function outputFiles(c: Pick<CaseDetail, 'files'>) {
  return c.files.filter((f) => OUTPUT_KINDS.has(f.kind));
}

/** Released manufacturing files: tap → download to cache → share sheet (Files, AirDrop, CAM PC…). */
export function FinalFilesCard({ files, title }: { files: CaseDetail['files']; title?: string }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);

  async function download(id: string, name: string) {
    setBusy(id);
    try {
      await downloadAndShare(id, name);
    } catch (e) {
      Alert.alert(
        t('cases.files.downloadFailed'),
        e instanceof Error ? e.message : t('cases.pleaseRetry'),
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card style={{ gap: spacing[3] }}>
      <View style={styles.head}>
        <Text variant="h3" style={{ flex: 1 }}>
          {title ?? t('cases.files.finalFiles')}
        </Text>
        <Share2 size={16} color={color.inkMuted} />
      </View>
      {files.map((f) => (
        <Pressable
          key={f.id}
          onPress={() => download(f.id, f.displayName)}
          style={styles.row}
          accessibilityRole="button"
          accessibilityLabel={t('cases.files.downloadA11y', {
            name: f.displayName,
            size: formatFileSize(f.sizeBytes),
          })}
        >
          <FileBox size={20} color={color.success} />
          <View style={{ flex: 1 }}>
            <Text variant="small" weight="600" numberOfLines={1}>
              {f.displayName}
            </Text>
            <Text variant="caption" color={color.inkMuted}>
              {formatFileSize(f.sizeBytes)}
            </Text>
          </View>
          {busy === f.id ? (
            <ActivityIndicator color={color.primary} />
          ) : (
            <Download size={20} color={color.primary} />
          )}
        </Pressable>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: 44 },
});
