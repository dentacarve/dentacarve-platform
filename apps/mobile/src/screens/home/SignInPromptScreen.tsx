import { StyleSheet, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Bell, CirclePlus, List, LogIn, UserRound } from 'lucide-react-native';
import { Button, GradientHeader, Logo, Text } from '../../components/ui';
import { gatePrompt, type TabName } from '../../navigation/guestGate';
import { color, radius, spacing } from '../../theme';
import { useI18n } from '../../i18n';
import { VersionLine } from '../../admin/AdminEntry';
import { LanguageChip } from '../../components/LanguagePicker';

const ICONS = { Cases: List, New: CirclePlus, Alerts: Bell, Account: UserRound, Home: List };

/**
 * What a guest sees on Cases / New / Alerts / Account: a friendly nudge to
 * sign in, with a way back to the Home showcase.
 */
export function SignInPromptScreen() {
  const nav = useNavigation();
  const route = useRoute();
  const { t } = useI18n();
  const tab = route.name as TabName;
  const copy = gatePrompt(tab);
  const Icon = ICONS[tab];
  return (
    <View style={styles.root}>
      <GradientHeader>
        <View style={styles.headRow}>
          <Logo />
          <LanguageChip onHeader />
        </View>
      </GradientHeader>
      <View style={styles.body}>
        <View style={styles.icon}>
          <Icon size={30} color={color.primary} strokeWidth={2} />
        </View>
        <Text variant="h2" weight="700" align="center" accessibilityRole="header">
          {copy.title}
        </Text>
        <Text variant="body" color={color.inkMuted} align="center">
          {copy.body}
        </Text>
        <View style={styles.actions}>
          <Button
            label={t('home.gate.signIn')}
            icon={<LogIn size={20} color={color.onAccent} />}
            onPress={() => nav.navigate('Login')}
            testID="gate-sign-in"
          />
          <Button
            label={t('home.gate.backHome')}
            variant="ghost"
            onPress={() => nav.navigate('Main', { screen: 'Home' })}
          />
        </View>
        <Text variant="caption" color={color.inkMuted} align="center">
          {t('home.gate.quick')}
        </Text>
        {tab === 'Account' ? <VersionLine /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[8],
  },
  icon: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    backgroundColor: color.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[2],
  },
  actions: { alignSelf: 'stretch', gap: spacing[3], marginTop: spacing[3] },
});
