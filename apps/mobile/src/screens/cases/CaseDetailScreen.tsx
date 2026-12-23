import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  FileBox,
  Eye,
  Hourglass,
  Lock,
  MessageCircle,
  MessageSquareText,
  Sparkles,
  Timer,
} from 'lucide-react-native';
import { Button, Card, Chip, Text } from '../../components/ui';
import { DetailHeader } from '../../components/DetailHeader';
import { Timeline } from '../../components/Timeline';
import { FinalFilesCard, OUTPUT_KINDS } from '../../components/FinalFilesCard';
import { ScanQualityCard } from '../../components/ScanQualityCard';
import { OnHoldCard } from '../../components/OnHoldCard';
import { REVIEW_ATTACHMENT_SLOT } from '@dd/shared';
import { DraftHistoryCard } from './DraftHistoryCard';
import { useCase, useInvalidateCase } from '../../hooks/queries';
import { api, isApiError } from '../../lib/api';
import { useCaseTypeNames } from '../../hooks/useCaseTypeNames';
import { useNow } from '../../hooks/useNow';
import { openPayments } from '../../lib/payments';
import { filesUnlocked } from '../../lib/paymentState';
import {
  customerStatusLabel,
  formatDateTime,
  formatFileSize,
  formatPrice,
  formatSla,
  statusTone,
  teethLabel,
} from '../../lib/format';
import { color, palette, radius, spacing } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';
import { usePullRefresh } from '../../hooks/usePullRefresh';
import { useI18n } from '../../i18n';
import { tierLabel } from '../../components/CaseCard';

function rxLine(rx: Record<string, unknown>): string {
  const material =
    typeof rx.material === 'string' ? rx.material.replace(/_/g, ' ').toLowerCase() : '';
  const shade = typeof rx.shade === 'string' ? rx.shade : '';
  return [material && material.charAt(0).toUpperCase() + material.slice(1), shade]
    .filter(Boolean)
    .join(' ');
}

