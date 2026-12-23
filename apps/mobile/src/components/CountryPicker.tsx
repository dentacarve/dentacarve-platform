import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, X } from 'lucide-react-native';
import { COUNTRIES, countryDisplayName, type Country } from '../lib/countries';
import { color, HIT, radius, spacing } from '../theme';
import { IconButton, Text } from './ui';
import { LOCALE_META, useI18n } from '../i18n';

export function CountryPicker({
  visible,
  selected,
  onSelect,
  onClose,
  showDial = true,
}: {
  visible: boolean;
  selected: string;
  onSelect: (c: Country) => void;
  onClose: () => void;
  showDial?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { t, locale } = useI18n();
  const intl = LOCALE_META[locale].intl;
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing[4] }]}>
        <View style={styles.head}>
          <Text variant="h3">{t('auth.country.title')}</Text>
          <IconButton
            icon={<X size={20} color={color.ink} />}
            onPress={onClose}
            label={t('auth.country.close')}
            onHeader={false}
          />
        </View>
        <FlatList
          data={COUNTRIES}
          keyExtractor={(c) => c.code}
          contentContainerStyle={{ gap: spacing[2] }}
          extraData={intl}
          renderItem={({ item }) => {
            const active = item.code === selected;
            const name = countryDisplayName(item.code, item.name, intl);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${name} ${showDial ? item.dial : ''}`}
                onPress={() => {
                  onSelect(item);
                  onClose();
                }}
                style={[
                  styles.row,
                  active && { borderColor: color.focusBorder, backgroundColor: color.accentSoft },
                ]}
              >
                <Text variant="bodyLg">{item.flag}</Text>
                <Text variant="body" weight="600" style={{ flex: 1 }}>
                  {name}
                </Text>
                {showDial ? (
                  <Text variant="body" color={color.inkMuted} tabular>
                    {item.dial}
                  </Text>
                ) : null}
                {active ? <Check size={18} color={color.success} /> : null}
              </Pressable>
            );
          }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.bg, padding: spacing[5] },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing[4],
  },
  row: {
    minHeight: HIT + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    backgroundColor: color.surfaceRaised,
    borderWidth: 1,
    borderColor: color.border,
  },
});
