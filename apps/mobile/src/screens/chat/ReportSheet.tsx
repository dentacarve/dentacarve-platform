/** "Report message": pick a reason, add an optional note, send it to the DentaCarve team. */
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type ChatReportReason, CHAT_REPORT_REASONS } from '@dd/shared';
import { Button, Text, TextField } from '../../components/ui';
import { alpha, color, HIT, palette, radius, spacing } from '../../theme';
import { useI18n } from '../../i18n';

const LABEL = {
  ABUSIVE: 'chat.reportAbusive',
  SPAM: 'chat.reportSpam',
  PRIVACY: 'chat.reportPrivacy',
  OTHER: 'chat.reportOther',
} as const satisfies Record<ChatReportReason, string>;

export function ReportSheet({
  open,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (reason: ChatReportReason, note: string) => void;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<ChatReportReason | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (open) {
      setReason(null);
      setNote('');
    }
  }, [open]);
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={styles.backdrop}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={t('chat.reportCancel')}
        />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing[4] }]}>
          <Text variant="h3">{t('chat.reportTitle')}</Text>
          <Text variant="small" color={color.inkMuted}>
            {t('chat.reportBody')}
          </Text>
          <View accessibilityRole="radiogroup" style={styles.options}>
            {CHAT_REPORT_REASONS.map((r) => {
              const on = reason === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => setReason(r)}
                  disabled={busy}
                  style={[styles.option, on && styles.optionOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                >
                  <View style={[styles.dot, on && styles.dotOn]} />
                  <Text variant="body" weight={on ? '600' : undefined} style={styles.fill}>
                    {t(LABEL[r])}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextField
            label={t('chat.reportNote')}
            value={note}
            onChangeText={setNote}
            maxLength={500}
            editable={!busy}
          />
          {error ? (
            <Text variant="small" color={color.danger} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Button
            label={t('chat.reportSend')}
            loading={busy}
            disabled={!reason}
            onPress={() => reason && onSubmit(reason, note.trim())}
          />
          <Button label={t('chat.reportCancel')} variant="ghost" disabled={busy} onPress={close} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: alpha(palette.teal950, 0.45) },
  sheet: {
    marginTop: 'auto',
    backgroundColor: color.surface,
    borderTopStartRadius: radius.sheet,
    borderTopEndRadius: radius.sheet,
    padding: spacing[5],
    gap: spacing[3],
  },
  options: { gap: spacing[2] },
  option: {
    minHeight: HIT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
  },
  optionOn: { borderColor: color.primary, backgroundColor: color.accentSoft },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: color.inkMuted },
  dotOn: { borderColor: color.primary, borderWidth: 6 },
});
