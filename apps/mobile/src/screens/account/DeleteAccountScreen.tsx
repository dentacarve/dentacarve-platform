import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, ShieldAlert, Trash2 } from 'lucide-react-native';
import { maskEmail, maskPhone } from '@dd/shared';
import { Button, Card, Text, TextField } from '../../components/ui';
import { DetailHeader } from '../../components/DetailHeader';
import { Checkbox } from '../../components/Checkbox';
import { isApiError } from '../../lib/api';
import { formatDate } from '../../lib/format';
import {
  blockerText,
  cancelDeletion,
  daysUntil,
  DEFAULT_GRACE_DAYS,
  deletionReasons,
  type DeletionReasonCode,
  deletionReasonText,
  getDeletionStatus,
  requestDeletion,
} from '../../lib/privacy';
import { legal } from '../../config/legal';
import { useAuth } from '../../providers/AuthProvider';
import { color, HIT, radius, spacing } from '../../theme';
import { useI18n } from '../../i18n';

/**
 * Account → Delete account (App Store guideline 5.1.1(v), Google Play
 * account-deletion policy). Flow: explain the grace period → optional reason →
 * "I understand" → confirm → POST /v1/me/deletion-request → sign out. Signing
 * back in during the grace period shows the scheduled date and a Cancel
 * button. When the user is the last owner of a clinic with open cases the API
 * refuses (409 LAST_OWNER) and the screen lists the blockers. The API does
 * not ask for an OTP step-up today; the confirmation is the checkbox + alert.
 * Instead of a one-tap hard delete, this adds the grace period
 * and reason because cases hold patient scans.
 */
