import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronDown, X } from 'lucide-react-native';
import { EmailSchema, normalizePhone, type OtpSendResponse } from '@dd/shared';
import { Button, Chip, GradientHeader, Logo, Text, TextField } from '../../components/ui';
import { CountryPicker } from '../../components/CountryPicker';
import { OtpBoxes, type OtpBoxesHandle } from '../../components/OtpBoxes';
import { api, isApiError } from '../../lib/api';
import { devSettings } from '../../lib/devSettings';
import { resetMockDb } from '../../lib/mock/mockServer';
import { type Country, DEFAULT_COUNTRY } from '../../lib/countries';
import { appVersionHeader } from '../../lib/appInfo';
import { analyticsIds, track } from '../../lib/analytics';
import { useAuth } from '../../providers/AuthProvider';
import { legal } from '../../config/legal';
import { env } from '../../config/env';
import { LanguageChip } from '../../components/LanguagePicker';
import { useI18n } from '../../i18n';
import { alpha, color, HIT, radius, shadow, spacing } from '../../theme';

type Mode = 'PHONE' | 'EMAIL';
/** sendOtp response + optional dev-only code (API returns it only with ENABLE_DEV_OTP). */
type SendResult = OtpSendResponse & { devCode?: string };

const CODE_LENGTH = 6;

/**
 * Phone/email OTP sign-in. UX from the earlier app PhoneScreen + OtpScreen
 * (hidden-input boxes, auto-advance, paste, resend countdown, auto-submit on
 * the 6th digit); layout from design/project/mobile/Login.dc.html.
 */
