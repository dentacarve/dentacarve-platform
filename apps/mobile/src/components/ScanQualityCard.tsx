import { useEffect, useRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import {
  CircleAlert,
  CircleCheck,
  Info,
  ScanSearch,
  Timer,
  TriangleAlert,
} from 'lucide-react-native';
import type { ScanIssue } from '@dd/shared';
import { Card, Chip, Text } from './ui';
import { useRerunScanQuality, useScanQuality } from '../hooks/scannerQueries';
import { fileScoreLabel, verdictView } from '../lib/scannerLogic';
import { tDynamic, useI18n } from '../i18n';
import { color, radius, spacing, tones } from '../theme';
import { track } from '../lib/analytics';

/**
 * Phase 4: automatic scan pre-check for a case. Shows the worst verdict, one row
 * per analysed file (score, summary, issues), polls while the worker runs.
 * `watch` changes (e.g. an upload finished) trigger a refetch.
 */
export function ScanQualityCard({ caseId, watch }: { caseId: string; watch?: unknown }) {
  const { t } = useI18n();
  const q = useScanQuality(caseId);
  const rerun = useRerunScanQuality(caseId);
  const first = useRef(true);
  const { refetch } = q;

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    void refetch();
  }, [watch, refetch]);

  // Funnel: report each settled check result once (verdict + issue count, no file names).
  const reported = useRef<string | null>(null);
  const settled = q.data && !q.data.pending && q.data.verdict ? q.data : null;
  useEffect(() => {
    if (!settled?.verdict) return;
    const issues = settled.files.reduce((n, f) => n + f.issues.length, 0);
    const key = `${caseId}:${settled.verdict}:${settled.files.length}:${issues}`;
    if (reported.current === key) return;
    reported.current = key;
    track('scan_check_result', { case_id: caseId, verdict: settled.verdict, issues });
  }, [caseId, settled]);

  if (q.isLoading) {
    return (
      <Card style={styles.row}>
        <ActivityIndicator color={color.primary} />
        <Text variant="small">{t('order.scanCheck.checking')}</Text>
      </Card>
    );
  }
  // Older API builds / check disabled: stay quiet rather than show an error box.
  if (q.isError || !q.data) return null;

  const d = q.data;
  if (!d.files.length && !d.pending) return null;
  const v = verdictL(d.verdict, d.pending);

  return (
    <Card
      style={{ gap: spacing[3] }}
      accessibilityLabel={t('order.scanCheck.a11y', { label: v.label })}
    >
      <View style={styles.row}>
        <ScanSearch size={20} color={color.primary} />
        <Text variant="h3" style={{ flex: 1 }}>
          {t('order.scanCheck.title')}
        </Text>
        <Chip label={v.label} tone={v.tone} />
      </View>

      {d.pending ? (
        <View style={styles.row}>
          <ActivityIndicator color={color.primary} />
          <Text variant="small" color={color.inkMuted} style={{ flex: 1 }}>
            {t('order.scanCheck.checkingLong')}
          </Text>
        </View>
      ) : null}

      {d.submitBlocked ? (
        <View
          style={[styles.note, { backgroundColor: tones.danger.bg }]}
          accessibilityLiveRegion="polite"
        >
          <CircleAlert size={18} color={color.danger} />
          <Text variant="small" color={color.danger} style={{ flex: 1 }}>
            {t('order.scanCheck.blocked')}
          </Text>
        </View>
      ) : null}

      {d.files.map((f) => {
        // Checking again: the old findings are out of date, so hide them until it finishes.
        const running = f.status === 'PENDING' || f.status === 'RUNNING';
        const fv = verdictL(f.verdict);
        return (
          <View key={f.id} style={styles.file}>
            <View style={styles.row}>
              <Text variant="small" weight="700" numberOfLines={1} style={{ flex: 1 }}>
                {f.fileName}
              </Text>
              <Text
                variant="small"
                weight="700"
                color={f.verdict && !running ? tones[fv.tone].fg : color.inkMuted}
                tabular
              >
                {fileScoreL(f)}
              </Text>
            </View>
            {f.summary && !running ? (
              <Text variant="caption" color={color.inkMuted}>
                {f.summary}
              </Text>
            ) : null}
            {f.error ? (
              <Text variant="caption" color={color.danger}>
                {f.error}
              </Text>
            ) : null}
            {(running ? [] : f.issues).map((i, idx) => (
              <IssueLine key={`${i.code}-${idx}`} issue={i} />
            ))}
          </View>
        );
      })}

      {d.estimatedDesignerMinutes != null ? (
        <View style={styles.row}>
          <Timer size={16} color={color.inkMuted} />
          <Text variant="caption" color={color.inkMuted}>
            {t('order.scanCheck.estimate', { min: d.estimatedDesignerMinutes })}
          </Text>
        </View>
      ) : null}

      {!d.pending && d.files.length ? (
        <Pressable
          onPress={() => rerun.mutate()}
          disabled={rerun.isPending}
          accessibilityRole="button"
          style={styles.textBtn}
        >
          <Text variant="small" weight="600" color={color.link}>
            {rerun.isPending ? t('order.scanCheck.rechecking') : t('order.scanCheck.checkAgain')}
          </Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

/** verdictView (lib/scannerLogic) with the label in the active language. */
function verdictL(...args: Parameters<typeof verdictView>) {
  const v = verdictView(...args);
  const [verdict, pending] = args;
  const key =
    pending && !verdict
      ? 'checking'
      : verdict === 'OK' || verdict === 'WARN' || verdict === 'BLOCK'
        ? verdict
        : 'none';
  return { ...v, label: tDynamic(`order.scanCheck.verdict.${key}`) ?? v.label };
}

/** fileScoreLabel with the status words translated ("87/100" stays as is). */
function fileScoreL(f: Parameters<typeof fileScoreLabel>[0]): string {
  if (f.status === 'DONE' && f.score != null) return fileScoreLabel(f);
  const key =
    f.status === 'DONE'
      ? 'done'
      : f.status === 'PENDING' || f.status === 'RUNNING'
        ? 'checking'
        : f.status === 'FAILED'
          ? 'failed'
          : 'skipped';
  return tDynamic(`order.scanCheck.file.${key}`) ?? fileScoreLabel(f);
}

function IssueLine({ issue }: { issue: ScanIssue }) {
  const Icon =
    issue.severity === 'error'
      ? CircleAlert
      : issue.severity === 'warn'
        ? TriangleAlert
        : issue.severity === 'info'
          ? Info
          : CircleCheck;
  const tint =
    issue.severity === 'error'
      ? color.danger
      : issue.severity === 'warn'
        ? color.warningIcon
        : color.inkMuted;
  return (
    <View style={styles.issue}>
      <Icon size={14} color={tint} style={{ marginTop: 2 }} />
      <Text variant="caption" style={{ flex: 1 }}>
        {issue.message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  file: { gap: 4, padding: spacing[3], borderRadius: radius.md, backgroundColor: color.surface },
  issue: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[2],
    padding: spacing[3],
    borderRadius: radius.md,
  },
  textBtn: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
