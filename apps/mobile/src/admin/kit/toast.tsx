import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../components/ui';
import { color, radius, shadow, spacing } from '../../theme';

type Msg = { text: string; tone: 'ok' | 'error'; id: number };
let listener: ((m: Msg) => void) | null = null;
let n = 0;

/** Short message at the bottom of the admin area. */
export function toast(text: string, tone: 'ok' | 'error' = 'ok') {
  listener?.({ text, tone, id: ++n });
}

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [m, setM] = useState<Msg | null>(null);
  useEffect(() => {
    listener = setM;
    return () => {
      listener = null;
    };
  }, []);
  useEffect(() => {
    if (!m) return;
    const t = setTimeout(() => setM(null), m.tone === 'error' ? 6_000 : 3_000);
    return () => clearTimeout(t);
  }, [m]);
  if (!m) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[
        styles.toast,
        { bottom: insets.bottom + spacing[4] },
        m.tone === 'error' && { backgroundColor: color.danger },
      ]}
    >
      <Text variant="small" weight="600" color={color.onPrimary} align="center">
        {m.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    start: spacing[4],
    end: spacing[4],
    backgroundColor: color.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    ...shadow.card,
  },
});
