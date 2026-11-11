import { View, type ViewStyle } from 'react-native';

import { colors, radius, spacing, themed } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Props = {
  label: string;
  value: string;
  unit?: string;
  color?: string;
  /** The kit's coloured icon over the figure (a clock, a flame, a pin). */
  icon?: IconName;
  iconColor?: string;
  /** Line under the label ("Gen 1–4", "+12 vs yesterday"). */
  sub?: string;
  /** `tile` is a soft box of its own; `bare` sits inside a card, as the kit's metric columns do. */
  kind?: 'tile' | 'bare';
  style?: ViewStyle;
};

/** The kit's metric: an icon, the figure, and what it counts underneath. */
export function StatTile({ label, value, unit, color = colors.text, icon, iconColor, sub, kind = 'tile', style }: Props) {
  return (
    <View style={[styles.root, kind === 'tile' && styles.tile, style]}>
      {icon ? <Icon name={icon} size={24} color={iconColor ?? colors.accent} /> : null}
      <View style={styles.row}>
        <Text variant="figure" color={color} numberOfLines={1} adjustsFontSizeToFit style={styles.figure}>
          {value}
        </Text>
        {unit ? (
          <Text variant="caption" color={colors.textFaint}>
            {unit}
          </Text>
        ) : null}
      </View>
      <Text variant="caption" color={colors.textDim} numberOfLines={1} style={styles.label}>
        {label}
      </Text>
      {sub ? (
        <Text variant="label" color={colors.textFaint}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  root: { flex: 1, alignItems: 'center' },
  tile: { backgroundColor: colors.surface2, borderRadius: radius.md, paddingVertical: spacing.md, paddingHorizontal: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  figure: { fontSize: 20, lineHeight: 30 },
  label: { marginTop: -4, textAlign: 'center' },
}));
