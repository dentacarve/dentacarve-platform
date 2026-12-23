import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FileText, Receipt, ReceiptText } from 'lucide-react-native';
import type { InvoiceDto } from '@dd/shared';
import { Card, Chip, EmptyState, Text } from '../../components/ui';
import { DetailHeader } from '../../components/DetailHeader';
import { useInvoices } from '../../hooks/queries';
import { usePullRefresh } from '../../hooks/usePullRefresh';
import { isApiError } from '../../lib/api';
import { formatDate, formatPrice } from '../../lib/format';
import { t as tr, tDynamic, useI18n } from '../../i18n';
import { openPdf, type PdfKind } from '../../lib/pdf';
import { color, HIT, radius, spacing } from '../../theme';

function invoiceDate(i: InvoiceDto): string {
  const at = i.issuedAt ?? i.paidAt;
  return at ? formatDate(at) : tr('account.invoices.draft');
}

/** Account → Invoices & receipts. Tap → branded PDF (preview on iOS, share sheet on Android). */
export function InvoicesScreen() {
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { data, isLoading, refetch } = useInvoices();
  const pull = usePullRefresh(refetch);
  const [busy, setBusy] = useState<string | null>(null);

  async function open(kind: PdfKind, id: string, title: string) {
    const key = `${kind}:${id}`;
    setBusy(key);
    try {
      await openPdf(nav, { kind, id, title, fileName: title });
    } catch (e) {
      Alert.alert(
        t('account.invoices.pdfUnavailable'),
        isApiError(e) || e instanceof Error ? e.message : t('payments.pay.tryAgain'),
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={styles.root}>
      <DetailHeader title={t('account.invoices.title')} subtitle={t('account.invoices.subtitle')} />
      <FlatList
        data={data?.items ?? []}
        keyExtractor={(i) => i.id}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing[8] }]}
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={color.primary}
          />
        }
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator color={color.primary} style={{ marginTop: spacing[6] }} />
          ) : (
            <EmptyState
              icon={<ReceiptText size={28} color={color.primary} />}
              title={t('account.invoices.emptyTitle')}
              body={t('account.invoices.emptyBody')}
            />
          )
        }
        renderItem={({ item: i }) => {
          const credit = i.kind === 'CREDIT_NOTE';
          const kindLabel = credit
            ? t('account.invoices.creditNote')
            : t('account.invoices.invoice');
          const desc = i.lines[0]?.description ?? kindLabel;
          return (
            <Card style={{ gap: spacing[3] }}>
              <Pressable
                onPress={() => open('invoice', i.id, i.number)}
                accessibilityRole="button"
                accessibilityLabel={t('account.invoices.rowA11y', {
                  kind: kindLabel,
                  number: i.number,
                  amount: formatPrice(i.totalMinor, i.currency),
                  date: invoiceDate(i),
                })}
                style={styles.row}
                testID={`invoice-${i.number}`}
              >
                <View style={styles.icon}>
                  <FileText size={20} color={color.success} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="body" weight="700" numberOfLines={1}>
                    {i.number}
                  </Text>
                  <Text variant="caption" color={color.inkMuted} numberOfLines={1}>
                    {desc}
                    {i.lines.length > 1
                      ? ` ${t('account.invoices.moreLines', { count: i.lines.length - 1 })}`
                      : ''}
                  </Text>
                  <Text variant="caption" color={color.inkMuted}>
                    {invoiceDate(i)}
                    {i.taxMinor
                      ? ` · ${t('account.invoices.inclGst', { amount: formatPrice(i.taxMinor, i.currency) })}`
                      : i.isExport
                        ? ` · ${t('account.invoices.exportLut')}`
                        : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text variant="body" weight="700" tabular>
                    {credit ? '−' : ''}
                    {formatPrice(i.totalMinor, i.currency)}
                  </Text>
                  <Chip
                    label={
                      credit
                        ? t('account.invoices.creditNote')
                        : (tDynamic(`account.invoices.status.${i.status}`) ??
                          i.status.charAt(0) + i.status.slice(1).toLowerCase())
                    }
                    tone={i.status === 'PAID' ? 'success' : credit ? 'neutral' : 'warning'}
                  />
                </View>
              </Pressable>
              <View style={styles.actions}>
                <PdfButton
                  label={t('account.invoices.invoicePdf')}
                  Icon={FileText}
                  busy={busy === `invoice:${i.id}`}
                  onPress={() => open('invoice', i.id, i.number)}
                />
                {i.paymentId ? (
                  <PdfButton
                    label={t('account.invoices.receipt')}
                    Icon={Receipt}
                    busy={busy === `receipt:${i.paymentId}`}
                    onPress={() =>
                      open(
                        'receipt',
                        i.paymentId!,
                        t('account.invoices.receiptTitle', { number: i.number }),
                      )
                    }
                  />
                ) : null}
              </View>
            </Card>
          );
        }}
      />
    </View>
  );
}

function PdfButton({
  label,
  Icon,
  busy,
  onPress,
}: {
  label: string;
  Icon: typeof FileText;
  busy: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.pdfBtn, pressed && { opacity: 0.85 }]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={color.primary} />
      ) : (
        <Icon size={16} color={color.primary} />
      )}
      <Text variant="small" weight="700" color={color.primary}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  list: { paddingHorizontal: spacing[4], gap: spacing[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.successBg,
  },
  actions: { flexDirection: 'row', gap: spacing[2] },
  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: HIT - 8,
    paddingHorizontal: spacing[3],
    borderRadius: radius.pill,
    backgroundColor: color.accentSoft,
  },
});
