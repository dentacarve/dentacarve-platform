import { type ReactNode, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { Button, IconButton, Text, TextField } from '../../components/ui';
import { alpha, color, radius, spacing } from '../../theme';
import { errorMessage } from './actions';

/** Bottom sheet for forms and choices. Sheets may be opened from inside a sheet. */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={open}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View
          style={[styles.sheet, { paddingBottom: insets.bottom + spacing[4] }]}
          accessibilityViewIsModal
        >
          <View style={styles.head}>
            <View style={styles.flex}>
              <Text variant="h3" weight="700" accessibilityRole="header">
                {title}
              </Text>
              {description ? (
                <Text variant="small" color={color.inkMuted}>
                  {description}
                </Text>
              ) : null}
            </View>
            <IconButton
              onHeader={false}
              label="Close"
              icon={<X size={20} color={color.primary} />}
              onPress={onClose}
            />
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * Every change that matters goes through this: what will happen, a reason for
 * the audit log when the API wants one, and a button that cannot be sent twice.
 * Errors stay in the sheet.
 */
export function ConfirmSheet({
  open,
  onClose,
  title,
  description,
  children,
  confirmLabel = 'Confirm',
  danger,
  requireReason = true,
  reasonLabel = 'Reason',
  disabled,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  /** Reason of 5+ letters, sent to the API and kept in the audit log. */
  requireReason?: boolean;
  reasonLabel?: string;
  disabled?: boolean;
  onConfirm: (reason: string) => Promise<unknown>;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    if (busy) return;
    setReason('');
    setError(null);
    onClose();
  };
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
      setReason('');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title={title}
      description={description}
      footer={
        <>
          {error ? (
            <Text variant="small" color={color.danger} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <Button
            label={confirmLabel}
            variant={danger ? 'secondary' : 'primary'}
            style={danger ? styles.danger : undefined}
            loading={busy}
            disabled={disabled || (requireReason && reason.trim().length < 5)}
            onPress={() => void submit()}
          />
        </>
      }
    >
      {children}
      {requireReason ? (
        <TextField
          label={reasonLabel}
          value={reason}
          onChangeText={setReason}
          maxLength={500}
          multiline
          multilineHeight={84}
          placeholder="Why? (kept in the audit log)"
        />
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', direction: 'ltr' },
  flex: { flex: 1 },
  backdrop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
    backgroundColor: alpha(color.primary, 0.45),
  },
  sheet: {
    maxHeight: '90%',
    backgroundColor: color.bg,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: spacing[4],
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[3],
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: spacing[4], paddingHorizontal: spacing[4], paddingBottom: spacing[4] },
  footer: { gap: spacing[2], paddingHorizontal: spacing[4], paddingTop: spacing[2] },
  danger: { backgroundColor: color.danger },
});
