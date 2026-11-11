import { type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing, themed } from '@/theme';

type Tone = 'default' | 'hero' | 'accent' | 'warn' | 'ok' | 'muted';

type Props = {
  children: ReactNode;
  onPress?: () => void;
  /**
   * `default` and `hero` are the kit's plain card; `accent` the soft green one (a selected or
   * promoted block); `warn` the amber notice (backups, network warnings); `ok` the confirmation;
   * `muted` a quieter block inside a card.
   */
  tone?: Tone;
  /** Selected state for pickable cards (seed, run pack, payment method). */
  selected?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

export function Card({ children, onPress, tone = 'default', selected, disabled, style, accessibilityLabel }: Props) {
  const composed = [styles.base, styles[tone], selected && styles.selected, disabled && styles.disabled, style];

  if (!onPress) {
    return <View style={composed}>{children}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [...composed, pressed && !disabled && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const styles = themed(() => ({
  // The kit's card: 8 pt corners, 16 pt padding, no outline. The transparent border is there so a
  // selected card does not shift by the width of its outline.
  base: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    padding: spacing.lg,
    backgroundColor: colors.surface,
  },
  default: {},
  hero: {},
  accent: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  warn: { backgroundColor: colors.warnFill },
  ok: { backgroundColor: colors.okFill },
  muted: { backgroundColor: colors.surface2 },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
}));
