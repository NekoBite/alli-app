import { useState } from 'react';
import { View } from 'react-native';

import { allTimeTotals, GOAL_RULES, monthGoals, weekGoals, type DayGoal } from '@/features/run/goals';
import { MonthRings } from '@/features/run/ui/MonthRings';
import { colors, palette, spacing, themed, useTheme } from '@/theme';
import { formatDistance, formatDuration, formatPoints } from '@/utils/format';

import { useHistory } from '../src/store';
import { BarChart, Card, Chips, Divider, Metrics, Screen, ScreenHeader, Text } from '../src/ui';
import { toSummary } from '../src/walks';

type Measure = 'steps' | 'time' | 'distance';
const MEASURES: readonly { value: Measure; label: string }[] = [
  { value: 'steps', label: 'Steps' },
  { value: 'time', label: 'Time' },
  { value: 'distance', label: 'Distance' },
];
const READ: Record<Measure, { of: (day: DayGoal) => number; format: (value: number) => string; unit: string }> = {
  steps: { of: (d) => d.steps, format: formatPoints, unit: 'steps' },
  time: { of: (d) => d.movingSeconds, format: formatDuration, unit: '' },
  distance: { of: (d) => d.metres, format: (v) => `${formatDistance(v)} km`, unit: '' },
};

export default function ReportScreen() {
  useTheme();
  const history = useHistory().map(toSummary);
  const [measure, setMeasure] = useState<Measure>('steps');
  const week = weekGoals(history);
  const [day, setDay] = useState(week.length - 1);
  const now = new Date();
  const [view, setView] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const totals = allTimeTotals(history);
  const read = READ[measure];
  const thisMonth = view.year === now.getFullYear() && view.month === now.getMonth();
  const shift = (by: number) => {
    const next = new Date(view.year, view.month + by, 1);
    setView({ year: next.getFullYear(), month: next.getMonth() });
  };
  return (
    <Screen>
      <ScreenHeader title="Report" back />
      <View style={styles.stack}>
        <Card style={styles.card}>
          <Text variant="heading">All time</Text>
          <Divider />
          <Metrics
            bare
            items={[
              { icon: 'footprints', value: formatPoints(totals.steps), label: 'steps' },
              { icon: 'time', tint: palette.orange, value: (totals.movingSeconds / 3600).toFixed(1), label: 'hours' },
              { icon: 'location', tint: palette.leaf, value: formatDistance(totals.metres), label: 'km' },
            ]}
          />
        </Card>
        <Card style={styles.card}>
          <View style={styles.row}>
            <Text variant="heading">Last 7 days</Text>
          </View>
          <Divider />
          <BarChart
            bars={week.map((d) => ({ key: d.day, label: String(Number(d.day.slice(-2))), value: read.of(d) }))}
            selected={day}
            onSelect={setDay}
            max={measure === 'steps' ? GOAL_RULES.dailyStepGoal : undefined}
            format={read.format}
            unit={read.unit}
            axis={measure === 'steps'}
          />
          <Chips options={MEASURES} value={measure} onChange={setMeasure} />
        </Card>
        <Card style={styles.card}>
          <Text variant="heading">Month</Text>
          <Divider />
          <MonthRings
            days={monthGoals(history, view.year, view.month)}
            year={view.year}
            month={view.month}
            onPrevious={() => shift(-1)}
            onNext={thisMonth ? undefined : () => shift(1)}
          />
        </Card>
        <Text variant="caption" color={colors.textFaint} center>
          Steps are counted from the day you installed ALLI Walk. Time and distance come from the routes you record.
        </Text>
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  card: { gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
}));
