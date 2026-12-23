import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { type RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Box, ChevronRight, Lock, MessageSquare, RotateCw } from 'lucide-react-native';
import type { File } from 'expo-file-system';
import { fetchDesignHtml } from './designHtml';
import { HtmlPreviewModal } from './HtmlPreviewModal';
import { Button, Card, Chip, FilterPill, Text } from '../../components/ui';
import { DetailHeader } from '../../components/DetailHeader';
import {
  ViewerWebView,
  type ViewerEvent,
  type ViewerHandle,
  type ViewerMode,
} from '../../features/viewer/ViewerWebView';
import { qk, useCase, useCredits, useInvalidateCase } from '../../hooks/queries';
import { useCaseTypeNames } from '../../hooks/useCaseTypeNames';
import { api, isApiError } from '../../lib/api';
import { devSettings } from '../../lib/devSettings';
import { downloadUrlToCache } from '../../lib/download';
import { formatDurationShort, formatPrice, formatPriceShort, teethLabel } from '../../lib/format';
import { alpha, color, palette, radius, spacing } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';
import { track } from '../../lib/analytics';
import { flipX, t as tr, useI18n, type TKey } from '../../i18n';
import { tierLabel } from '../../components/CaseCard';
import { formatCredits } from '@dd/shared';

const MODES: { key: ViewerMode; label: TKey }[] = [
  { key: 'solid', label: 'cases.preview.modeSolid' },
  { key: 'margin', label: 'cases.preview.modeMargin' },
  { key: 'wire', label: 'cases.preview.modeMesh' },
];

