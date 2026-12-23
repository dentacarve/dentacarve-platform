import { Fragment, type ReactNode, useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../../components/ui';
import { spacing } from '../../../theme';

/** Rows that are already loaded, shown a few at a time so the page stays short. */
export function MoreRows<T>({
  rows,
  step = 10,
  render,
}: {
  rows: readonly T[];
  step?: number;
  render: (row: T) => ReactNode;
}) {
  const [shown, setShown] = useState(step);
  const left = rows.length - shown;
  return (
    <View style={{ gap: spacing[3] }}>
      {rows.slice(0, shown).map((r, i) => (
        <Fragment key={i}>{render(r)}</Fragment>
      ))}
      {left > 0 ? (
        <Button
          label={`Show more (${left} left)`}
          size="md"
          variant="ghost"
          onPress={() => setShown(shown + step * 3)}
        />
      ) : null}
    </View>
  );
}
