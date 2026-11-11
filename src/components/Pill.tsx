import { View, type ViewStyle } from 'react-native';

import { colors, radius, spacing, themed } from '@/theme';
import { Text } from './Text';

type Props = {
  label: string;
  color?: string;
  /**
   * `badge` is the kit's small outlined tag ("64%", "Server confirmed", "Active").
   * `status` is the soft chip with a coloured dot ("GPS locked · 14 fixes").
   */
  kind?: 'badge' | 'status';
  /** Adds a filled dot before the label. `status` pills always have one. */
  dot?: boolean;
  /** Filled tag (the chosen amount chip, "Most popular"). */
  filled?: boolean;
  style?: ViewStyle;
};

export function Pill({ label, color = colors.accent, kind = 'badge', dot, filled, style }: Props) {
  if (kind === 'status') {
    return (
      <View style={[styles.status, style]}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text variant="label" color={colors.textDim}>
          {label}
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.badge, { borderColor: color }, filled && { backgroundColor: color }, style]}>
      {dot ? <View style={[styles.dot, { backgroundColor: filled ? colors.onPrimary : color }]} /> : null}
      <Text variant="label" color={filled ? colors.onPrimary : color}>
        {label}
      </Text>
    </View>
  );
}

const styles = themed(() => ({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.surface2,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
}));
