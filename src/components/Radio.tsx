import { Pressable, View } from 'react-native';

import { colors, spacing, themed } from '@/theme';
import { Text } from './Text';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

/** The kit's radio row: a 24 pt green ring, filled when chosen, and a label. */
export function Radio({ label, selected, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={styles.row}
    >
      <View style={styles.ring}>{selected ? <View style={styles.dot} /> : null}</View>
      <Text variant="bodyStrong">{label}</Text>
    </Pressable>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, minHeight: 32 },
  ring: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.primary },
}));
