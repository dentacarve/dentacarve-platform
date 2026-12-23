import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  LayoutGrid,
  LogIn,
  MessagesSquare,
  ScanLine,
  ShieldCheck,
  Zap,
} from 'lucide-react-native';
import { Button, Card, Chip, GradientHeader, Logo, Text } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../providers/AuthProvider';
import { alpha, color, palette, radius, spacing } from '../../theme';
import {
  caseTypeNames,
  faqs,
  homeCurrency,
  steps,
  tierCards,
  usps,
  type UspIcon,
} from './homeContent';
import { env } from '../../config/env';
import { useI18n } from '../../i18n';

const USP_ICONS: Record<UspIcon, typeof Zap> = {
  app: LayoutGrid,
  chat: MessagesSquare,
  clock: Clock,
  zap: Zap,
  shield: ShieldCheck,
  scan: ScanLine,
};

function deviceLocale(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return null;
  }
}

/**
 * Home / landing: what DentaCarve is, why it is different, how it works,
 * case types, turnaround tiers with live list prices, and a short FAQ.
 * Open to guests ("Skip for now") and signed-in users alike.
 * Layout from design/project/brand/Landing.dc.html, adapted to the mobile
 * header (gradient band, wave edge, pills).
 */
export function HomeScreen() {
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { state } = useAuth();
  const { t } = useI18n();
  const signedIn = state.status === 'signedIn';
  const currency = homeCurrency(state.me?.countryCode, deviceLocale());
  const catalog = useQuery({
    queryKey: ['public', 'catalog', currency],
    queryFn: () => api().publicApi.catalog(currency),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const tiers = tierCards(catalog.data);
  const types = caseTypeNames(catalog.data);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const scroll = useRef<ScrollView>(null);
  const howY = useRef(0);
  const bodyY = useRef(0);

  const primaryCta = signedIn
    ? { label: t('home.sendCase'), onPress: () => nav.navigate('NewOrder') }
    : { label: t('home.signInToSend'), onPress: () => nav.navigate('Login') };

  return (
    <ScrollView
      ref={scroll}
      style={styles.root}
      contentContainerStyle={{ paddingBottom: insets.bottom + spacing[8] }}
    >
      <GradientHeader bottomPad={64} secondBlob style={{ gap: spacing[5] }}>
        <View style={styles.headRow}>
          <Logo />
          {!signedIn ? (
            <Pressable
              onPress={() => nav.navigate('Login')}
              style={styles.signInPill}
              accessibilityRole="button"
              accessibilityLabel={t('home.signIn')}
            >
              <LogIn size={16} color={color.onDark} />
              <Text variant="small" weight="700" color={color.onDark}>
                {t('home.signIn')}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <View style={{ gap: spacing[3] }}>
          <View style={styles.kicker}>
            <Text variant="caption" weight="700" color={palette.lime400}>
              {t('home.kicker')}
            </Text>
          </View>
          <Text
            variant="h1"
            weight="700"
            color={color.onDark}
            style={styles.heroTitle}
            accessibilityRole="header"
          >
            {t('home.heroTitle')}
          </Text>
          <Text variant="body" color={color.onDark}>
            {t('home.heroBody')}
          </Text>
        </View>
        <View style={{ gap: spacing[3] }}>
          <Button label={primaryCta.label} onPress={primaryCta.onPress} testID="home-cta" />
          <Button
            label={signedIn ? t('home.goToCases') : t('home.seeHow')}
            variant="ghostOnDark"
            onPress={() =>
              signedIn
                ? nav.navigate('Main', { screen: 'Cases' })
                : scroll.current?.scrollTo({ y: bodyY.current + howY.current, animated: true })
            }
          />
        </View>
      </GradientHeader>

      <View style={styles.body} onLayout={(e) => (bodyY.current = e.nativeEvent.layout.y)}>
        <Section kicker={t('home.whyKicker', { brand: env.brandName })} title={t('home.whyTitle')}>
          <View style={styles.uspGrid}>
            {usps().map((u) => {
              const Icon = USP_ICONS[u.icon];
              return (
                <Card key={u.title} style={styles.usp}>
                  <View style={styles.uspIcon}>
                    <Icon size={20} color={color.primary} strokeWidth={2} />
                  </View>
                  <Text variant="body" weight="700">
                    {u.title}
                  </Text>
                  <Text variant="caption" color={color.inkMuted}>
                    {u.body}
                  </Text>
                </Card>
              );
            })}
          </View>
        </Section>

        <Section
          kicker={t('home.howKicker')}
          title={t('home.howTitle')}
          onLayoutY={(y) => (howY.current = y)}
        >
          <Card style={{ gap: spacing[4] }}>
            {steps().map((s, i) => (
              <View key={s.title} style={styles.step}>
                <View style={styles.stepNum}>
                  <Text variant="small" weight="700" color={color.onAccent}>
                    {i + 1}
                  </Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="body" weight="700">
                    {s.title}
                  </Text>
                  <Text variant="caption" color={color.inkMuted}>
                    {s.body}
                  </Text>
                </View>
              </View>
            ))}
          </Card>
        </Section>

        <Section kicker={t('home.typesKicker')} title={t('home.typesTitle')}>
          <View style={styles.chips}>
            {types.map((name) => (
              <Chip key={name} label={name} tone="review" />
            ))}
          </View>
        </Section>

        <Section
          kicker={t('home.tiersKicker')}
          title={t('home.tiersTitle')}
          sub={t('home.tiersSub')}
        >
          <View style={{ gap: spacing[3] }}>
            {tiers.map((tier) => (
              <Card key={tier.code} style={styles.tier}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="body" weight="700">
                    {tier.name}
                  </Text>
                  <Text variant="caption" color={color.inkMuted}>
                    {tier.allDay ? t('home.allDay') : t('home.limited')}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Text variant="h3" weight="700" tabular>
                    {tier.turnaround}
                  </Text>
                  {tier.fromPrice ? (
                    <Text variant="caption" weight="600" color={color.primary} tabular>
                      {tier.fromPrice}
                    </Text>
                  ) : null}
                </View>
              </Card>
            ))}
            <Text variant="caption" color={color.inkMuted}>
              {catalog.data?.priced ? t('home.pricedNote') : t('home.unpricedNote')}
            </Text>
          </View>
        </Section>

        <Section kicker={t('home.faqKicker')} title={t('home.faqTitle')}>
          <Card style={{ paddingVertical: spacing[1] }}>
            {faqs().map((f, i) => {
              const open = openFaq === i;
              return (
                <Pressable
                  key={f.q}
                  onPress={() => setOpenFaq(open ? null : i)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  style={[styles.faq, i > 0 && styles.faqDivider]}
                >
                  <View style={styles.faqHead}>
                    <Text variant="body" weight="600" style={{ flex: 1 }}>
                      {f.q}
                    </Text>
                    {open ? (
                      <ChevronUp size={18} color={color.inkMuted} />
                    ) : (
                      <ChevronDown size={18} color={color.inkMuted} />
                    )}
                  </View>
                  {open ? (
                    <Text variant="small" color={color.inkMuted}>
                      {f.a}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </Card>
        </Section>

        <Card dark style={styles.cta}>
          <Text variant="h3" weight="700" color={color.onDark}>
            {signedIn ? t('home.ctaNext') : t('home.ctaGuest')}
          </Text>
          <Text variant="small" color={color.onDarkMuted}>
            {t('home.ctaBody')}
          </Text>
          <Button label={primaryCta.label} onPress={primaryCta.onPress} />
        </Card>
      </View>
    </ScrollView>
  );
}

function Section({
  kicker,
  title,
  sub,
  children,
  onLayoutY,
}: {
  kicker: string;
  title: string;
  sub?: string;
  children: React.ReactNode;
  onLayoutY?: (y: number) => void;
}) {
  return (
    <View
      style={{ gap: spacing[3] }}
      onLayout={onLayoutY ? (e) => onLayoutY(e.nativeEvent.layout.y) : undefined}
    >
      <View style={{ gap: 4 }}>
        <Text variant="label" color={color.primary}>
          {kicker}
        </Text>
        <Text variant="h3" weight="700" accessibilityRole="header">
          {title}
        </Text>
        {sub ? (
          <Text variant="small" color={color.inkMuted}>
            {sub}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  signInPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: alpha(color.onDark, 0.35),
    backgroundColor: alpha(color.onDark, 0.08),
  },
  kicker: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing[3],
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: alpha(palette.lime400, 0.14),
  },
  heroTitle: { fontSize: 34, lineHeight: 40 },
  body: { paddingHorizontal: spacing[4], gap: spacing[8], paddingTop: spacing[2] },
  uspGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] },
  usp: { flexBasis: '47%', flexGrow: 1, gap: spacing[2] },
  uspIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: color.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  step: { flexDirection: 'row', gap: spacing[3], alignItems: 'flex-start' },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: palette.lime400,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  tier: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  faq: { paddingVertical: spacing[3], gap: spacing[2] },
  faqDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border },
  faqHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  cta: { gap: spacing[3] },
});
