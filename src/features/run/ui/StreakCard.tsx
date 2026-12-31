import { View } from 'react-native';

import { Card, Text } from '@/components';
import { colors, spacing, themed } from '@/theme';
import { daysToNextFlame } from '../flame';
import { StreakFlame } from './StreakFlame';

const plural = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

/** The streak and its flame, with how long until the flame grows. `start` is what to do while there is none. */
export function StreakCard({ days, start = 'Record some steps today to start your streak.' }: { days: number; start?: string }) {
  const next = daysToNextFlame(days);
  return (
    <Card style={styles.card}>
      <StreakFlame days={days} />
      <View style={styles.words}>
        <Text variant="title">{days > 0 ? `${plural(days)} in a row` : 'Light the flame'}</Text>
        <Text variant="caption" color={colors.textDim}>
          {days <= 0
            ? start
            : next === null
              ? 'Your flame is as big as it gets. Keep it burning.'
              : `${plural(next)} more and it grows.`}
        </Text>
      </View>
    </Card>
  );
}

const styles = themed(() => ({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  words: { flex: 1, gap: 2 },
}));
