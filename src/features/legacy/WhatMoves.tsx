import { View } from 'react-native';

import { Card, Icon, Text } from '@/components';
import { colors, spacing, themed, useTheme } from '@/theme';

/**
 * What comes over from AURA RUN, and what does not. The member's team and shoe tier move. Old ALLI and USDT balances
 * do not, and neither does the old wallet (AURA RUN's vendor held its keys and is gone).
 */
export const MOVES = ['Your team: your sponsor and your downline', 'Your shoe tier'] as const;
export const STAYS = 'Your AURA RUN balances (ALLI and USDT) and your AURA RUN wallet do not move. Use your ALLI Run wallet from now on.';

export function WhatMoves() {
  useTheme();
  return (
    <Card tone="muted" style={styles.card}>
      {MOVES.map((line) => (
        <View key={line} style={styles.row}>
          <Icon name="checkCircle" size={20} color={colors.ok} />
          <Text variant="body" style={styles.flex}>
            {line}
          </Text>
        </View>
      ))}
      <View style={styles.row}>
        <Icon name="close" size={20} color={colors.danger} />
        <Text variant="body" color={colors.textDim} style={styles.flex}>
          {STAYS}
        </Text>
      </View>
    </Card>
  );
}

const styles = themed(() => ({
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1 },
}));
