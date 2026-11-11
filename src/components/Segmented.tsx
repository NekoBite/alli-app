import { Pressable, View, type ViewStyle } from 'react-native';

import { colors, radius, themed } from '@/theme';
import { Text } from './Text';

type Option<T extends string> = { value: T; label: string; disabled?: boolean };

type Props<T extends string> = {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: ViewStyle;
};

/** The kit's horizontal tab: a soft track, the chosen half filled green. ALLI / USDT, List / Chart. */
export function Segmented<T extends string>({ options, value, onChange, style }: Props<T>) {
  return (
    <View style={[styles.root, style]} accessibilityRole="tablist">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active, disabled: !!opt.disabled }}
            disabled={opt.disabled}
            onPress={() => onChange(opt.value)}
            style={[styles.option, active && styles.active, opt.disabled && styles.disabled]}
          >
            <Text variant="captionStrong" color={active ? colors.onPrimary : colors.text} numberOfLines={1}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themed(() => ({
  root: { flexDirection: 'row', borderRadius: radius.sm, backgroundColor: colors.surface2 },
  option: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    paddingHorizontal: 12,
  },
  active: { backgroundColor: colors.primary },
  disabled: { opacity: 0.4 },
}));
