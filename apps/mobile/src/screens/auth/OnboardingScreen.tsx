import { useState } from 'react';
import {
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
import { Building2, ChevronDown, FlaskConical, UserRound } from 'lucide-react-native';
import { Button, GradientHeader, Text, TextField } from '../../components/ui';
import { CountryPicker } from '../../components/CountryPicker';
import { Checkbox } from '../../components/Checkbox';
import { recordSignupConsent } from '../../lib/privacy';
import { legal } from '../../config/legal';
import { api, isApiError } from '../../lib/api';
import { countryByCode } from '../../lib/countries';
import { currencyForCountry } from '../../lib/format';
import { useAuth } from '../../providers/AuthProvider';
import { color, HIT, radius, spacing } from '../../theme';
import { useI18n, type TKey } from '../../i18n';
import { LanguageChip } from '../../components/LanguagePicker';

const TYPES = [
  { code: 'CLINIC', labelKey: 'auth.onboarding.typeClinic', Icon: Building2 },
  { code: 'LAB', labelKey: 'auth.onboarding.typeLab', Icon: FlaskConical },
  { code: 'INDIVIDUAL', labelKey: 'auth.onboarding.typeIndividual', Icon: UserRound },
] as const satisfies readonly { code: string; labelKey: TKey; Icon: unknown }[];

export function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { state, refreshMe, signOut } = useAuth();
  const { t } = useI18n();
  const me = state.me;
  const [name, setName] = useState(me?.name ?? '');
  const [orgName, setOrgName] = useState('');
  const [type, setType] = useState<(typeof TYPES)[number]['code']>('CLINIC');
  const [country, setCountry] = useState(countryByCode(me?.countryCode ?? 'IN'));
  const [picker, setPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; org?: string; terms?: string }>({});
  // Consent (DPDP / store policy): terms + privacy required, marketing strictly opt-in (unticked).
  const [agreed, setAgreed] = useState(false);
  const [marketing, setMarketing] = useState(false);

  async function submit() {
    const e: typeof errors = {};
    if (name.trim().length < 2) e.name = t('auth.onboarding.errName');
    if (orgName.trim().length < 2)
      e.org =
        type === 'INDIVIDUAL' ? t('auth.onboarding.errPractice') : t('auth.onboarding.errOrg');
    if (!agreed) e.terms = t('auth.onboarding.errTerms');
    setErrors(e);
    if (e.name || e.org || e.terms) return;
    setSaving(true);
    try {
      await api().me.update({ name: name.trim(), countryCode: country.code });
      if (!me?.memberships.length) {
        await api().orgs.create({
          typeCode: type,
          displayName: orgName.trim(),
          countryCode: country.code,
          billingCurrency: currencyForCountry(country.code),
        });
      }
      // Never blocks sign-up: queued in MMKV and retried if the call fails.
      await recordSignupConsent(marketing);
      await refreshMe();
    } catch (err) {
      Alert.alert(
        t('auth.onboarding.saveFailed'),
        isApiError(err) ? err.message : t('auth.onboarding.tryAgain'),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + spacing[6] }}
        keyboardShouldPersistTaps="handled"
      >
        <GradientHeader bottomPad={60} style={{ gap: spacing[2], paddingHorizontal: spacing[6] }}>
          <View style={styles.headRow}>
            <Text variant="label" color={color.onHeroMuted} style={{ flex: 1 }}>
              {t('auth.onboarding.step')}
            </Text>
            <LanguageChip onHeader />
          </View>
          <Text variant="h2" weight="700" color={color.onHero} accessibilityRole="header">
            {t('auth.onboarding.title')}
          </Text>
          <Text variant="body" color={color.onHeroMuted}>
            {t('auth.onboarding.subtitle')}
          </Text>
        </GradientHeader>
        <View style={styles.body}>
          <TextField
            label={t('auth.onboarding.yourName')}
            value={name}
            onChangeText={setName}
            placeholder={t('auth.onboarding.namePlaceholder')}
            autoCapitalize="words"
            textContentType="name"
            error={errors.name}
          />
          <View style={{ gap: spacing[2] }}>
            <Text variant="small" weight="600" color={color.inkMuted}>
              {t('auth.onboarding.youAre')}
            </Text>
            <View style={styles.types} accessibilityRole="radiogroup">
              {TYPES.map(({ code, labelKey, Icon }) => {
                const on = type === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => setType(code)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={[styles.type, on && styles.typeOn]}
                  >
                    <Icon size={22} color={on ? color.onDark : color.primary} />
                    <Text variant="small" weight="700" color={on ? color.onDark : color.ink}>
                      {t(labelKey)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <TextField
            label={
              type === 'LAB'
                ? t('auth.onboarding.labName')
                : type === 'INDIVIDUAL'
                  ? t('auth.onboarding.practiceName')
                  : t('auth.onboarding.clinicName')
            }
            value={orgName}
            onChangeText={setOrgName}
            placeholder={
              type === 'LAB'
                ? t('auth.onboarding.labPlaceholder')
                : t('auth.onboarding.clinicPlaceholder')
            }
            autoCapitalize="words"
            textContentType="organizationName"
            error={errors.org}
          />
          <View style={{ gap: spacing[2] }}>
            <Text variant="small" weight="600" color={color.inkMuted}>
              {t('auth.onboarding.country')}
            </Text>
            <Pressable
              style={styles.select}
              onPress={() => setPicker(true)}
              accessibilityRole="button"
              accessibilityLabel={t('auth.onboarding.countryA11y', { country: country.name })}
            >
              <Text variant="body">{country.flag}</Text>
              <Text variant="body" weight="600" style={{ flex: 1 }}>
                {country.name}
              </Text>
              <Text variant="small" color={color.inkMuted}>
                {t('auth.onboarding.billingIn', { currency: currencyForCountry(country.code) })}
              </Text>
              <ChevronDown size={18} color={color.inkMuted} />
            </Pressable>
          </View>
          <View style={{ gap: spacing[2] }}>
            <Checkbox
              checked={agreed}
              onChange={setAgreed}
              error={!!errors.terms}
              testID="consent-terms"
            >
              <Text variant="small">
                {t('auth.onboarding.agreePrefix')}
                <Text
                  variant="small"
                  weight="600"
                  color={color.link}
                  onPress={() => void Linking.openURL(legal.termsUrl)}
                  accessibilityRole="link"
                >
                  {t('auth.onboarding.terms')}
                </Text>
                {t('auth.onboarding.and')}
                <Text
                  variant="small"
                  weight="600"
                  color={color.link}
                  onPress={() => void Linking.openURL(legal.privacyUrl)}
                  accessibilityRole="link"
                >
                  {t('auth.onboarding.privacy')}
                </Text>
                {t('auth.onboarding.agreeSuffix')}
              </Text>
            </Checkbox>
            {errors.terms ? (
              <Text variant="caption" color={color.danger}>
                {errors.terms}
              </Text>
            ) : null}
            <Checkbox
              checked={marketing}
              onChange={setMarketing}
              label={t('auth.onboarding.marketing')}
              testID="consent-marketing"
            />
          </View>
          <View style={styles.footer}>
            <Button label={t('auth.onboarding.start')} onPress={submit} loading={saving} />
            <Pressable onPress={signOut} style={styles.signout} accessibilityRole="button">
              <Text variant="small" weight="600" color={color.link}>
                {t('auth.onboarding.differentNumber')}
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
      <CountryPicker
        visible={picker}
        selected={country.code}
        onSelect={setCountry}
        onClose={() => setPicker(false)}
        showDial={false}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  body: { flex: 1, paddingHorizontal: spacing[6], gap: spacing[5] },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  types: { flexDirection: 'row', gap: spacing[2] },
  type: {
    flex: 1,
    minHeight: 84,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[2],
  },
  typeOn: { backgroundColor: color.primary, borderColor: color.primary },
  select: {
    minHeight: 52,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[4],
  },
  footer: { marginTop: 'auto', gap: spacing[2] },
  signout: { minHeight: HIT, alignItems: 'center', justifyContent: 'center' },
});
