import { View } from 'react-native';
import { Text, TextField, type TextFieldProps } from '../../../components/ui';
import { color, spacing } from '../../../theme';
import { money } from '../../format';
import { tryAmount } from './parse';

/** Amount input that repeats back what will be sent, so a slipped zero is seen. */
export function AmountField({
  currency,
  value,
  hint,
  ...rest
}: TextFieldProps & { currency: string; value: string; hint?: string }) {
  const { minor, error } = tryAmount(value, currency);
  return (
    <View style={{ gap: spacing[1] }}>
      <TextField
        keyboardType="decimal-pad"
        autoCorrect={false}
        value={value}
        error={value.trim() ? error : null}
        {...rest}
      />
      {minor !== undefined || hint ? (
        <Text variant="caption" color={color.inkMuted}>
          {[minor !== undefined ? money(minor, currency) : null, hint].filter(Boolean).join(' · ')}
        </Text>
      ) : null}
    </View>
  );
}
