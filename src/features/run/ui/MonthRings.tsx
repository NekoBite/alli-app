import { Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Icon, Text } from '@/components';
import { colors, spacing, themed } from '@/theme';
import { GOAL_RULES, type DayGoal } from '../goals';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' });
const RING = 38;
const STROKE = 3.5;

type Props = {
  /** Every day of the month, first to last (`monthGoals`). */
  days: readonly DayGoal[];
  year: number;
  /** 0-based. */
  month: number;
  onPrevious: () => void;
  /** Omit on the current month: the report does not look ahead. */
  onNext?: () => void;
};

/**
 * The kit's calendar (Report › Your Progress): a month of small rings, each filled by how much of
 * that day's quest was walked.
 */
export function MonthRings({ days, year, month, onPrevious, onNext }: Props) {
  const r = RING / 2 - STROKE / 2;
  const circumference = 2 * Math.PI * r;
  const lead = new Date(year, month, 1).getDay();
  const cells: (DayGoal | null)[] = [...Array.from({ length: lead }, () => null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={onPrevious} hitSlop={12}>
          <Icon name="chevronLeft" size={22} />
        </Pressable>
        <Text variant="bodyStrong">{MONTH.format(new Date(year, month, 1))}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={onNext}
          disabled={!onNext}
          hitSlop={12}
          style={!onNext && { opacity: 0.25 }}
        >
          <Icon name="chevronRight" size={22} />
        </Pressable>
      </View>
      <View style={styles.week}>
        {WEEKDAYS.map((d) => (
          <Text key={d} variant="label" color={colors.textDim} style={styles.cell}>
            {d}
          </Text>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, w) => (
        <View key={w} style={styles.week}>
          {cells.slice(w * 7, w * 7 + 7).map((day, i) => {
            if (!day) return <View key={i} style={styles.cell} />;
            const fraction = Math.min(1, day.steps / GOAL_RULES.dailyStepGoal);
            return (
              <View key={day.day} style={styles.cell} accessibilityLabel={`${day.day}: ${day.steps} steps`}>
                <View style={styles.ring}>
                  <Svg width={RING} height={RING} style={styles.svg}>
                    <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={colors.track} strokeWidth={STROKE} fill="none" />
                    {fraction > 0 ? (
                      <Circle
                        cx={RING / 2}
                        cy={RING / 2}
                        r={r}
                        stroke={colors.primary}
                        strokeWidth={STROKE}
                        strokeLinecap="round"
                        strokeDasharray={`${circumference * fraction} ${circumference}`}
                        fill="none"
                        transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
                      />
                    ) : null}
                  </Svg>
                  <Text variant="label" color={day.isToday ? colors.accent : colors.text} style={day.isToday && styles.today}>
                    {Number(day.day.slice(-2))}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = themed(() => ({
  root: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: spacing.xs },
  week: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', textAlign: 'center' },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  svg: { position: 'absolute' },
  today: { fontFamily: 'Urbanist_700Bold' },
}));
