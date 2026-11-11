import { Pressable, ScrollView } from 'react-native';

import { colors, radius, spacing, themed } from '@/theme';
import { Text } from './Text';

type Option<T extends string> = { value: T; label: string; disabled?: boolean };

type Props<T extends string> = {
  options: readonly Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** Round chips (sizes) instead of pills (categories, generations, amount presets). */
  round?: boolean;
};

/** The kit's chips: outlined pills, the chosen one filled green. Scrolls sideways, never wraps. */
export function Chips<T extends string>({ options, value, onChange, round }: Props<T>) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active, disabled: !!opt.disabled }}
            disabled={opt.disabled}
            onPress={() => onChange(opt.value)}
            style={[styles.chip, round && styles.round, active && styles.active, opt.disabled && styles.disabled]}
          >
            <Text variant="captionStrong" color={active ? colors.onPrimary : colors.text}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = themed(() => ({
  row: { gap: spacing.sm, paddingVertical: 2 },
  chip: {
    minHeight: 34,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  round: { width: 38, height: 38, paddingHorizontal: 0 },
  active: { borderColor: colors.primary, backgroundColor: colors.primary },
  disabled: { opacity: 0.35 },
}));
