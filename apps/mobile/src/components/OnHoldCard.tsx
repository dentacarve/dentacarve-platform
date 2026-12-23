import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { CircleHelp, Paperclip } from 'lucide-react-native';
import type { CaseDetail } from '@dd/shared';
import { Button, Card, Text, TextField } from './ui';
import { api, isApiError } from '../lib/api';
import { useInvalidateCase } from '../hooks/queries';
import { useI18n } from '../i18n';
import { color, spacing } from '../theme';

/**
 * A case on hold: shows the question (from the designer or the checks), takes
 * the dentist's answer (posted to the case chat, where the designer reads it)
 * and sends the case back. A designer's question returns to the same designer.
 */
export function OnHoldCard({ c }: { c: CaseDetail }) {
  const { t } = useI18n();
  const nav = useNavigation();
  const invalidate = useInvalidateCase();
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const hold = [...c.timeline].reverse().find((e) => e.toStatus === 'ON_HOLD');
  const canSend = c.allowedActions.includes('resubmit');

  async function send() {
    setBusy(true);
    try {
      if (answer.trim())
        await api().chat.send(c.id, { body: answer.trim(), attachmentFileIds: [] });
      const r = await api().cases.resubmit(c.id);
      setAnswer('');
      invalidate(c.id);
      Alert.alert(
        r.status === 'IN_DESIGN'
          ? t('cases.detail.holdSentDesigner')
          : t('cases.detail.holdSentChecks'),
      );
    } catch (e) {
      Alert.alert(t('cases.detail.holdError'), isApiError(e) ? e.message : t('cases.pleaseRetry'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <CircleHelp size={20} color={color.danger} />
        <View style={{ flex: 1, gap: spacing[1] }}>
          <Text variant="h3">{t('cases.detail.holdTitle')}</Text>
          <Text variant="small" color={color.inkMuted}>
            {hold?.note || t('cases.detail.holdBody')}
          </Text>
        </View>
      </View>
      {canSend ? (
        <>
          <TextField
            label={t('cases.detail.holdAnswer')}
            placeholder={t('cases.detail.holdPlaceholder')}
            value={answer}
            onChangeText={setAnswer}
            multiline
            multilineHeight={96}
            accessibilityLabel={t('cases.detail.holdAnswer')}
          />
          <Button
            label={answer.trim() ? t('cases.detail.holdSend') : t('cases.detail.holdSendNoText')}
            loading={busy}
            onPress={() => void send()}
          />
          <Button
            label={t('cases.detail.holdAddFiles')}
            variant="secondary"
            size="md"
            icon={<Paperclip size={16} color={color.ink} />}
            onPress={() => nav.navigate('CaseChat', { caseId: c.id, reference: c.reference })}
          />
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing[3], borderWidth: 1, borderColor: color.danger },
  row: { flexDirection: 'row', gap: spacing[3], alignItems: 'flex-start' },
});
