import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { colors, radius, spacing, themed, type } from '@/theme';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg' | 'xl';

type Props = {
  label: string;
  onPress?: () => void;
  onLongPress?: () => void;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  loading?: boolean;
  /** Small text under the label, e.g. a price. */
  hint?: string;
  /** Renders before the label, e.g. a provider's mark. */
  icon?: React.ReactNode;
  style?: ViewStyle;
  /** What a screen reader says when it differs from the label (an animated label, an icon-only one). */
  accessibilityLabel?: string;
};

/** A function, not a table: the colours have to be read when the button draws, not at import. */
function labelColor(variant: Variant): string {
  if (variant === 'primary') return colors.onPrimary;
  if (variant === 'secondary') return colors.secondaryText;
  if (variant === 'outline') return colors.text;
  if (variant === 'danger') return colors.danger;
  return colors.accent;
}

/**
 * The kit's pill button. Primary is the filled brand pill; secondary the soft pill it is paired
 * with (Cancel / OK, Pause / Finish); outline the bordered one that carries a provider's mark;
 * ghost is text only; danger is the destructive one.
 */
export function Button({
  label,
  onPress,
  onLongPress,
  variant = 'primary',
  size = 'md',
  disabled,
  loading,
  hint,
  icon,
  style,
  accessibilityLabel,
}: Props) {
  const inert = disabled || loading;
  const fg = labelColor(variant);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!inert, busy: !!loading }}
      onPress={inert ? undefined : onPress}
      onLongPress={inert ? undefined : onLongPress}
      style={({ pressed }) => [
        styles.base,
        sizes[size],
        styles[variant],
        pressed && !inert && (variant === 'primary' ? styles.primaryPressed : styles.pressed),
        inert && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.labels}>
          <View style={styles.labelRow}>
            {icon}
            <Text style={size === 'sm' ? type.captionStrong : size === 'xl' ? styles.xlLabel : type.button} color={fg} numberOfLines={1}>
              {label}
            </Text>
          </View>
          {hint ? (
            <Text variant={size === 'xl' ? 'captionStrong' : 'label'} color={fg} style={styles.hint}>
              {hint}
            </Text>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

/** Kit sizes: 58 pt for a full button, 38 for the small one inside a card, 76 for the one main action on a screen. */
const sizes = StyleSheet.create({
  sm: { minHeight: 38, paddingHorizontal: spacing.lg },
  md: { minHeight: 58, paddingHorizontal: spacing.lg },
  lg: { minHeight: 58, paddingHorizontal: spacing.xl },
  xl: { minHeight: 76, paddingHorizontal: spacing.xl },
});

const styles = themed(() => ({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
  },
  primary: { backgroundColor: colors.primary },
  primaryPressed: { backgroundColor: colors.primaryDeep },
  secondary: { backgroundColor: colors.secondaryFill },
  outline: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: colors.dangerFill },
  labels: { alignItems: 'center' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hint: { opacity: 0.8, marginTop: -2 },
  xlLabel: { fontFamily: type.title.fontFamily, fontSize: 22, lineHeight: 30 },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.45 },
}));
