import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { Text } from './Text';

type Props = {
  label: string;
  value?: string;
  valueColor?: string;
  /** Renders instead of `value` when you need a component on the right. */
  right?: ReactNode;
  /** Bold total line ("Total", "You pay"). */
  emphasis?: boolean;
};

/** Label left, value right: breakdowns, checkout and receipts. */
export function Row({ label, value, valueColor, right, emphasis }: Props) {
  return (
    <View style={styles.root}>
      <Text variant={emphasis ? 'bodyStrong' : 'caption'} color={emphasis ? colors.text : colors.textDim} style={styles.label}>
        {label}
      </Text>
      {right ?? (
        <Text variant={emphasis ? 'heading' : 'dataStrong'} color={valueColor ?? (emphasis ? colors.accent : colors.text)}>
          {value}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 4,
  },
  label: { flexShrink: 1 },
});
