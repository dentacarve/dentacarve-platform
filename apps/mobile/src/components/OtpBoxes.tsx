import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { otpDigits } from '../lib/format';
import { color, font, radius, spacing } from '../theme';
import { Text } from './ui';
import { useI18n } from '../i18n';

export interface OtpBoxesHandle {
  focus: () => void;
}

/**
 * 6-box code entry — the earlier app OtpScreen technique: one hidden TextInput
 * collects keystrokes (so paste, iOS QuickType "From Messages" and Android
 * SMS autofill all land in one place) and the boxes mirror it. Focus ring =
 * emerald border + lime glow on the next empty box (Login.dc.html).
 */
export const OtpBoxes = forwardRef<
  OtpBoxesHandle,
  {
    value: string;
    onChange: (v: string) => void;
    length?: number;
    error?: boolean;
    autoFocus?: boolean;
  }
>(function OtpBoxes({ value, onChange, length = 6, error, autoFocus }, ref) {
  const input = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const { t } = useI18n();
  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus() }));
  const digits = otpDigits(value, length);
  return (
    <View
      style={styles.row}
      accessibilityRole="none"
      accessibilityLabel={t('auth.otp.codeA11y', { length })}
    >
      <TextInput
        ref={input}
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={length}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        caretHidden
        style={styles.hidden}
        accessibilityLabel={t('auth.otp.inputA11y')}
      />
      {digits.map((d, i) => {
        const active = focused && i === Math.min(value.length, length - 1);
        return (
          <Pressable
            key={i}
            onPress={() => input.current?.focus()}
            accessibilityLabel={
              d
                ? t('auth.otp.digitValueA11y', { n: i + 1, digit: d })
                : t('auth.otp.digitA11y', { n: i + 1 })
            }
            style={[styles.box, active && styles.active, error && styles.error]}
          >
            <Text style={styles.digit} tabular>
              {d}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  // Codes read left-to-right in every language (Arabic included).
  row: { flexDirection: 'row', gap: spacing[2], direction: 'ltr' },
  hidden: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  box: {
    flex: 1,
    height: 54,
    borderRadius: radius.md + 2,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: {
    borderWidth: 2,
    borderColor: color.focusBorder,
    shadowColor: color.accent,
    shadowOpacity: 0.9,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
    elevation: 2,
  },
  error: { borderColor: color.danger },
  digit: { fontFamily: font.body700, fontSize: 22, lineHeight: 28, color: color.ink },
});
