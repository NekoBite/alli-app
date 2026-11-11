import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { BarChart, Card, Chips, Divider, Icon, Metrics, Screen, ScreenHeader, Text } from '@/components';
import { allTimeTotals, GOAL_RULES, monthGoals, weekGoals, type DayGoal } from '@/features/run/goals';
import { useRunStore } from '@/features/run/store';
import { MonthRings } from '@/features/run/ui/MonthRings';
import { colors, palette, spacing, themed, useTheme } from '@/theme';
import { formatDistance, formatDuration, formatPoints, formatStars } from '@/utils/format';

type Measure = 'steps' | 'time' | 'stars' | 'distance';

const MEASURES: readonly { value: Measure; label: string }[] = [
  { value: 'steps', label: 'Steps' },
  { value: 'time', label: 'Time' },
  { value: 'stars', label: 'Stars' },
  { value: 'distance', label: 'Distance' },
];

const READ: Record<Measure, { of: (day: DayGoal) => number; format: (value: number) => string; unit: string }> = {
  steps: { of: (d) => d.steps, format: formatPoints, unit: 'steps' },
  time: { of: (d) => d.movingSeconds, format: formatDuration, unit: '' },
  stars: { of: (d) => d.stars, format: formatStars, unit: 'stars' },
  distance: { of: (d) => d.metres, format: (v) => `${formatDistance(v)} km`, unit: '' },
};

/**
 * Report, after the kit's: all-time totals, the last seven days as bars for a chosen measure, and
 * a month of quest rings. Everything is read from run history the server already confirmed; the
 * kit's calorie figure becomes stars, which ALLI actually counts.
 */
export default function ReportScreen() {
  useTheme();
  const { history, refresh, loading } = useRunStore();
  const [measure, setMeasure] = useState<Measure>('steps');
  const week = weekGoals(history);
  const [day, setDay] = useState(week.length - 1);
  const now = new Date();
  const [view, setView] = useState({ year: now.getFullYear(), month: now.getMonth() });

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const totals = allTimeTotals(history);
  const read = READ[measure];
  const isCurrentMonth = view.year === now.getFullYear() && view.month === now.getMonth();
  const shift = (by: number) => {
    const next = new Date(view.year, view.month + by, 1);
    setView({ year: next.getFullYear(), month: next.getMonth() });
  };

  return (
    <Screen onRefresh={refresh} refreshing={loading}>
      <ScreenHeader title="Report" back />
      <View style={styles.stack}>
        <Card style={styles.totals}>
          <View style={styles.total}>
            <Icon name="footprints" size={28} color={colors.accent} />
            <Text variant="titleLarge">{formatPoints(totals.steps)}</Text>
          </View>
          <Text variant="body" color={colors.textDim} style={styles.totalNote}>
            Quest steps, all time
          </Text>
          <Metrics
            bare
            items={[
              { icon: 'time', tint: palette.orange, value: formatDuration(totals.movingSeconds), label: 'time' },
              { icon: 'star', tint: palette.amber, value: formatStars(totals.stars), label: 'stars' },
              { icon: 'location', tint: palette.leaf, value: formatDistance(totals.metres), label: 'km' },
            ]}
          />
        </Card>

        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <Text variant="heading">Statistics</Text>
            <Text variant="captionStrong" color={colors.textDim}>
              Last 7 days
            </Text>
          </View>
          <Divider />
          <BarChart
            bars={week.map((d) => ({ key: d.day, label: String(Number(d.day.slice(-2))), value: read.of(d) }))}
            selected={day}
            onSelect={setDay}
            max={measure === 'steps' ? GOAL_RULES.dailyStepGoal : undefined}
            format={read.format}
            unit={read.unit}
            axis={measure === 'steps' || measure === 'stars'}
          />
          <Chips options={MEASURES} value={measure} onChange={setMeasure} />
        </Card>

        <Card style={styles.card}>
          <Text variant="heading">Your Progress</Text>
          <Divider />
          <MonthRings
            days={monthGoals(history, view.year, view.month)}
            year={view.year}
            month={view.month}
            onPrevious={() => shift(-1)}
            onNext={isCurrentMonth ? undefined : () => shift(1)}
          />
        </Card>
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  totals: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl },
  total: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  totalNote: { marginTop: -8, marginBottom: spacing.md },
  card: { gap: spacing.lg },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
}));
