import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { runDraft } from '@/features/run/draft';
import { weekGoals } from '@/features/run/goals';
import { DAILY_STEP_GOAL } from '@/features/run/stepGoal';
import { streakDays } from '@/features/run/streak';
import { StepCard } from '@/features/run/ui/StepCard';
import { StreakCard } from '@/features/run/ui/StreakCard';
import { WeekStrip } from '@/features/run/ui/WeekStrip';
import { colors, radius, spacing, themed, useTheme } from '@/theme';
import { dayKey } from '@/utils/time';

import { useWalkStore } from '../../src/store';
import { Button, Card, Divider, Icon, RoundButton, Screen, ScreenHeader, Text } from '../../src/ui';
import { stepsOn, toSummary } from '../../src/walks';

function greeting(hour = new Date().getHours()): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function TodayScreen() {
  useTheme();
  const router = useRouter();
  const walks = useWalkStore((s) => s.walks);
  const [unfinished, setUnfinished] = useState(false);
  useFocusEffect(
    useCallback(() => {
      void runDraft.load().then((draft) => setUnfinished(draft !== null), () => setUnfinished(false));
    }, []),
  );
  return (
    <Screen inTabs>
      <ScreenHeader
        title={greeting()}
        right={
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} hitSlop={12}>
            <Icon name="setting" size={26} />
          </Pressable>
        }
      />
      <View style={styles.stack}>
        {unfinished ? (
          <Card style={styles.week}>
            <Text variant="heading">You have an unfinished walk</Text>
            <Button label="Open it" onPress={() => router.push('/record')} />
          </Card>
        ) : null}
        <StepCard
          steps={stepsOn(walks, dayKey())}
          goal={DAILY_STEP_GOAL}
          button={<RoundButton icon="play" label="Record a walk" onPress={() => router.push('/record')} />}
        />
        <StreakCard days={streakDays(walks)} />
        <Card style={styles.week}>
          <View style={styles.row}>
            <Text variant="heading">This week</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Open the report" onPress={() => router.push('/report')} style={styles.chip} hitSlop={6}>
              <Text variant="captionStrong">Report</Text>
              <Icon name="chevronRight" size={14} />
            </Pressable>
          </View>
          <Divider />
          <WeekStrip days={weekGoals(walks.map(toSummary))} />
        </Card>
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  week: { gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 34, paddingHorizontal: spacing.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong },
}));
