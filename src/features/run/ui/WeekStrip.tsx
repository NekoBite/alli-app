import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/components';
import { colors, themed } from '@/theme';
import { GOAL_RULES, type DayGoal } from '../goals';

const RING = 42;
const STROKE = 4;

/**
 * The kit's "Your Progress" row: one small ring per day, filled by how much of the daily quest
 * that day's steps covered, with the date inside and the weekday under it.
 */
export function WeekStrip({ days }: { days: readonly DayGoal[] }) {
  const r = RING / 2 - STROKE / 2;
  const circumference = 2 * Math.PI * r;
  return (
    <View style={styles.row} accessibilityLabel="Daily quest progress, last seven days">
      {days.map((day) => {
        const fraction = Math.min(1, day.steps / GOAL_RULES.dailyStepGoal);
        return (
          <View key={day.day} style={styles.day}>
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
              <Text variant="captionStrong" color={day.isToday ? colors.accent : colors.text}>
                {Number(day.day.slice(-2))}
              </Text>
            </View>
            <Text variant="label" color={day.isToday ? colors.accent : colors.textDim}>
              {day.isToday ? 'Today' : day.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: 6 },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  svg: { position: 'absolute' },
}));