export function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { completeLogin, skipLogin } = useAuth();
  const { t } = useI18n();
  const nav = useNavigation();
  // Opened from guest mode (Home → Sign in): closable instead of skippable.
  const asModal = nav.canGoBack();
  const [mode, setMode] = useState<Mode>('PHONE');
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [identError, setIdentError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [challenge, setChallenge] = useState<SendResult | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [mock, setMock] = useState(devSettings.isMock());
  const boxes = useRef<OtpBoxesHandle>(null);
  const autoSubmitted = useRef(false);

  useEffect(() => devSettings.subscribe(() => setMock(devSettings.isMock())), []);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [secondsLeft]);

  const identifier = (): { ok: true; value: string } | { ok: false; error: string } => {
    if (mode === 'EMAIL') {
      const r = EmailSchema.safeParse(email);
      return r.success
        ? { ok: true, value: r.data }
        : { ok: false, error: t('auth.login.invalidEmail') };
    }
    const r = normalizePhone(phone, country.code);
    return r.ok
      ? { ok: true, value: r.e164 }
      : { ok: false, error: t('auth.login.invalidPhone', { country: country.name }) };
  };

  async function send(resend = false) {
    const id = identifier();
    if (!id.ok) {
      setIdentError(id.error);
      return;
    }
    setIdentError(null);
    setSending(true);
    try {
      // `devCode` is only present in local development (ENABLE_DEV_OTP).
      const res: SendResult =
        resend && challenge
          ? await api().auth.resendOtp(challenge.challengeId)
          : await api().auth.sendOtp({
              type: mode,
              identifier: id.value,
              countryCode: country.code,
              purpose: 'LOGIN',
            });
      setChallenge(res);
      // Funnel step: codes only — never the phone number or email.
      track('otp_requested', {
        identifier_type: mode,
        channel: res.channel,
        ...(mode === 'PHONE' ? { country: country.code } : {}),
        resend: !!(resend && challenge),
      });
      setSecondsLeft(res.resendAfterSeconds || 30);
      autoSubmitted.current = false;
      setCodeError(null);
      if (res.devCode && (__DEV__ || mock)) setCode(res.devCode);
      else {
        setCode('');
        setTimeout(() => boxes.current?.focus(), 250);
      }
    } catch (e) {
      const msg = isApiError(e)
        ? e.retryAfter
          ? t('auth.login.retryIn', {
              message: e.message,
              minutes: Math.ceil(e.retryAfter / 60),
            })
          : e.message
        : t(__DEV__ ? 'auth.login.unreachableDev' : 'auth.login.unreachable', {
            brand: env.brandName,
          });
      Alert.alert(t('auth.login.sendFailed'), msg);
    } finally {
      setSending(false);
    }
  }

  const verify = useCallback(
    async (value: string) => {
      if (!challenge || value.length !== CODE_LENGTH) return;
      setVerifying(true);
      setCodeError(null);
      try {
        const pair = await api().auth.verifyOtp({
          challengeId: challenge.challengeId,
          code: value,
          device: {
            platform: Platform.OS === 'ios' ? 'ios' : 'android',
            appVersion: appVersionHeader(),
          },
          // Sign-up attribution: only present with analytics consent.
          analytics: analyticsIds(),
        });
        // Android keeps the IME up after the code input unmounts; close it first.
        Keyboard.dismiss();
        await completeLogin(pair);
      } catch (e) {
        setCodeError(isApiError(e) ? e.message : t('auth.login.verifyFailed'));
        autoSubmitted.current = false;
      } finally {
        setVerifying(false);
      }
    },
    [challenge, completeLogin, t],
  );

  function onCodeChange(v: string) {
    setCode(v);
    if (codeError) setCodeError(null);
    // Auto-submit once the 6th digit is typed/pasted (the earlier app OtpScreen).
    if (v.length === CODE_LENGTH && !autoSubmitted.current) {
      autoSubmitted.current = true;
      void verify(v);
    }
  }

  function toggleDemo() {
    const next = !devSettings.isMock();
    Alert.alert(
      next ? t('auth.login.demoOnTitle') : t('auth.login.demoOffTitle'),
      next
        ? t('auth.login.demoOnBody')
        : t('auth.login.demoOffBody', { url: devSettings.apiBaseUrl() }),
      [
        { text: t('common.actions.cancel'), style: 'cancel' },
        ...(next
          ? [
              {
                text: t('auth.login.resetSample'),
                onPress: () => {
                  resetMockDb();
                  devSettings.setMock(true);
                },
              },
            ]
          : []),
        {
          text: next ? t('auth.login.turnOn') : t('auth.login.turnOff'),
          onPress: () => devSettings.setMock(next),
        },
      ],
    );
  }

  const m = Math.floor(secondsLeft / 60);
  const s = String(secondsLeft % 60).padStart(2, '0');

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + spacing[6] }]}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        <GradientHeader bottomPad={64} secondBlob style={styles.header}>
          <View style={styles.headRow}>
            <Pressable
              onLongPress={toggleDemo}
              delayLongPress={600}
              accessibilityHint={t('auth.login.demoHint')}
            >
              <Logo />
            </Pressable>
            <View style={styles.headRight}>
              <LanguageChip onDark />
              {mock ? <Chip label={t('auth.login.demoChip')} tone="rush" /> : null}
              {asModal ? (
                <Pressable
                  onPress={() => nav.goBack()}
                  style={styles.closeBtn}
                  accessibilityRole="button"
                  accessibilityLabel={t('auth.login.close')}
                  hitSlop={8}
                >
                  <X size={20} color={color.onDark} />
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    skipLogin();
                  }}
                  style={styles.skipBtn}
                  accessibilityRole="button"
                  accessibilityHint={t('auth.login.skipHint')}
                  testID="skip-login"
                >
                  <Text variant="small" weight="700" color={color.onDark}>
                    {t('auth.login.skip')}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
          <View style={{ gap: spacing[2] }}>
            <Text
              variant="h2"
              weight="700"
              color={color.onDark}
              style={styles.title}
              accessibilityRole="header"
            >
              {t('auth.login.title')}
            </Text>
            <Text variant="body" color={color.onDark}>
              {mode === 'PHONE' ? t('auth.login.subtitlePhone') : t('auth.login.subtitleEmail')}
            </Text>
          </View>
        </GradientHeader>

        <View style={styles.body}>
          <View style={{ gap: spacing[2] }}>
            {mode === 'PHONE' ? (
              <>
                <Text variant="small" weight="600" color={color.inkMuted}>
                  {t('auth.login.mobileNumber')}
                </Text>
                <View style={styles.phoneRow}>
                  <Pressable
                    style={styles.countryBtn}
                    onPress={() => setPickerOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel={t('auth.login.countryCodeA11y', {
                      country: country.name,
                      dial: country.dial,
                    })}
                  >
                    <Text variant="body">{country.flag}</Text>
                    <Text variant="body" weight="600" tabular>
                      {country.dial}
                    </Text>
                    <ChevronDown size={16} color={color.inkMuted} />
                  </Pressable>
                  <TextField
                    containerStyle={{ flex: 1 }}
                    value={phone}
                    onChangeText={(v) => {
                      setPhone(v);
                      setIdentError(null);
                    }}
                    placeholder={
                      country.code === 'IN' ? '98765 43210' : t('auth.login.phonePlaceholder')
                    }
                    keyboardType="phone-pad"
                    textContentType="telephoneNumber"
                    autoComplete="tel"
                    accessibilityLabel={t('auth.login.phoneA11y')}
                    editable={!challenge}
                    returnKeyType="send"
                    onSubmitEditing={() => void send()}
                  />
                </View>
              </>
            ) : (
              <TextField
                label={t('auth.login.email')}
                value={email}
                onChangeText={(v) => {
                  setEmail(v);
                  setIdentError(null);
                }}
                placeholder={t('auth.login.emailPlaceholder')}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                editable={!challenge}
                returnKeyType="send"
                onSubmitEditing={() => void send()}
              />
            )}
            {identError ? (
              <Text variant="caption" color={color.danger} accessibilityLiveRegion="polite">
                {identError}
              </Text>
            ) : null}
            {!challenge ? (
              <Pressable
                onPress={() => {
                  setMode(mode === 'PHONE' ? 'EMAIL' : 'PHONE');
                  setIdentError(null);
                }}
                style={styles.link}
                accessibilityRole="link"
              >
                <Text variant="body" weight="600" color={color.link} style={{ fontSize: 15 }}>
                  {mode === 'PHONE' ? t('auth.login.useEmail') : t('auth.login.usePhone')}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {challenge ? (
            <View style={[styles.codeCard, shadow.cardSoft]}>
              <View style={{ gap: 4 }}>
                <Text variant="h3" style={{ fontSize: 18 }}>
                  {t('auth.login.enterCode')}
                </Text>
                <View style={styles.sentRow}>
                  <Text variant="small" color={color.inkMuted}>
                    {t('auth.login.sentTo', { destination: challenge.destination })}
                  </Text>
                  <Pressable
                    onPress={() => {
                      setChallenge(null);
                      setCode('');
                    }}
                    accessibilityRole="button"
                    hitSlop={12}
                  >
                    <Text variant="small" weight="600" color={color.link}>
                      {t('auth.login.change')}
                    </Text>
                  </Pressable>
                </View>
              </View>
              <OtpBoxes ref={boxes} value={code} onChange={onCodeChange} error={!!codeError} />
              {codeError ? (
                <Text variant="caption" color={color.danger} accessibilityLiveRegion="polite">
                  {codeError}
                </Text>
              ) : challenge.devCode && code === challenge.devCode ? (
                <Text variant="caption" color={color.inkMuted}>
                  {mock ? t('auth.login.demoFilled') : t('auth.login.devFilled')}
                </Text>
              ) : null}
              <View style={styles.resendRow}>
                <Text variant="small" color={color.inkMuted}>
                  {secondsLeft > 0 ? t('auth.login.resendIn') : t('auth.login.didntGet')}
                  {secondsLeft > 0 ? (
                    <Text variant="small" weight="700" tabular>
                      {m}:{s}
                    </Text>
                  ) : null}
                </Text>
                <Pressable
                  disabled={secondsLeft > 0 || sending}
                  onPress={() => void send(true)}
                  style={styles.resendBtn}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: secondsLeft > 0 }}
                >
                  <Text
                    variant="small"
                    weight="600"
                    color={secondsLeft > 0 ? color.inkMuted : color.link}
                  >
                    {t('auth.login.resend')}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={styles.footer}>
            {challenge ? (
              <Button
                label={t('auth.login.verify')}
                onPress={() => verify(code)}
                loading={verifying}
                disabled={code.length !== CODE_LENGTH}
                testID="verify"
              />
            ) : (
              <Button
                label={t('auth.login.sendCode')}
                onPress={() => void send()}
                loading={sending}
                testID="send-code"
              />
            )}
            <Text variant="caption" color={color.inkMuted} align="center" style={{ fontSize: 12 }}>
              {t('auth.login.newHere')}
            </Text>
            <Text variant="caption" color={color.inkMuted} align="center" style={{ fontSize: 12 }}>
              {t('auth.login.agreePrefix')}
              <Text
                variant="caption"
                weight="600"
                color={color.link}
                style={{ fontSize: 12 }}
                onPress={() => void Linking.openURL(legal.termsUrl)}
                accessibilityRole="link"
              >
                {t('auth.login.terms')}
              </Text>
              {t('auth.login.and')}
              <Text
                variant="caption"
                weight="600"
                color={color.link}
                style={{ fontSize: 12 }}
                onPress={() => void Linking.openURL(legal.privacyUrl)}
                accessibilityRole="link"
              >
                {t('auth.login.privacy')}
              </Text>
              {t('auth.login.agreeSuffix')}
            </Text>
          </View>
        </View>
      </ScrollView>
      <CountryPicker
        visible={pickerOpen}
        selected={country.code}
        onSelect={setCountry}
        onClose={() => setPickerOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  scroll: { flexGrow: 1 },
  header: { gap: 22, paddingHorizontal: spacing[6] },
  headRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing[2],
  },
  // Wraps under itself when the demo chip is showing, instead of running off screen.
  headRight: {
    flexShrink: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing[2],
  },
  skipBtn: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: alpha(color.onDark, 0.35),
    backgroundColor: alpha(color.onDark, 0.08),
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: alpha(color.onDark, 0.12),
  },
  title: { fontSize: 30, lineHeight: 35 },
  body: { flex: 1, paddingHorizontal: spacing[6], paddingTop: spacing[1], gap: 22 },
  phoneRow: { flexDirection: 'row', gap: spacing[2] },
  countryBtn: {
    height: 52,
    paddingHorizontal: spacing[3],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  link: { minHeight: HIT, justifyContent: 'center', alignSelf: 'flex-start' },
  codeCard: {
    gap: 14,
    padding: spacing[5],
    borderRadius: radius.cardLg,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
  },
  sentRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  resendRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  resendBtn: { minHeight: HIT, justifyContent: 'center', paddingStart: spacing[3] },
  footer: { marginTop: 'auto', gap: spacing[3] },
});