/** Protected 3D preview + approve / request changes (Approve.dc.html). */
export function PreviewScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'Preview'>>();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { data: c } = useCase(params.caseId);
  const typeName = useCaseTypeNames();
  const invalidate = useInvalidateCase();
  const qc = useQueryClient();
  const viewer = useRef<ViewerHandle>(null);
  const [mode, setMode] = useState<ViewerMode>('solid');
  const [loading, setLoading] = useState(true);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const [versionId, setVersionId] = useState(params.designVersionId);
  const [html, setHtml] = useState<File | null>(null);
  const [htmlBusy, setHtmlBusy] = useState(false);
  const { t } = useI18n();
  const credits = useCredits();
  // Plan credits pay for this case: say so on the approve button, not a price.
  const balance = credits.data?.balanceCenti;
  const coveredByCredits = c?.creditsCenti != null && balance != null && balance >= c.creditsCenti;

  const version =
    c?.designVersions.find((v) => v.id === versionId) ??
    c?.designVersions[c.designVersions.length - 1];
  // Protected preview (watermarked, perturbed copy — never the manufacturable
  // file) + designer comments for this version.
  const dv = useQuery({
    queryKey: ['designVersion', params.caseId, version?.id],
    queryFn: () => api().cases.designVersion(params.caseId, version!.id),
    enabled: !!version,
    staleTime: 60_000,
  });
  const [viewerReady, setViewerReady] = useState(false);
  const loadedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!viewerReady || !version || dv.isLoading) return;
    if (loadedFor.current === version.id) return;
    loadedFor.current = version.id;
    track('design_preview_viewed', { case_id: params.caseId, version: version.number });
    setLoading(true);
    const preview = dv.data?.preview;
    if (devSettings.isMock() || !preview) {
      viewer.current?.loadDemo();
      if (!devSettings.isMock() && dv.isError) setViewerError(tr('cases.preview.unavailable'));
      return;
    }
    (async () => {
      try {
        const file = await downloadUrlToCache(preview.url, `${preview.fileId}.${preview.format}`);
        viewer.current?.loadBase64(preview.format, await file.base64());
        setViewerError(null);
      } catch (err) {
        setViewerError(err instanceof Error ? err.message : tr('cases.preview.loadError'));
        viewer.current?.loadDemo();
      }
    })();
  }, [viewerReady, version, dv.isLoading, dv.isError, dv.data, params.caseId]);

  const onEvent = useCallback((e: ViewerEvent) => {
    if (e.type === 'ready') setViewerReady(true);
    else if (e.type === 'loaded') setLoading(false);
    else if (e.type === 'error') {
      setViewerError(e.message);
      setLoading(false);
    }
  }, []);

  if (!c) {
    return (
      <View style={styles.root}>
        <DetailHeader title={t('cases.preview.title')} />
        <ActivityIndicator color={color.primary} style={{ marginTop: spacing[8] }} />
      </View>
    );
  }

  const canDecide =
    c.status === 'PREVIEW_READY' &&
    !!version &&
    (dv.data ? dv.data.canApprove || dv.data.canRequestChanges : true);
  const notes = dv.data
    ? [
        ...(dv.data.notes ? [{ author: t('cases.preview.designer'), body: dv.data.notes }] : []),
        ...dv.data.comments.map((x) => ({ author: x.authorName ?? 'DentaCarve', body: x.body })),
      ]
    : (c.designerNotes ?? []);
  const material =
    typeof c.rx.material === 'string'
      ? c.rx.material.charAt(0) + c.rx.material.slice(1).toLowerCase().replace(/_/g, ' ')
      : '';
  const shade = typeof c.rx.shade === 'string' ? c.rx.shade : '';
  const submittedAt = c.timeline.find((ev) => ev.toStatus === 'SUBMITTED')?.at;
  const readyAt = [...c.timeline].reverse().find((ev) => ev.toStatus === 'PREVIEW_READY')?.at;
  const slaMet =
    submittedAt && readyAt
      ? Math.round((Date.parse(readyAt) - Date.parse(submittedAt)) / 60_000)
      : null;

  /** Review loop: the designer's exocad HTML (or a generated one) — full 3D scene in a WebView. */
  async function openHtml() {
    if (!version) return;
    setHtmlBusy(true);
    try {
      setHtml(await fetchDesignHtml(c!.id, version.id, c!.reference, version.number));
    } catch (e) {
      Alert.alert(t('cases.preview.htmlError'), isApiError(e) ? e.message : t('cases.pleaseRetry'));
    } finally {
      setHtmlBusy(false);
    }
  }

  /** Approving uses credits or leads to payment: ask once before doing it. */
  function confirmApprove() {
    if (!version || !c) return;
    const body = coveredByCredits
      ? t('cases.preview.confirmCredits', { credits: formatCredits(c.creditsCenti) })
      : c.amountMinor != null && c.currency
        ? t('cases.preview.confirmAmount', { amount: formatPriceShort(c.amountMinor, c.currency) })
        : t('cases.preview.confirmPlain');
    Alert.alert(t('cases.preview.confirmTitle'), body, [
      { text: t('common.actions.cancel'), style: 'cancel' },
      { text: t('cases.preview.confirmOk'), onPress: () => void approve() },
    ]);
  }

  async function approve() {
    if (!version) return;
    setApproving(true);
    try {
      // The approved case already says whether credits covered it; seed the cache so
      // the payment sheet opens on the right state (credits / pay) without a flash.
      const approved = await api().cases.approve(c!.id, { designVersionId: version.id });
      qc.setQueryData(qk.case(c!.id), approved);
      invalidate(c!.id);
      nav.navigate('Payment', { caseId: c!.id });
    } catch (e) {
      Alert.alert(
        t('cases.preview.approveError'),
        isApiError(e) ? e.message : t('cases.pleaseRetry'),
      );
    } finally {
      setApproving(false);
    }
  }

  return (
    <View style={styles.root}>
      <DetailHeader
        title={c.reference}
        subtitle={[
          `${typeName(c.caseTypeCode)} ${c.teeth.join(', ')}`.trim(),
          `${material} ${shade}`.trim(),
          version ? t('cases.draftN', { n: version.number }) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        right={c.tierCode === 'RUSH' ? <Chip label={t('cases.rush')} tone="rush" /> : undefined}
      />
      <ScrollView contentContainerStyle={styles.body} scrollEnabled>
        <View
          style={styles.viewer}
          accessible
          accessibilityLabel={t('cases.preview.viewerA11y', {
            type: typeName(c.caseTypeCode).toLowerCase(),
            teeth: teethLabel(c.teeth),
          })}
        >
          <ViewerWebView ref={viewer} onEvent={onEvent} />
          {/* Watermark: case reference tiled over the canvas, can't be cropped out of a screenshot. */}
          <View style={styles.watermark} pointerEvents="none">
            {Array.from({ length: 4 }).map((_, i) => (
              <Text
                key={i}
                variant="caption"
                weight="700"
                color={alpha(color.onDark, 0.09)}
                style={styles.wmText}
              >
                DENTACARVE · {c.reference} · {t('cases.preview.watermark')}
              </Text>
            ))}
          </View>
          <View style={styles.protected} pointerEvents="none">
            <Lock size={12} color={color.warning} />
            <Text variant="caption" weight="600" color={color.warning} style={{ fontSize: 11 }}>
              {t('cases.preview.protected')}
            </Text>
          </View>
          <View style={styles.hint} pointerEvents="none">
            <RotateCw size={14} color={color.border} />
            <Text variant="caption" color={color.border} style={{ fontSize: 12 }}>
              {t('cases.preview.gestureHint')}
            </Text>
          </View>
          {loading ? (
            <ActivityIndicator style={StyleSheet.absoluteFill} color={palette.lime400} />
          ) : null}
        </View>
        {viewerError ? (
          <Text variant="caption" color={color.warning}>
            {t('cases.preview.sampleModel', { error: viewerError })}
          </Text>
        ) : null}
        {version ? (
          <Button
            label={
              dv.data?.designHtml
                ? t('cases.preview.openDesignerHtml')
                : t('cases.preview.openHtml')
            }
            variant="ghost"
            size="md"
            loading={htmlBusy}
            icon={<Box size={18} color={color.primary} />}
            onPress={() => void openHtml()}
          />
        ) : null}
        <HtmlPreviewModal
          file={html}
          title={`${c.reference} · ${t('cases.draftN', { n: version?.number ?? 1 })}`}
          onClose={() => setHtml(null)}
        />

        <View style={styles.modes} accessibilityRole="tablist">
          {MODES.map((m) => (
            <View key={m.key} style={{ flex: 1 }}>
              <FilterPill
                label={t(m.label)}
                onDark={false}
                selected={mode === m.key}
                onPress={() => {
                  setMode(m.key);
                  viewer.current?.setMode(m.key);
                }}
              />
            </View>
          ))}
          {c.designVersions.length > 1 ? (
            <View style={{ flex: 1 }}>
              <FilterPill
                label={c.designVersions.map((v) => `v${v.number}`).join(' / ')}
                onDark={false}
                selected={false}
                onPress={() => {
                  const idx = c.designVersions.findIndex((v) => v.id === version?.id);
                  const next = c.designVersions[(idx + 1) % c.designVersions.length];
                  if (next) setVersionId(next.id);
                  viewer.current?.reset();
                }}
              />
            </View>
          ) : null}
        </View>

        {notes.length ? (
          <Card
            style={styles.comments}
            onPress={() => nav.navigate('CaseDetail', { caseId: c.id })}
            accessibilityLabel={t('cases.preview.commentsA11y', {
              count: notes.length,
              last: notes[notes.length - 1]?.body ?? '',
            })}
          >
            <MessageSquare size={20} color={color.success} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="body" weight="700" style={{ fontSize: 15 }}>
                {t(
                  notes.length === 1 ? 'cases.preview.commentsOne' : 'cases.preview.commentsMany',
                  {
                    count: notes.length,
                  },
                )}
              </Text>
              <Text variant="caption" color={color.inkMuted} numberOfLines={1}>
                {notes[notes.length - 1]?.body}
              </Text>
            </View>
            <ChevronRight size={18} color={color.inkMuted} style={flipX()} />
          </Card>
        ) : null}

        <Card style={{ gap: spacing[2] }}>
          <Row
            label={t('cases.preview.slaLabel', { tier: tierLabel(c.tierCode) })}
            value={
              slaMet == null
                ? '—'
                : slaMet < 1
                  ? t('cases.preview.onTime')
                  : t('cases.preview.metIn', { time: formatDurationShort(slaMet) })
            }
            valueColor={color.success}
          />
          <Row
            label={t('cases.preview.price')}
            value={
              c.coveredByCredits
                ? t('cases.detail.coveredByCredits')
                : t(c.teeth.length > 1 ? 'cases.preview.priceUnits' : 'cases.preview.priceUnit', {
                    price: formatPrice(c.amountMinor, c.currency),
                    count: Math.max(1, c.teeth.length),
                  })
            }
          />
          <Row
            label={t('cases.preview.files')}
            value={
              c.coveredByCredits || c.filesReleased
                ? t('cases.preview.unlocked')
                : t('cases.detail.unlockAfterPayment')
            }
          />
        </Card>
      </ScrollView>

      {canDecide ? (
        <View style={[styles.bar, { paddingBottom: insets.bottom + spacing[3] }]}>
          <Button
            label={t('cases.preview.requestChanges')}
            variant="ghostOnDark"
            style={{ flex: 1 }}
            onPress={() =>
              nav.navigate('RequestChanges', { caseId: c.id, designVersionId: version!.id })
            }
          />
          <Button
            label={
              coveredByCredits
                ? t('cases.preview.approveCredits', {
                    credits: formatCredits(c.creditsCenti),
                  })
                : c.amountMinor != null && c.currency
                  ? t('cases.preview.approveAmount', {
                      amount: formatPriceShort(c.amountMinor, c.currency),
                    })
                  : t('cases.preview.approve')
            }
            accessibilityHint={t('cases.preview.approveHint')}
            style={{ flex: 1.25 }}
            onPress={confirmApprove}
            loading={approving}
            testID="approve"
          />
        </View>
      ) : null}
    </View>
  );
}

function Row({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <View style={styles.row}>
      <Text variant="small" color={color.inkMuted}>
        {label}
      </Text>
      <Text variant="small" weight="600" color={valueColor ?? color.ink} tabular>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  body: { paddingHorizontal: spacing[4], paddingBottom: spacing[6], gap: spacing[3] },
  viewer: {
    height: 320,
    borderRadius: radius.cardLg,
    overflow: 'hidden',
    backgroundColor: color.surfaceDarkDeep,
  },
  watermark: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-around',
    alignItems: 'center',
    transform: [{ rotate: '-18deg' }],
  },
  wmText: { letterSpacing: 2 },
  protected: {
    position: 'absolute',
    top: 10,
    start: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: color.warningBg,
  },
  hint: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: color.surfaceDark,
  },
  modes: { flexDirection: 'row', gap: spacing[2] },
  comments: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  bar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: spacing[4],
    paddingTop: 14,
    backgroundColor: color.surfaceDarkDeep,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
});