export function DeleteAccountScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { state, signOut } = useAuth();
  const qc = useQueryClient();
  const status = useQuery({
    queryKey: ['me', 'deletion-request'],
    queryFn: getDeletionStatus,
    retry: 1,
  });
  const [reason, setReason] = useState<DeletionReasonCode | null>(null);
  const [note, setNote] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);

  const graceDays = status.data?.graceDays ?? DEFAULT_GRACE_DAYS;
  const pending = status.data?.state === 'PENDING';
  const blockers = status.data?.blockers ?? [];
  const canDelete = understood && !busy && blockers.length === 0;
  const primary = state.me?.identifiers.find((i) => i.isPrimary) ?? state.me?.identifiers[0];

  async function finish() {
    await qc.invalidateQueries({ queryKey: ['me', 'deletion-request'] });
    Alert.alert(
      t('account.delete.requestedTitle'),
      t('account.delete.requestedBody', { days: graceDays }),
      [{ text: t('common.actions.ok'), onPress: () => void signOut() }],
      { cancelable: false },
    );
  }

  async function submit() {
    setBusy(true);
    try {
      await requestDeletion(deletionReasonText(reason, note));
      await finish();
    } catch (e) {
      await qc.invalidateQueries({ queryKey: ['me', 'deletion-request'] });
      const lastOwner = isApiError(e) && e.status === 409;
      Alert.alert(
        lastOwner ? t('account.delete.transferFirstTitle') : t('account.delete.requestFailed'),
        lastOwner
          ? t('account.delete.transferFirstBody')
          : isApiError(e)
            ? e.message
            : t('account.common.checkConnection'),
      );
    } finally {
      setBusy(false);
    }
  }

  function confirm() {
    Alert.alert(
      t('account.delete.confirmTitle'),
      t('account.delete.confirmBody', { days: graceDays }),
      [
        { text: t('account.delete.keep'), style: 'cancel' },
        {
          text: t('account.delete.deleteAccount'),
          style: 'destructive',
          onPress: () => void submit(),
        },
      ],
    );
  }

  async function undo() {
    setBusy(true);
    try {
      await cancelDeletion();
      await qc.invalidateQueries({ queryKey: ['me', 'deletion-request'] });
      Alert.alert(t('account.delete.cancelledTitle'), t('account.delete.cancelledBody'));
    } catch (e) {
      Alert.alert(
        t('account.delete.cancelFailed'),
        isApiError(e) ? e.message : t('payments.pay.tryAgain'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <DetailHeader title={t('account.delete.title')} subtitle={t('account.delete.subtitle')} />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing[8] }]}
        keyboardShouldPersistTaps="handled"
      >
        {status.isLoading ? (
          <ActivityIndicator color={color.primary} style={{ marginTop: spacing[6] }} />
        ) : pending ? (
          <Card style={styles.card}>
            <View style={styles.titleRow}>
              <CalendarClock size={22} color={color.danger} />
              <Text variant="h3" weight="700">
                {t('account.delete.scheduledTitle')}
              </Text>
            </View>
            <Text variant="body">
              {status.data?.scheduledFor
                ? t('account.delete.erasedOn', {
                    date: formatDate(status.data.scheduledFor),
                    days: daysUntil(status.data.scheduledFor),
                  })
                : t('account.delete.erasedAfterGrace', { days: graceDays })}
            </Text>
            <Text variant="small" color={color.inkMuted}>
              {t('account.delete.changedMind')}
            </Text>
            <Button
              label={t('account.delete.cancelRequest')}
              onPress={undo}
              loading={busy}
              testID="cancel-deletion"
            />
          </Card>
        ) : (
          <>
            <Card style={styles.card}>
              <Text variant="h3" weight="700">
                {t('account.delete.whatHappens')}
              </Text>
              <Bullet>{t('account.delete.bulletSignedOut')}</Bullet>
              <Bullet>{t('account.delete.bulletGrace', { days: graceDays })}</Bullet>
              <Bullet>
                {t('account.delete.bulletErase', {
                  identifier: primary
                    ? ` (${primary.type === 'PHONE' ? maskPhone(primary.value) : maskEmail(primary.value)})`
                    : '',
                })}
              </Bullet>
              <Bullet>{t('account.delete.bulletInvoices')}</Bullet>
              <Bullet>{t('account.delete.bulletOwner')}</Bullet>
            </Card>

            {blockers.length ? (
              <Card style={{ ...styles.card, ...styles.blocker }}>
                <View style={styles.titleRow}>
                  <ShieldAlert size={22} color={color.danger} />
                  <Text variant="h3" weight="700">
                    {t('account.delete.actionNeeded')}
                  </Text>
                </View>
                <Text variant="small">
                  {t('account.delete.lastOwnerBody', { orgs: blockerText(blockers) })}
                </Text>
              </Card>
            ) : null}

            <Text variant="label" color={color.inkMuted} style={styles.label}>
              {t('account.delete.whyLeaving')}
            </Text>
            <View style={styles.reasons} accessibilityRole="radiogroup">
              {deletionReasons().map((r) => {
                const on = reason === r.code;
                return (
                  <Pressable
                    key={r.code}
                    onPress={() => setReason(on ? null : r.code)}
                    style={[styles.reason, on && styles.reasonOn]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                  >
                    <Text variant="small" weight="600" color={on ? color.onDark : color.ink}>
                      {r.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextField
              label={t('account.delete.feedbackLabel')}
              value={note}
              onChangeText={setNote}
              placeholder={t('account.common.optional')}
              multiline
              multilineHeight={88}
              maxLength={500}
            />

            <Checkbox checked={understood} onChange={setUnderstood} testID="delete-understood">
              <Text variant="small">{t('account.delete.understand', { days: graceDays })}</Text>
            </Checkbox>

            <Pressable
              onPress={confirm}
              disabled={!canDelete}
              style={[styles.danger, !canDelete && { opacity: 0.45 }]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canDelete }}
              testID="delete-account-submit"
            >
              {busy ? (
                <ActivityIndicator color={color.onDark} />
              ) : (
                <Trash2 size={18} color={color.onDark} />
              )}
              <Text variant="body" weight="700" color={color.onDark}>
                {t('account.delete.deleteMine')}
              </Text>
            </Pressable>
          </>
        )}

        <Text
          variant="caption"
          color={color.inkMuted}
          align="center"
          style={{ marginTop: spacing[4] }}
        >
          {t('account.delete.webPrefix')}{' '}
          <Text
            variant="caption"
            color={color.link}
            onPress={() => void Linking.openURL(legal.accountDeletionUrl)}
          >
            {legal.accountDeletionUrl.replace(/^https:\/\//, '')}
          </Text>{' '}
          {t('account.delete.webSuffix', { email: legal.privacyEmail })}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.bullet}>
      <Text variant="body" color={color.primary}>
        •
      </Text>
      <Text variant="small" style={{ flex: 1 }}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  body: { paddingHorizontal: spacing[4], gap: spacing[3] },
  card: { gap: spacing[3], padding: spacing[4] },
  blocker: { borderWidth: 1, borderColor: color.danger },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  bullet: { flexDirection: 'row', gap: spacing[2], alignItems: 'flex-start' },
  label: { paddingHorizontal: 4, marginTop: spacing[2] },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  reason: {
    minHeight: HIT - 8,
    paddingHorizontal: spacing[3],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    justifyContent: 'center',
  },
  reasonOn: { backgroundColor: color.primary, borderColor: color.primary },
  danger: {
    minHeight: HIT + 8,
    borderRadius: radius.pill,
    backgroundColor: color.danger,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[2],
    marginTop: spacing[2],
  },
});
