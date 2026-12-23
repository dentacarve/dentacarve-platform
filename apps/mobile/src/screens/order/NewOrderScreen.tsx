import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import {
  CircleCheck,
  Crown,
  Crosshair,
  FileUp,
  Ruler,
  Shield,
  Sparkles,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react-native';
import {
  type CaseTypeDto,
  formatMb,
  INTAKE_NOTE_MAX,
  intakeContentType,
  intakeKindFor,
  type InputSlot,
  type RxIssue,
  TIER_SEEDS,
  type TierDto,
} from '@dd/shared';
import {
  Button,
  Chip,
  GradientHeader,
  IconButton,
  ProgressBar,
  Text,
  TextField,
} from '../../components/ui';
import { ToothChart } from '../../components/ToothChart';
import { ScanQualityCard } from '../../components/ScanQualityCard';
import { VoiceNoteRecorder, type VoiceNoteClip } from '../../components/VoiceNote';
import { useCaseTypes, useTiers } from '../../hooks/queries';
import { api, isApiError } from '../../lib/api';
import { devSettings } from '../../lib/devSettings';
import {
  formatDateTime,
  formatFileSize,
  formatPrice,
  formatTurnaround,
  teethLabel,
} from '../../lib/format';
import { coverageLabel } from '../../lib/format';
import { useI18n } from '../../i18n';
import { uploadCaseFile } from '../../lib/upload';
import { track } from '../../lib/analytics';
import { useActiveOrgId } from '../../providers/AuthProvider';
import { alpha, color, palette, radius, shadow, spacing } from '../../theme';
import { RxFields, useRxOptions } from '../../components/RxFields';
import {
  checkSlotFile,
  checkVoiceNote,
  clipDuration,
  detailsIssue,
  dueAt,
  fallbackRxForm,
  slotLabel,
  initialRx,
  ORDER_STEPS,
  type OrderStep,
  progressLabel,
  rxAnswerLabel,
  rxIssues,
  type RxValue,
  uploadStepIssue,
  validateTeeth,
  visibleRxFields,
} from './orderLogic';
import { useIntakeLimits } from './useIntakeLimits';

type Step = OrderStep | 'done';
const ICONS: Record<string, typeof Crown> = {
  FIXED: Crown,
  IMPLANT: Wrench,
  REMOVABLE: Shield,
  ORTHO: Ruler,
  SURGICAL: Crosshair,
  AESTHETIC: Sparkles,
};

interface UploadItem {
  key: string;
  slot: string;
  name: string;
  size: number;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  fileId?: string;
  error?: string;
}

interface VoiceState {
  progress?: number;
  fileId?: string;
  error?: string | null;
}

/** Promise range from the API's TierDto (min–max); seed fallback for older API builds / demo mode. */
function tierRange(t: TierDto): { min: number | undefined; max: number } {
  return {
    min:
      t.minDurationMinutes ??
      TIER_SEEDS.find((x) => x.code === t.code)?.minDurationMinutes ??
      undefined,
    max: t.maxDurationMinutes ?? t.durationMinutes,
  };
}

/**
 * New order, upload first (founder, 2026-12): 1 Upload (scan files, other
 * attachments, comment, voice note) → 2 Details on one page (case type, teeth
 * when needed, Rx, turnaround) → 3 Review & submit. The draft is created on
 * the first upload with no case type (POST /cases/intake); Details sets it.
 */
export function NewOrderScreen() {
  const nav = useNavigation();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const orgId = useActiveOrgId();
  const { data: caseTypes, isLoading: typesLoading } = useCaseTypes();
  // Scan / other-attachment / voice limits from the admin setting files.intake.
  const { limits: intakeLimits, scan: INTAKE_SCAN_SLOT, slots: INTAKE_SLOTS } = useIntakeLimits();

  const [step, setStep] = useState<Step>('upload');
  const scrollRef = useRef<ScrollView>(null);
  // Each step starts at the top (the page kept the previous step's scroll position).
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);
  const [caseId, setCaseId] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [note, setNote] = useState('');
  const [voice, setVoice] = useState<VoiceNoteClip | null>(null);
  const [voiceState, setVoiceState] = useState<VoiceState>({});
  const [caseType, setCaseType] = useState<CaseTypeDto | null>(null);
  const [teeth, setTeeth] = useState<number[]>([]);
  const [rx, setRx] = useState<RxValue>({});
  const [rxErrors, setRxErrors] = useState<RxIssue[]>([]);
  const [patientRef, setPatientRef] = useState('');
  const [tierCode, setTierCode] = useState<string>('STANDARD');
  const [busy, setBusy] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [teethError, setTeethError] = useState<string | null>(null);
  const draftKey = useRef(`intake-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const draftPromise = useRef<Promise<string> | null>(null);

  const steps = ORDER_STEPS;
  const index = step === 'done' ? steps.length : steps.indexOf(step);
  const usesTeeth = !!caseType && caseType.minUnits != null;

  // The case type's admin-configured Rx form drives the details page.
  const rxForm = caseType?.rxForm ?? fallbackRxForm();
  const rxOptions = useRxOptions(rxForm);
  useEffect(() => {
    setRx(initialRx(rxForm, rxOptions));
    setRxErrors([]);
    // reset answers only when the case type changes
  }, [caseType?.code]);
  /** Only the answers for fields currently shown are sent. */
  const rxToSend = () => {
    const out: RxValue = {};
    for (const f of visibleRxFields(rxForm, rx))
      if (rx[f.key] !== undefined) out[f.key] = rx[f.key];
    return out;
  };

  const { data: tiers } = useTiers(caseType?.code);
  const quoteReady = !!caseType && (!usesTeeth || validateTeeth(caseType, teeth) === null);
  const quote = useQuery({
    queryKey: ['quote', orgId, caseType?.code, tierCode, teeth.join(',')],
    queryFn: () =>
      api().quotes.create({
        organizationId: orgId ?? '',
        caseTypeCode: caseType!.code,
        tierCode,
        teeth,
        ...(usesTeeth ? {} : { units: 1 }),
      }),
    enabled: quoteReady && (step === 'details' || step === 'review'),
  });

  useEffect(() => {
    if (caseType && !caseType.eligibleTierCodes.includes(tierCode))
      setTierCode(caseType.eligibleTierCodes[0] ?? 'STANDARD');
  }, [caseType, tierCode]);

  const uploading = uploads.some((u) => u.status === 'uploading');
  const voiceUploading = voiceState.progress !== undefined && voiceState.progress < 1;
  const doneCount = uploads.filter((u) => u.status === 'done').length;
  const uploadIssue = uploadStepIssue(uploads, voiceUploading);

  function close() {
    if (step === 'done' || (step === 'upload' && !caseId)) {
      nav.goBack();
      return;
    }
    Alert.alert(
      t('order.leave.title'),
      caseId ? t('order.leave.draftKept') : t('order.leave.nothingSent'),
      [
        { text: t('order.leave.keepEditing'), style: 'cancel' },
        { text: t('order.leave.leave'), style: 'destructive', onPress: () => nav.goBack() },
      ],
    );
  }

  /** The intake draft (no case type yet) — created once, on the first upload. */
  function ensureDraft(): Promise<string> {
    if (caseId) return Promise.resolve(caseId);
    draftPromise.current ??= api()
      .cases.intake(
        {
          organizationId: orgId ?? '',
          ...(note.trim() ? { intakeNote: note.trim() } : {}),
        },
        draftKey.current,
      )
      .then((created) => {
        setCaseId(created.id);
        setReference(created.reference);
        track('order_started', {
          case_id: created.id,
          case_type: 'UNSPECIFIED',
          tier: tierCode,
          entry: 'new_order',
        });
        return created.id;
      })
      .catch((e: unknown) => {
        draftPromise.current = null;
        throw e;
      });
    return draftPromise.current;
  }

  async function pick(slot: InputSlot) {
    const res = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      multiple: slot.maxFiles > 1,
      copyToCacheDirectory: true,
    });
    if (res.canceled) return;
    let inSlot = uploads.filter((u) => u.slot === slot.code && u.status !== 'error').length;
    const accepted: typeof res.assets = [];
    const problems: string[] = [];
    for (const asset of res.assets) {
      const issue = checkSlotFile(slot, asset.name, asset.size ?? 0, inSlot);
      if (issue) problems.push(issue);
      else {
        accepted.push(asset);
        inSlot += 1;
      }
    }
    if (problems.length) Alert.alert(t('order.errors.someFilesNotAdded'), problems.join('\n\n'));
    if (!accepted.length) return;
    let id: string;
    try {
      id = await ensureDraft();
    } catch (e) {
      Alert.alert(
        t('order.errors.couldNotStart'),
        isApiError(e) ? e.message : t('order.errors.tryAgain'),
      );
      return;
    }
    for (const asset of accepted)
      void startUpload(id, slot, {
        uri: asset.uri,
        name: asset.name,
        size: asset.size ?? 0,
        mimeType: intakeContentType(asset.name),
      });
  }

  async function startUpload(
    id: string,
    slot: InputSlot,
    file: { uri: string; name: string; size: number; mimeType: string | null },
  ) {
    const key = `${slot.code}-${file.name}-${Date.now()}-${Math.random()}`;
    setUploads((u) => [
      ...u,
      { key, slot: slot.code, name: file.name, size: file.size, progress: 0, status: 'uploading' },
    ]);
    try {
      const fileId = await uploadCaseFile({
        caseId: id,
        kind: intakeKindFor(slot.code, file.name),
        slot: slot.code,
        file,
        // Real bytes-sent progress: native upload task (single part) / XHR per part (multipart).
        onProgress: (p) =>
          setUploads((u) => u.map((x) => (x.key === key ? { ...x, progress: p } : x))),
      });
      setUploads((u) =>
        u.map((x) => (x.key === key ? { ...x, progress: 1, status: 'done', fileId } : x)),
      );
      track('scan_uploaded', {
        case_id: id,
        slot: slot.code,
        file_ext: (/\.([a-z0-9]{1,10})$/i.exec(file.name)?.[1] ?? 'unknown').toLowerCase(),
        size_mb: Math.round((file.size / 1_000_000) * 10) / 10,
      });
    } catch (e) {
      setUploads((u) =>
        u.map((x) =>
          x.key === key
            ? {
                ...x,
                status: 'error',
                error:
                  isApiError(e) || e instanceof Error ? e.message : t('order.errors.uploadFailed'),
              }
            : x,
        ),
      );
    }
  }

  async function removeUpload(u: UploadItem) {
    setUploads((x) => x.filter((y) => y.key !== u.key));
    if (u.fileId)
      await api()
        .files.remove(u.fileId)
        .catch(() => undefined);
  }

  async function onVoice(clip: VoiceNoteClip | null) {
    const old = voiceState.fileId;
    setVoice(clip);
    setVoiceState({});
    if (old)
      void api()
        .files.remove(old)
        .catch(() => undefined);
    if (!clip) return;
    const issue = checkVoiceNote(clip.name, clip.size, intakeLimits);
    if (issue) {
      setVoiceState({ error: issue });
      return;
    }
    try {
      const id = await ensureDraft();
      setVoiceState({ progress: 0 });
      const fileId = await uploadCaseFile({
        caseId: id,
        kind: 'VOICE_NOTE',
        file: { uri: clip.uri, name: clip.name, size: clip.size, mimeType: clip.mimeType },
        onProgress: (p) => setVoiceState((v) => ({ ...v, progress: p })),
      });
      setVoiceState({ progress: 1, fileId });
    } catch (e) {
      setVoiceState({
        error: e instanceof Error ? e.message : t('order.errors.voiceUploadFailed'),
      });
    }
  }

  async function useSampleScans() {
    const id = await ensureDraft();
    for (const n of ['upperjaw', 'lowerjaw'])
      void startUpload(id, INTAKE_SCAN_SLOT, {
        uri: 'mock://sample',
        name: `${n}.stl`,
        size: 14_000_000 + Math.round(Math.random() * 6e6),
        mimeType: 'model/stl',
      });
  }

  /** Save what the details page holds onto the draft (sets the real case type). */
  async function saveDetails(id: string) {
    await api().cases.update(id, {
      caseTypeCode: caseType!.code,
      tierCode,
      teeth: teeth.map((fdi) => ({ fdi, role: 'PREP' })),
      rx: rxToSend(),
      intakeNote: note.trim(),
      ...(patientRef.trim() ? { patientReference: patientRef.trim() } : {}),
    });
  }

  async function next() {
    if (step === 'upload') {
      if (uploadIssue) return;
      setStep('details');
      return;
    }
    if (step === 'details') {
      const issues = caseType ? rxIssues(rxForm, rx, rxOptions) : [];
      setRxErrors(issues);
      const teethIssue = caseType && usesTeeth ? validateTeeth(caseType, teeth) : null;
      setTeethError(teethIssue);
      const issue = detailsIssue({ caseType, teeth, rxIssueCount: issues.length });
      setDetailsError(issue);
      if (issue || !caseId) return;
      setBusy(true);
      try {
        await saveDetails(caseId);
        setStep('review');
      } catch (e) {
        Alert.alert(
          t('order.errors.couldNotSave'),
          isApiError(e) ? e.message : t('order.errors.tryAgain'),
        );
      } finally {
        setBusy(false);
      }
      return;
    }
    if (step === 'review') return submit();
  }

  function back() {
    const p = steps[index - 1];
    if (p) setStep(p);
  }

  async function submit() {
    if (!caseId || !quote.data) return;
    setBusy(true);
    try {
      await saveDetails(caseId);
      await api().cases.submit(caseId, {
        expectedTotalMinor: quote.data.totalMinor,
        acceptedPolicyVersions: [],
      });
      void qc.invalidateQueries({ queryKey: ['cases'] });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      setStep('done');
    } catch (e) {
      Alert.alert(
        t('order.errors.couldNotSubmit'),
        isApiError(e) ? e.message : t('order.errors.tryAgain'),
      );
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Step, string> = {
    upload: t('order.titles.upload'),
    details: t('order.titles.details'),
    review: t('order.titles.review'),
    done: t('order.titles.done'),
  };
  const canContinue =
    step === 'upload'
      ? !uploadIssue
      : step === 'details'
        ? !!caseType && !busy
        : step === 'review'
          ? !!quote.data && !busy
          : true;

  const tierQuote = (code: string) => quote.data?.tiers.find((x) => x.tierCode === code);
  const scanCount = uploads.filter((u) => u.slot === 'scan' && u.status === 'done').length;
  const otherCount = uploads.filter((u) => u.slot === 'other' && u.status === 'done').length;

  return (
    // iOS: the scroll view keeps the focused field above the keyboard itself
    // (padding here shrank the page and pushed the comment box out of view).
    <View style={styles.root}>
      <GradientHeader bottomPad={48} style={{ gap: spacing[3] }}>
        <View style={styles.headRow}>
          <Text variant="label" color={color.onDarkMuted}>
            {step === 'done'
              ? t('order.header.newOrder')
              : `${t('order.header.stepOf', { step: index + 1, total: steps.length })}${reference ? ` · ${reference}` : ''}`}
          </Text>
          <IconButton
            icon={<X size={20} color={color.onDark} />}
            onPress={close}
            label={t('order.header.closeA11y')}
          />
        </View>
        <Text variant="h2" weight="700" color={color.onDark} accessibilityRole="header">
          {titles[step]}
        </Text>
        {step !== 'done' ? (
          <View style={styles.dots}>
            {steps.map((s, i) => (
              <View key={s} style={[styles.dot, i <= index && styles.dotOn]} />
            ))}
          </View>
        ) : null}
      </GradientHeader>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {step === 'upload' ? (
          <View style={{ gap: spacing[3] }}>
            <Text variant="small" color={color.inkMuted}>
              {t('order.upload.intro')}
            </Text>
            {INTAKE_SLOTS.map((slot) => {
              const items = uploads.filter((u) => u.slot === slot.code);
              const live = items.filter((u) => u.status !== 'error').length;
              return (
                <View key={slot.code} style={styles.slot}>
                  <View style={styles.between}>
                    <View style={{ flex: 1 }}>
                      <Text variant="body" weight="700">
                        {slot.required
                          ? slotLabel(slot)
                          : t('order.upload.optional', { label: slotLabel(slot) })}
                      </Text>
                      <Text variant="caption" color={color.inkMuted}>
                        {t('order.upload.limits', {
                          types: slot.extensions.map((e) => e.toUpperCase()).join(' · '),
                          size: formatMb(slot.maxBytes ?? 0),
                        })}
                        {slot.maxFiles > 1
                          ? ` · ${t('order.upload.maxFiles', { count: slot.maxFiles })}`
                          : ''}
                      </Text>
                    </View>
                    {live < slot.maxFiles ? (
                      <Button
                        label={t('order.upload.add')}
                        size="md"
                        variant="secondary"
                        icon={<FileUp size={16} color={color.onDark} />}
                        onPress={() => pick(slot)}
                        testID={`add-${slot.code}`}
                      />
                    ) : null}
                  </View>
                  {items.map((u) => (
                    <View key={u.key} style={{ gap: 6 }}>
                      <View style={styles.between}>
                        <Text variant="small" weight="600" numberOfLines={1} style={{ flex: 1 }}>
                          {u.name}
                        </Text>
                        {u.status === 'uploading' ? (
                          <Text variant="caption" weight="700" color={color.primary} tabular>
                            {progressLabel(u.progress)}
                          </Text>
                        ) : (
                          <View style={[styles.between, { gap: spacing[3] }]}>
                            {u.status === 'done' ? (
                              <CircleCheck size={18} color={color.successIcon} />
                            ) : null}
                            <Pressable
                              onPress={() => removeUpload(u)}
                              accessibilityLabel={t('order.upload.removeA11y', { name: u.name })}
                              hitSlop={12}
                            >
                              <Trash2 size={18} color={color.danger} />
                            </Pressable>
                          </View>
                        )}
                      </View>
                      {u.status === 'error' ? (
                        <Text variant="caption" color={color.danger}>
                          {u.error}
                        </Text>
                      ) : (
                        <ProgressBar
                          value={u.progress}
                          label={t('order.upload.uploadingA11y', { name: u.name })}
                        />
                      )}
                      <Text variant="caption" color={color.inkMuted}>
                        {u.status === 'uploading'
                          ? t('order.upload.progressOf', {
                              done: formatFileSize(Math.round(u.size * u.progress)),
                              total: formatFileSize(u.size),
                            })
                          : formatFileSize(u.size)}
                      </Text>
                    </View>
                  ))}
                </View>
              );
            })}
            {devSettings.isMock() && !scanCount ? (
              <Button
                label={t('order.upload.sample')}
                variant="ghost"
                size="md"
                onPress={useSampleScans}
              />
            ) : null}
            <TextField
              label={t('order.upload.commentLabel')}
              // Uncontrolled: this big screen re-renders on every upload tick, and a
              // controlled multiline input can reset the cursor mid-typing.
              defaultValue={note}
              onChangeText={setNote}
              // Near the page end: bring it (and the voice note) above the keyboard.
              onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd(), 300)}
              placeholder={t('order.upload.commentPlaceholder')}
              maxLength={INTAKE_NOTE_MAX}
              multiline
              style={{ minHeight: 88, textAlignVertical: 'top' }}
            />
            <VoiceNoteRecorder
              value={voice}
              maxSeconds={intakeLimits.voiceMaxSeconds}
              onChange={(c) => void onVoice(c)}
              progress={voiceState.progress}
              error={voiceState.error}
            />
            {caseId && doneCount ? <ScanQualityCard caseId={caseId} watch={doneCount} /> : null}
            {uploadIssue && (uploads.length || voice) ? (
              <Text variant="small" color={color.inkMuted} accessibilityLiveRegion="polite">
                {uploadIssue}
              </Text>
            ) : null}
          </View>
        ) : null}

        {step === 'details' ? (
          <View style={{ gap: spacing[5] }}>
            <View style={{ gap: spacing[3] }}>
              <Text variant="h3">{t('order.details.whatDesigning')}</Text>
              {typesLoading ? (
                <ActivityIndicator color={color.primary} />
              ) : (
                <View style={styles.grid}>
                  {(caseTypes ?? []).map((ct) => {
                    const Icon = ICONS[ct.category] ?? Crown;
                    const on = caseType?.code === ct.code;
                    const [name, detail] = ct.name.split(' (');
                    return (
                      <Pressable
                        key={ct.code}
                        onPress={() => {
                          setCaseType(ct);
                          setTeeth([]);
                          setTeethError(null);
                          setDetailsError(null);
                        }}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={ct.name}
                        style={[styles.typeCard, on && styles.typeOn, on && shadow.cardSoft]}
                      >
                        <View style={[styles.typeIcon, on && { backgroundColor: palette.lime400 }]}>
                          <Icon size={20} color={on ? palette.ink : color.primary} />
                        </View>
                        <Text
                          variant="small"
                          weight="700"
                          color={on ? color.onDark : color.ink}
                          numberOfLines={2}
                        >
                          {name}
                        </Text>
                        {detail ? (
                          <Text
                            variant="caption"
                            color={on ? color.onDarkMuted : color.inkMuted}
                            numberOfLines={1}
                            style={{ fontSize: 12 }}
                          >
                            {detail.replace(/\)$/, '')}
                          </Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            {caseType && usesTeeth ? (
              <View style={{ gap: spacing[3] }}>
                <Text variant="h3">{t('order.details.teeth')}</Text>
                <Text variant="small" color={color.inkMuted}>
                  {t('order.details.teethHint')}{' '}
                  {caseType.requiresConsecutiveTeeth ? t('order.details.bridgeAdjacent') : ''}
                </Text>
                <ToothChart
                  selected={teeth}
                  onToggle={(n) => {
                    setTeethError(null);
                    setTeeth((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]));
                  }}
                />
                <View style={styles.between}>
                  <Text variant="body" weight="600">
                    {teeth.length
                      ? t('order.details.selected', {
                          count: teeth.length,
                          teeth: teethLabel(teeth),
                        })
                      : t('order.details.noTeeth')}
                  </Text>
                  {teeth.length ? (
                    <Pressable
                      onPress={() => setTeeth([])}
                      accessibilityRole="button"
                      style={styles.textBtn}
                    >
                      <Text variant="small" weight="600" color={color.link}>
                        {t('order.details.clear')}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                {teethError ? (
                  <Text variant="small" color={color.danger} accessibilityLiveRegion="polite">
                    {teethError}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {caseType ? (
              <View style={{ gap: spacing[3] }}>
                <Text variant="h3">{t('order.details.prescription')}</Text>
                <RxFields
                  form={rxForm}
                  value={rx}
                  onChange={(v) => {
                    setRx(v);
                    if (rxErrors.length) setRxErrors(rxIssues(rxForm, v, rxOptions));
                  }}
                  issues={rxErrors}
                  options={rxOptions}
                />
                <TextField
                  label={t('order.details.patientRef')}
                  value={patientRef}
                  onChangeText={setPatientRef}
                  placeholder={t('order.details.patientRefPlaceholder')}
                  maxLength={64}
                  autoCapitalize="characters"
                />
              </View>
            ) : null}

            {caseType ? (
              <View style={{ gap: spacing[3] }}>
                <Text variant="h3">{t('order.details.turnaround')}</Text>
                {(tiers ?? []).map((tier) => {
                  const q = tierQuote(tier.code);
                  const on = tierCode === tier.code;
                  const disabled = !tier.available || q?.available === false;
                  return (
                    <Pressable
                      key={tier.code}
                      disabled={disabled}
                      onPress={() => setTierCode(tier.code)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on, disabled }}
                      style={[styles.tier, on && styles.tierOn, disabled && { opacity: 0.5 }]}
                    >
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={styles.tierHead}>
                          <Text variant="h3" color={on ? color.onDark : color.ink}>
                            {tier.name.split(' (')[0]}
                          </Text>
                          {tier.code === 'RUSH' ? (
                            <Chip label={t('order.details.fastest')} tone="rush" />
                          ) : null}
                        </View>
                        <Text variant="small" color={on ? color.onDarkMuted : color.inkMuted}>
                          {formatTurnaround(tierRange(tier).max, tierRange(tier).min)} ·{' '}
                          {disabled && tier.nextAvailableAt
                            ? t('order.details.nextSlot', {
                                time: formatDateTime(tier.nextAvailableAt),
                              })
                            : t('order.details.dueBy', {
                                time: formatDateTime(dueAt(tierRange(tier).max).toISOString()),
                              })}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        {q ? (
                          <>
                            <Text variant="h3" color={on ? palette.lime300 : color.ink} tabular>
                              {formatPrice(q.totalMinor, quote.data?.currency ?? null)}
                            </Text>
                            {on && quote.data?.coverage?.coveredByCredits ? (
                              <Chip label={t('order.details.coveredChip')} tone="rush" />
                            ) : null}
                          </>
                        ) : quoteReady ? (
                          <ActivityIndicator color={on ? palette.lime400 : color.primary} />
                        ) : null}
                        {tier.code === 'RUSH' ? (
                          <Zap size={16} color={on ? palette.lime400 : color.warningIcon} />
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
                {!quoteReady ? (
                  <Text variant="caption" color={color.inkMuted}>
                    {t('order.details.selectTeethForPrices')}
                  </Text>
                ) : quote.data?.creditsAvailableCenti != null ? (
                  <Text variant="caption" color={color.inkMuted}>
                    {quote.data.coverage?.coveredByCredits
                      ? t('order.details.coveredPrefix')
                      : quote.data.coverage?.status === 'PARTIAL'
                        ? t('order.details.partlyPrefix')
                        : ''}
                    {t('order.details.creditsUse', {
                      used: (quote.data.creditsRequiredCenti / 100).toFixed(1),
                      left: (quote.data.creditsAvailableCenti / 100).toFixed(0),
                    })}
                    {quote.data.coverage?.reason ? ` · ${quote.data.coverage.reason}` : ''}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {detailsError ? (
              <Text variant="small" color={color.danger} accessibilityLiveRegion="polite">
                {detailsError}
              </Text>
            ) : null}
          </View>
        ) : null}

        {step === 'review' && caseType ? (
          <View style={{ gap: spacing[3] }}>
            <View style={styles.summary}>
              <SummaryRow
                label={t('order.review.case')}
                value={caseType.name.split(' (')[0] ?? caseType.name}
              />
              {usesTeeth ? (
                <SummaryRow label={t('order.review.teeth')} value={teethLabel(teeth)} />
              ) : null}
              {visibleRxFields(rxForm, rx)
                .filter((f) => f.type !== 'textarea')
                .map((f) => {
                  const shown = rxAnswerLabel(f, rx[f.key], rxOptions);
                  return shown ? (
                    <SummaryRow key={f.key} label={f.label.replace(/ \(.*\)$/, '')} value={shown} />
                  ) : null;
                })}
              <SummaryRow
                label={t('order.review.files')}
                value={
                  otherCount
                    ? t('order.review.filesValueOther', { scans: scanCount, other: otherCount })
                    : t('order.review.filesValue', { scans: scanCount })
                }
              />
              {voiceState.fileId && voice ? (
                <SummaryRow
                  label={t('order.review.voiceNote')}
                  value={clipDuration(voice.durationMs)}
                />
              ) : null}
              {note.trim() ? (
                <SummaryRow label={t('order.review.comment')} value={note.trim()} />
              ) : null}
              <SummaryRow
                label={t('order.review.turnaround')}
                value={(tiers ?? []).find((x) => x.code === tierCode)?.name ?? tierCode}
              />
              {patientRef ? (
                <SummaryRow label={t('order.review.patientRef')} value={patientRef} />
              ) : null}
            </View>
            {caseId && doneCount ? <ScanQualityCard caseId={caseId} watch={doneCount} /> : null}
            <View style={styles.total}>
              {(() => {
                const q = quote.data;
                const cov = q
                  ? coverageLabel(q.coverage, (m) => formatPrice(m, q.currency), q.totalMinor)
                  : null;
                return (
                  <>
                    <Text variant="small" color={color.onDarkMutedGradient}>
                      {cov?.covered
                        ? t('order.review.planPays')
                        : t('order.review.totalAfterApprove')}
                    </Text>
                    <Text
                      variant="h1"
                      color={cov?.covered ? palette.lime300 : color.onDark}
                      tabular
                      testID="order-total"
                    >
                      {cov ? cov.primary : '…'}
                    </Text>
                    {cov?.secondary ? (
                      <Text variant="caption" color={color.onDarkMutedGradient}>
                        {cov.secondary}
                      </Text>
                    ) : null}
                  </>
                );
              })()}
            </View>
          </View>
        ) : null}

        {step === 'done' ? (
          <View style={styles.done}>
            <CircleCheck size={76} color={color.successIcon} strokeWidth={1.5} />
            <Text variant="h2" align="center">
              {t('order.done.title', { reference })}
            </Text>
            <Text variant="body" color={color.inkMuted} align="center">
              {t('order.done.body')}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing[3] }]}>
        {step === 'done' ? (
          <>
            <Button
              label={t('order.done.backToCases')}
              variant="ghostOnDark"
              style={{ flex: 1 }}
              onPress={() => nav.goBack()}
            />
            <Button
              label={t('order.done.track')}
              style={{ flex: 1.2 }}
              onPress={() => {
                nav.goBack();
                if (caseId) nav.navigate('CaseDetail', { caseId });
              }}
            />
          </>
        ) : (
          <>
            {index > 0 ? (
              <Button
                label={t('order.buttons.back')}
                variant="ghostOnDark"
                style={{ flex: 1 }}
                onPress={back}
              />
            ) : null}
            <Button
              label={
                step === 'review'
                  ? t('order.buttons.submit')
                  : step === 'upload' && uploading
                    ? t('order.buttons.uploading')
                    : t('order.buttons.continue')
              }
              style={{ flex: 1.6 }}
              onPress={next}
              disabled={!canContinue}
              loading={busy}
              testID="wizard-next"
            />
          </>
        )}
      </View>
    </View>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.between}>
      <Text variant="small" color={color.inkMuted}>
        {label}
      </Text>
      <Text
        variant="small"
        weight="600"
        style={{ flexShrink: 1, textAlign: 'right', marginStart: spacing[3] }}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: alpha(color.onDark, 0.25) },
  dotOn: { backgroundColor: palette.lime400 },
  body: { paddingHorizontal: spacing[4], paddingBottom: spacing[8], gap: spacing[3] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  typeCard: {
    width: '48%',
    flexGrow: 1,
    minHeight: 112,
    padding: spacing[4],
    gap: 6,
    borderRadius: radius.cardLg,
    backgroundColor: color.surfaceRaised,
    borderWidth: 1,
    borderColor: color.border,
  },
  typeOn: { backgroundColor: color.primary, borderColor: color.primary },
  typeIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: color.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing[2],
  },
  textBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing[2] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  slot: {
    gap: spacing[3],
    padding: spacing[4],
    borderRadius: radius.cardLg,
    backgroundColor: color.surfaceRaised,
    borderWidth: 1,
    borderColor: color.border,
  },
  tier: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: spacing[4],
    borderRadius: radius.cardLg,
    backgroundColor: color.surfaceRaised,
    borderWidth: 1,
    borderColor: color.border,
    minHeight: 84,
  },
  tierOn: { backgroundColor: color.surfaceDark, borderColor: color.surfaceDark },
  tierHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  summary: {
    gap: spacing[3],
    padding: spacing[4],
    borderRadius: radius.cardLg,
    backgroundColor: color.surfaceRaised,
    borderWidth: 1,
    borderColor: color.border,
  },
  total: {
    gap: 4,
    padding: spacing[5],
    borderRadius: radius.cardLg,
    backgroundColor: color.surfaceDark,
  },
  done: {
    alignItems: 'center',
    gap: spacing[3],
    paddingTop: spacing[8],
    paddingHorizontal: spacing[4],
  },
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
