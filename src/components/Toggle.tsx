import { Pressable, View } from 'react-native';

import { colors, themed } from '@/theme';

type Props = {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
};

/** The kit's switch: a grey track that fills green, with a white knob. */
export function Toggle({ value, onChange, label, disabled }: Props) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      hitSlop={8}
      style={[styles.track, value && styles.trackOn, disabled && { opacity: 0.4 }]}
    >
      <View style={[styles.knob, value && styles.knobOn]} />
    </Pressable>
  );
}

const styles = themed(() => ({
  track: { width: 44, height: 24, borderRadius: 12, padding: 2, backgroundColor: colors.track },
  trackOn: { backgroundColor: colors.primary },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' },
  knobOn: { transform: [{ translateX: 20 }] },
}));
