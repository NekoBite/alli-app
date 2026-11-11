import { Pressable, View } from 'react-native';

import { colors, spacing, themed } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Props = {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label?: string;
};

/** The − n + quantity control (cart lines, product quantity). */
export function Stepper({ value, onChange, min = 0, max = 99, label = 'Quantity' }: Props) {
  return (
    <View style={styles.root} accessibilityLabel={`${label} ${value}`}>
      <Step icon="minus" label={`Decrease ${label.toLowerCase()}`} disabled={value <= min} onPress={() => onChange(value - 1)} />
      <Text variant="dataStrong" style={styles.value}>
        {value}
      </Text>
      <Step icon="plus" label={`Increase ${label.toLowerCase()}`} disabled={value >= max} onPress={() => onChange(value + 1)} />
    </View>
  );
}

function Step({ icon, label, disabled, onPress }: { icon: IconName; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={[styles.btn, disabled && { opacity: 0.35 }]}
    >
      <Icon name={icon} size={16} color={colors.accent} />
    </Pressable>
  );
}

const styles = themed(() => ({
  root: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  btn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { minWidth: 18, textAlign: 'center' },
}));
