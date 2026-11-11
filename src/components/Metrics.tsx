import { Fragment } from 'react';
import { View } from 'react-native';

import { colors, spacing, themed } from '@/theme';
import { Card } from './Card';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type Metric = {
  icon: IconName;
  /** The kit gives each metric its own colour: orange clock, red flame, green pin. */
  tint?: string;
  value: string;
  label: string;
  /** Colour of the figure, when it means something (amber for "none left"). */
  color?: string;
};

type Props = {
  items: readonly Metric[];
  /** Draw without the card, inside one that already exists. */
  bare?: boolean;
};

/** The kit's metric card: columns of icon, figure and label, split by hairlines. */
export function Metrics({ items, bare }: Props) {
  const row = (
    <View style={styles.row}>
      {items.map((item, i) => (
        <Fragment key={item.label}>
          {i > 0 ? <View style={styles.rule} /> : null}
          <View style={styles.cell} accessibilityLabel={`${item.label}: ${item.value}`}>
            <Icon name={item.icon} size={28} color={item.tint ?? colors.accent} />
            <Text variant="figure" color={item.color} numberOfLines={1} adjustsFontSizeToFit style={styles.value}>
              {item.value}
            </Text>
            <Text variant="caption" color={colors.textDim} numberOfLines={1} style={styles.label}>
              {item.label}
            </Text>
          </View>
        </Fragment>
      ))}
    </View>
  );
  return bare ? row : <Card>{row}</Card>;
}

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', gap: spacing.lg },
  cell: { flex: 1, alignItems: 'center' },
  rule: { width: 1, alignSelf: 'stretch', marginVertical: spacing.sm, backgroundColor: colors.border },
  value: { marginTop: 4 },
  label: { marginTop: -6 },
}));
