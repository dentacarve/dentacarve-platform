import { forwardRef, type ReactNode, useState } from 'react';
import { StyleSheet, TextInput, type TextInputProps, View, type ViewStyle } from 'react-native';
import { color, font, radius, spacing } from '../../theme';
import { Text } from './Text';

export interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string | null;
  leading?: ReactNode;
  containerStyle?: ViewStyle;
  multilineHeight?: number;
}

/** Pill input; focus = emerald border + lime ring (style board). */
export const TextField = forwardRef<TextInput, TextFieldProps>(function TextField(
  { label, error, leading, containerStyle, multilineHeight, style, onFocus, onBlur, ...rest },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const multiline = !!rest.multiline;
  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? (
        <Text variant="small" weight="600" color={color.inkMuted}>
          {label}
        </Text>
      ) : null}
      {/*
        collapsable={false}: the focus ring adds shadowColor, which (Fabric) turns
        this View into a stacking context. Without this, focusing re-parents the
        native EditText into this View, Android drops focus and closes the
        keyboard (fields "focus then blur"). Keeping it a stacking context from
        the first render means focus never moves the input.
      */}
      <View
        collapsable={false}
        style={[
          styles.field,
          multiline && {
            borderRadius: radius.card,
            minHeight: multilineHeight ?? 110,
            alignItems: 'flex-start',
            paddingVertical: spacing[3],
          },
          focused && styles.focused,
          !!error && { borderColor: color.danger },
        ]}
      >
        {leading}
        <TextInput
          ref={ref}
          placeholderTextColor={color.inkMuted}
          selectionColor={color.focusBorder}
          maxFontSizeMultiplier={1.6}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, multiline && styles.multiline, style]}
          {...rest}
        />
      </View>
      {error ? (
        <Text variant="caption" color={color.danger} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: spacing[2] },
  field: {
    minHeight: 52,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    paddingHorizontal: spacing[4] + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  focused: {
    borderWidth: 2,
    borderColor: color.focusBorder,
    shadowColor: color.accent,
    shadowOpacity: 0.55,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  input: { flex: 1, fontFamily: font.body400, fontSize: 17, color: color.ink, paddingVertical: 12 },
  multiline: { textAlignVertical: 'top', paddingVertical: 0, minHeight: 80 },
});