export function CaseDetailScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'CaseDetail'>>();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { data: c, isLoading, refetch } = useCase(params.caseId);
  const pull = usePullRefresh(refetch);
  const typeName = useCaseTypeNames();
  const now = useNow(15_000);
  const invalidate = useInvalidateCase();
  const [submitting, setSubmitting] = useState(false);
  const { t } = useI18n();

  /** Drafts (e.g. created from an imported scan) are submitted here. Server errors (422 scan check, price change) are shown verbatim. */
  async function submitDraft(id: string, expectedTotalMinor: number) {
    setSubmitting(true);
    try {
      await api().cases.submit(id, { expectedTotalMinor, acceptedPolicyVersions: [] });
      invalidate(id);
    } catch (e) {
      Alert.alert(
        t('cases.detail.submitError'),
        isApiError(e) ? e.message : t('cases.pleaseRetry'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (isLoading || !c) {
    return (
      <View style={styles.root}>
        <DetailHeader title={t('cases.detail.title')} />
        <ActivityIndicator style={{ marginTop: spacing[8] }} color={color.primary} />
      </View>
    );
  }

  const latest = c.designVersions[c.designVersions.length - 1];
  const sla = formatSla(c.slaDueAt, c.status, now);
  const outputs = c.files.filter((f) => OUTPUT_KINDS.has(f.kind));
  // Scans only: not design files (outputs / HTML / previews) nor change-request attachments.
  const inputs = c.files.filter(
    (f) =>
      !OUTPUT_KINDS.has(f.kind) &&
      f.kind !== 'PREVIEW_GLB' &&
      f.kind !== 'DESIGN_HTML' &&
      !f.designVersionId &&
      f.slot !== REVIEW_ATTACHMENT_SLOT,
  );
  const canChat = c.status !== 'DRAFT' && c.status !== 'CANCELLED';
  const released = filesUnlocked(c.status);
  // Server-side open payment first (resumes a transfer started on web/another device);
  // the device-stored id is only a fallback for older API builds.
  const localPayment = openPayments.get(c.id);
  const openPaymentId = c.openPayment?.id ?? localPayment?.paymentId ?? null;
  const subtitle = [
    `${typeName(c.caseTypeCode)} ${c.teeth.join(', ')}`.trim(),
    rxLine(c.rx),
    latest ? t('cases.draftN', { n: latest.number }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const notes = c.designerNotes ?? [];
  const customerNotes = typeof c.rx.notes === 'string' ? c.rx.notes : '';

  return (
    <View style={styles.root}>
      <DetailHeader
        title={c.reference}
        subtitle={subtitle}
        right={c.tierCode === 'RUSH' ? <Chip label={t('cases.rush')} tone="rush" /> : undefined}
      />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing[8] }]}
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={color.primary}
          />
        }
      >
        <View style={styles.statusRow}>
          <Chip label={customerStatusLabel(c.status, c.statusLabel)} tone={statusTone(c.status)} />
          {sla.label ? (
            <Chip label={sla.label} tone={sla.tone === 'neutral' ? 'neutral' : sla.tone} />
          ) : null}
          {c.intakeChannel === 'WHATSAPP' ? (
            <Chip label={t('cases.detail.viaWhatsApp')} tone="success" />
          ) : null}
        </View>

        {c.status === 'PREVIEW_READY' && latest ? (
          <Card dark style={{ gap: spacing[3] }}>
            <View style={styles.iconRow}>
              <View style={styles.badge}>
                <Eye size={20} color={palette.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="h3" color={color.onDark}>
                  {t(
                    latest.number > 1
                      ? 'cases.detail.revisedDraftReady'
                      : 'cases.detail.draftReady',
                    { n: latest.number },
                  )}
                </Text>
                <Text variant="small" color={color.onDarkMutedGradient}>
                  {t('cases.detail.draftReadyBody')}
                </Text>
              </View>
            </View>
            <Button
              label={t('cases.detail.viewDesign')}
              onPress={() => nav.navigate('Preview', { caseId: c.id, designVersionId: latest.id })}
              icon={<Eye size={18} color={color.onAccent} />}
            />
          </Card>
        ) : null}

        {canChat ? (
          <Button
            label={t('cases.detail.chat')}
            variant="ghost"
            size="md"
            icon={<MessageCircle size={18} color={color.primary} />}
            onPress={() => nav.navigate('CaseChat', { caseId: c.id, reference: c.reference })}
          />
        ) : null}

        {c.status === 'AWAITING_PAYMENT' ? (
          <Card dark style={{ gap: spacing[3] }}>
            <Text variant="h3" color={color.onDark}>
              {t('cases.detail.payTitle')}
            </Text>
            <Text variant="small" color={color.onDarkMutedGradient}>
              {t('cases.detail.payBody')}
            </Text>
            <Button
              label={t('cases.detail.payAmount', {
                amount: formatPrice(c.amountMinor, c.currency),
              })}
              onPress={() => nav.navigate('Payment', { caseId: c.id })}
            />
          </Card>
        ) : null}

        {c.status === 'PAYMENT_VERIFICATION' ? (
          <Card style={{ gap: spacing[3] }}>
            <View style={styles.iconRow}>
              <Hourglass size={20} color={color.warningIcon} />
              <View style={{ flex: 1 }}>
                <Text variant="h3">{t('cases.detail.verifyingTitle')}</Text>
                <Text variant="small" color={color.inkMuted}>
                  {t('cases.detail.verifyingBody')}
                </Text>
              </View>
            </View>
            {openPaymentId ? (
              <Button
                label={t('cases.detail.viewPaymentStatus')}
                variant="secondary"
                size="md"
                onPress={() =>
                  nav.navigate('PaymentStatus', { paymentId: openPaymentId, caseId: c.id })
                }
              />
            ) : null}
          </Card>
        ) : null}

        {c.status === 'PAID' ? (
          <Card style={styles.iconRow}>
            <ActivityIndicator color={color.primary} />
            <Text variant="small" style={{ flex: 1 }}>
              {t('cases.detail.paidUnlocking')}
            </Text>
          </Card>
        ) : null}

        {c.coveredByCredits && released ? (
          <Card style={styles.iconRow}>
            <Sparkles size={20} color={color.success} />
            <Text variant="small" style={{ flex: 1 }}>
              {t('cases.detail.paidWithCredits')}
            </Text>
          </Card>
        ) : null}

        {c.status === 'ON_HOLD' ? <OnHoldCard c={c} /> : null}

        {c.status === 'DRAFT' || c.status === 'ON_HOLD' ? (
          <ScanQualityCard caseId={c.id} watch={inputs.length} />
        ) : null}

        {c.status === 'DRAFT' && c.allowedActions.includes('submit') && c.amountMinor != null ? (
          <Card style={{ gap: spacing[3] }}>
            <Text variant="h3">{t('cases.detail.draftTitle')}</Text>
            <Text variant="small" color={color.inkMuted}>
              {t('cases.detail.draftBody', { amount: formatPrice(c.amountMinor, c.currency) })}
            </Text>
            <Button
              label={t('cases.detail.submitOrder')}
              loading={submitting}
              onPress={() => void submitDraft(c.id, c.amountMinor!)}
            />
          </Card>
        ) : null}

        {released && outputs.length ? <FinalFilesCard files={outputs} /> : null}

        {c.designVersions.length ? (
          <DraftHistoryCard
            caseId={c.id}
            reference={c.reference}
            refreshKey={`${c.status}:${c.designVersions.length}`}
          />
        ) : null}

        <Card style={styles.facts}>
          <Fact label={t('cases.detail.factTurnaround')} value={tierLabel(c.tierCode)} />
          <Fact
            label={t('cases.detail.factDue')}
            value={c.slaDueAt ? formatDateTime(c.slaDueAt) : '—'}
            icon={<Timer size={14} color={color.inkMuted} />}
          />
          <Fact label={t('cases.detail.factTeeth')} value={teethLabel(c.teeth)} />
          <Fact
            label={t('cases.detail.factPrice')}
            value={
              c.coveredByCredits
                ? t('cases.detail.coveredByCredits')
                : c.teeth.length > 1
                  ? t('cases.detail.priceUnits', {
                      price: formatPrice(c.amountMinor, c.currency),
                      count: c.teeth.length,
                    })
                  : formatPrice(c.amountMinor, c.currency)
            }
          />
          <Fact
            label={t('cases.detail.factFiles')}
            value={released ? t('cases.detail.released') : t('cases.detail.unlockAfterPayment')}
            icon={released ? undefined : <Lock size={14} color={color.inkMuted} />}
          />
          {c.patientReference ? (
            <Fact label={t('cases.detail.factPatientRef')} value={c.patientReference} />
          ) : null}
        </Card>

        {notes.length || customerNotes ? (
          <Card style={{ gap: spacing[3] }}>
            <View style={styles.iconRow}>
              <MessageSquareText size={20} color={color.success} />
              <Text variant="h3">{t('cases.detail.notes')}</Text>
            </View>
            {customerNotes ? (
              <Note author={t('cases.detail.yourRxNote')} body={customerNotes} />
            ) : null}
            {notes.map((n) => (
              <Note
                key={n.id}
                author={n.author ?? n.authorName ?? t('cases.detail.team')}
                body={n.body}
                at={n.at ?? n.createdAt}
              />
            ))}
          </Card>
        ) : null}

        <Card style={{ gap: spacing[3] }}>
          <Text variant="h3">{t('cases.detail.status')}</Text>
          {c.timeline.length ? (
            <Timeline events={c.timeline} />
          ) : (
            <Text variant="small" color={color.inkMuted}>
              {t('cases.detail.notSubmitted')}
            </Text>
          )}
        </Card>

        {inputs.length ? (
          <Card style={{ gap: spacing[2] }}>
            <Text variant="h3">{t('cases.detail.yourScans')}</Text>
            {inputs.map((f) => (
              <View key={f.id} style={styles.fileRow}>
                <FileBox size={18} color={color.inkMuted} />
                <Text variant="small" style={{ flex: 1 }} numberOfLines={1}>
                  {f.displayName}
                </Text>
                <Text variant="caption" color={color.inkMuted}>
                  {formatFileSize(f.sizeBytes)}
                </Text>
              </View>
            ))}
          </Card>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Fact({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <View style={styles.fact}>
      <Text variant="small" color={color.inkMuted}>
        {label}
      </Text>
      <View style={styles.factValue}>
        {icon}
        <Text variant="small" weight="600" tabular>
          {value}
        </Text>
      </View>
    </View>
  );
}

function Note({ author, body, at }: { author: string; body: string; at?: string }) {
  return (
    <View style={styles.note}>
      <Text variant="caption" weight="700" color={color.success}>
        {author}
        {at ? (
          <Text variant="caption" color={color.inkMuted}>{`  ${formatDateTime(at)}`}</Text>
        ) : null}
      </Text>
      <Text variant="small" weight="400">
        {body}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  body: { paddingHorizontal: spacing[4], gap: spacing[3] },
  statusRow: { flexDirection: 'row', gap: spacing[2], flexWrap: 'wrap' },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: palette.aqua400,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facts: { gap: spacing[2] },
  fact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 24,
  },
  factValue: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: 44 },
  note: { gap: 4, padding: spacing[3], borderRadius: radius.md, backgroundColor: color.surface },
});
