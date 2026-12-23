import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { type RouteProp, StackActions, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { Check, Copy, FileText, Paperclip, X } from 'lucide-react-native';
import { Button, Card, Text, TextField } from '../../components/ui';
import { DetailHeader } from '../../components/DetailHeader';
import { api, isApiError } from '../../lib/api';
import { copyText } from '../../lib/clipboard';
import { formatPrice } from '../../lib/format';
import { openPayments } from '../../lib/payments';
import {
  normalizeUtr,
  PROOF_MAX_BYTES,
  proofContentType,
  validateUtr,
} from '../../lib/paymentState';
import { uploadProof, type PickedProof } from '../../lib/proofUpload';
import { useInvalidateCase } from '../../hooks/queries';
import { color, HIT, palette, radius, spacing } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';
import { useI18n } from '../../i18n';

/**
 * Direct bank transfer (the earlier app UTR flow): show the account for the payment's
 * currency with copy buttons, the customer transfers, then enters the bank
 * reference (UTR) and optionally attaches a screenshot / PDF. Finance
 * verifies; the status screen polls until it clears.
 */
export function BankTransferScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'BankTransfer'>>();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const invalidate = useInvalidateCase();
  const details = useQuery({
    queryKey: ['bankDetails', params.paymentId],
    queryFn: () => api().payments.bankDetails(params.paymentId),
  });
  const [utr, setUtr] = useState('');
  const [utrError, setUtrError] = useState<string | null>(null);
  const [proof, setProof] = useState<PickedProof | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  async function copy(label: string, value: string) {
    const how = await copyText(value);
    if (how === 'copied') {
      void Haptics.selectionAsync().catch(() => undefined);
      setCopied(label);
      setTimeout(() => setCopied((c) => (c === label ? null : c)), 1800);
    }
  }

  async function pickProof() {
    const r = await DocumentPicker.getDocumentAsync({
      type: ['image/jpeg', 'image/png', 'application/pdf'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    const contentType = proofContentType(a.name, a.mimeType);
    if (!contentType)
      return Alert.alert(t('payments.bank.unsupportedTitle'), t('payments.bank.unsupportedBody'));
    if ((a.size ?? 0) > PROOF_MAX_BYTES)
      return Alert.alert(t('payments.bank.tooLargeTitle'), t('payments.bank.tooLargeBody'));
    setProof({ uri: a.uri, name: a.name, size: a.size ?? 0, contentType });
  }

  async function submit() {
    const err = validateUtr(utr);
    setUtrError(err);
    if (err) return;
    setSubmitting(true);
    try {
      let proofKey: string | undefined;
      if (proof) {
        setProgress(t('payments.bank.uploadingProof'));
        proofKey = await uploadProof(params.paymentId, proof);
      }
      setProgress(t('payments.bank.submittingReference'));
      const p = await api().payments.submitBankTransfer(params.paymentId, {
        reference: normalizeUtr(utr),
        ...(proofKey ? { proofKey } : {}),
      });
      openPayments.set(params.subject, p);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined,
      );
      if (params.caseId) invalidate(params.caseId);
      nav.dispatch(
        StackActions.replace('PaymentStatus', {
          paymentId: p.id,
          caseId: params.caseId,
          subject: params.subject,
        }),
      );
    } catch (e) {
      if (isApiError(e) && e.status === 409) setUtrError(t('payments.bank.utrUsed'));
      else
        Alert.alert(
          t('payments.bank.submitFailed'),
          isApiError(e) || e instanceof Error ? e.message : t('payments.pay.tryAgain'),
        );
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  }

  const d = details.data;
  const rows: { label: string; value: string; mono?: boolean }[] = d
    ? [
        { label: t('payments.bank.accountName'), value: d.accountName },
        { label: t('payments.bank.accountNumber'), value: d.accountNumber, mono: true },
        ...(d.ifsc ? [{ label: 'IFSC', value: d.ifsc, mono: true }] : []),
        ...(d.swift ? [{ label: 'SWIFT', value: d.swift, mono: true }] : []),
        ...(d.iban ? [{ label: 'IBAN', value: d.iban, mono: true }] : []),
        { label: t('payments.bank.bank'), value: d.bankName },
        ...(d.upiId ? [{ label: t('payments.bank.upiId'), value: d.upiId, mono: true }] : []),
      ]
    : [];

  return (
    <View style={styles.root}>
      <DetailHeader title={t('payments.bank.title')} subtitle={t('payments.bank.subtitle')} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing[8] }]}
          keyboardShouldPersistTaps="handled"
        >
          {details.isLoading ? (
            <ActivityIndicator color={color.primary} style={{ marginTop: spacing[6] }} />
          ) : null}
          {details.error ? (
            <Card style={{ gap: spacing[2] }}>
              <Text variant="h3">{t('payments.bank.unavailable')}</Text>
              <Text variant="small" color={color.inkMuted}>
                {isApiError(details.error) ? details.error.message : t('payments.pay.tryAgain')}
              </Text>
              <Button
                label={t('common.actions.retry')}
                variant="secondary"
                size="md"
                onPress={() => void details.refetch()}
              />
            </Card>
          ) : null}
          {d ? (
            <>
              <Card dark style={{ gap: spacing[2] }}>
                <Text variant="small" color={color.onDarkMutedGradient}>
                  {t('payments.bank.transferExactly')}
                </Text>
                <View style={styles.between}>
                  <Text variant="h1" color={color.onDark} tabular>
                    {formatPrice(d.amountMinor, d.currency)}
                  </Text>
                  <CopyChip
                    label={t('payments.bank.amount')}
                    copied={copied === 'amount'}
                    onDark
                    onPress={() => copy('amount', (d.amountMinor / 100).toFixed(2))}
                  />
                </View>
                <View style={styles.refBox}>
                  <View style={{ flex: 1 }}>
                    <Text variant="caption" color={color.onDarkMutedGradient}>
                      {t('payments.bank.referenceHint')}
                    </Text>
                    <Text
                      variant="body"
                      weight="700"
                      color={palette.lime300}
                      selectable
                      numberOfLines={1}
                    >
                      {d.reference}
                    </Text>
                  </View>
                  <CopyChip
                    label={t('payments.bank.reference')}
                    copied={copied === 'reference'}
                    onDark
                    onPress={() => copy('reference', d.reference)}
                  />
                </View>
              </Card>

              <Card style={{ gap: spacing[1] }}>
                {rows.map((r) => (
                  <View key={r.label} style={styles.row}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="caption" color={color.inkMuted}>
                        {r.label}
                      </Text>
                      <Text variant="body" weight="600" selectable tabular={r.mono}>
                        {r.value}
                      </Text>
                    </View>
                    <CopyChip
                      label={r.label}
                      copied={copied === r.label}
                      onPress={() => copy(r.label, r.value)}
                    />
                  </View>
                ))}
                {d.notes ? (
                  <Text variant="caption" color={color.warning} style={{ marginTop: spacing[2] }}>
                    {d.notes}
                  </Text>
                ) : null}
              </Card>

              <Text variant="label" color={color.inkMuted} style={{ marginTop: spacing[2] }}>
                {t('payments.bank.afterTransfer')}
              </Text>
              <TextField
                label={t('payments.bank.utrLabel')}
                placeholder={t('payments.bank.utrPlaceholder', { example: '412345678901' })}
                value={utr}
                onChangeText={(v) => {
                  setUtr(v);
                  if (utrError) setUtrError(null);
                }}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={64}
                error={utrError}
                testID="utr"
                returnKeyType="done"
              />
              <Text variant="caption" color={color.inkMuted}>
                {t('payments.bank.utrHelp')}
              </Text>

              {proof ? (
                <View style={styles.proof}>
                  <FileText size={20} color={color.success} />
                  <Text variant="small" weight="600" style={{ flex: 1 }} numberOfLines={1}>
                    {proof.name}
                  </Text>
                  <Pressable
                    onPress={() => setProof(null)}
                    accessibilityRole="button"
                    accessibilityLabel={t('payments.bank.removeProof')}
                    hitSlop={10}
                  >
                    <X size={18} color={color.inkMuted} />
                  </Pressable>
                </View>
              ) : (
                <Button
                  label={t('payments.bank.attachProof')}
                  variant="ghost"
                  size="md"
                  icon={<Paperclip size={18} color={color.primary} />}
                  onPress={pickProof}
                />
              )}

              <Button
                label={progress ?? t('payments.bank.submitReference')}
                onPress={submit}
                loading={submitting}
                testID="submit-utr"
                style={{ marginTop: spacing[2] }}
              />
              <Text variant="caption" color={color.inkMuted} align="center">
                {t('payments.bank.verifyNote')}
              </Text>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function CopyChip({
  label,
  copied,
  onPress,
  onDark,
}: {
  label: string;
  copied: boolean;
  onPress: () => void;
  onDark?: boolean;
}) {
  const { t } = useI18n();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('payments.bank.copyA11y', { label })}
      hitSlop={6}
      style={[styles.copy, onDark ? styles.copyDark : styles.copyLight, copied && styles.copied]}
    >
      {copied ? (
        <Check size={14} color={palette.ink} />
      ) : (
        <Copy size={14} color={onDark ? color.onDark : color.primary} />
      )}
      <Text
        variant="caption"
        weight="700"
        color={copied ? palette.ink : onDark ? color.onDark : color.primary}
      >
        {copied ? t('common.actions.copied') : t('common.actions.copy')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  body: { paddingHorizontal: spacing[4], gap: spacing[3] },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[3],
    borderRadius: radius.md,
    backgroundColor: palette.forest950,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: HIT + 8,
    paddingVertical: spacing[1],
  },
  copy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    minHeight: 32,
    borderRadius: radius.pill,
  },
  copyLight: { backgroundColor: color.accentSoft },
  copyDark: { backgroundColor: palette.forest800, borderWidth: 1, borderColor: palette.forest600 },
  copied: { backgroundColor: palette.lime400, borderColor: palette.lime400 },
  proof: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[3],
    borderRadius: radius.card,
    backgroundColor: color.surfaceRaised,
    borderWidth: 1,
    borderColor: color.border,
  },
});
