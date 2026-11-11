import { Pressable } from 'react-native';

import { colors, themed } from '@/theme';
import { Icon, type IconName } from './Icon';

type Props = {
  icon: IconName;
  /** What the button does, for a screen reader: it has no visible label. */
  label: string;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  size?: number;
  tone?: 'primary' | 'secondary';
};

/** The kit's round icon button: the play / pause control in the step ring, the locate button. */
export function RoundButton({ icon, label, onPress, onLongPress, disabled, size = 56, tone = 'primary' }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.base,
        { width: size, height: size, borderRadius: size / 2 },
        tone === 'primary' ? styles.primary : styles.secondary,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Icon name={icon} size={Math.round(size * 0.46)} color={tone === 'primary' ? colors.onPrimary : colors.secondaryText} />
    </Pressable>
  );
}

const styles = themed(() => ({
  base: { alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.secondaryFill },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.45 },
}));
