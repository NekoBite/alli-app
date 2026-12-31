import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { runDraft } from '@/features/run/draft';
import { weekGoals } from '@/features/run/goals';
import { DAILY_STEP_GOAL } from '@/features/run/stepGoal';
import { StepCard } from '@/features/run/ui/StepCard';
import { StreakCard } from '@/features/run/ui/StreakCard';
import { WeekStrip } from '@/features/run/ui/WeekStrip';
import { kv } from '@/services/storage/kv';
import { colors, radius, spacing, themed, useTheme } from '@/theme';
import { dayKey } from '@/utils/time';

import { batteryAdvice, mayBeStopped, useCondition } from '../../src/condition';
import { useDailySteps } from '../../src/daily';
import { flameDays, FLAME_STEPS } from '../../src/steps';
import { useHistory } from '../../src/store';
import { Button, Card, Divider, Icon, Pill, Screen, ScreenHeader, Text } from '../../src/ui';
import { stepsOn, toSummary } from '../../src/walks';

function greeting(hour = new Date().getHours()): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** Why the number stands still, when it does. */
function NotCounting() {
  const status = useDailySteps((s) => s.status);
  if (status !== 'refused' && status !== 'no-sensor') return null;
  return (
    <Card style={styles.note}>
      <Text variant="heading">Your steps are not being counted</Text>
      <Text variant="caption" color={colors.textDim}>
        {status === 'refused' ? 'Allow physical activity for ALLI Walk in your phone’s settings.' : 'This phone has no step sensor. You can still record a route.'}
      </Text>
      {status === 'refused' ? <Button label="Open settings" variant="secondary" onPress={() => void Linking.openSettings()} /> : null}
    </Card>
  );
}

const BATTERY_SEEN = 'alli.walk.batterySeen';

/** Asks once to be left running, on a phone that would put ALLI Walk to sleep. */
function BatteryNote() {
  const c = useCondition(10_000);
  const counting = useDailySteps((s) => s.status === 'counting' && s.allDay);
  const [seen, setSeen] = useState(true);
  useEffect(() => void kv.get<boolean>(BATTERY_SEEN).then((s) => setSeen(s === true), () => undefined), []);
  if (seen || !counting || !c || !mayBeStopped(c)) return null;
  const dismiss = () => {
    setSeen(true);
    void kv.set(BATTERY_SEEN, true).catch(() => undefined);
  };
  return (
    <Card style={styles.note}>
      <Text variant="heading">Keep counting while closed</Text>
      <Text variant="caption" color={colors.textDim}>
        {batteryAdvice(c)}
      </Text>
      <View style={styles.pair}>
        <Button label="Not now" variant="ghost" onPress={dismiss} style={styles.flex} />
        <Button label="Open settings" onPress={() => void Linking.openSettings()} style={styles.flex} />
      </View>
    </Card>
  );
}

export default function TodayScreen() {
  useTheme();
  const router = useRouter();
  const all = useHistory();
  const counting = useDailySteps((s) => s.status === 'counting');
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
          <Card style={styles.note}>
            <Text variant="heading">You have an unfinished walk</Text>
            <Button label="Open it" onPress={() => router.push('/record')} />
          </Card>
        ) : null}
        <NotCounting />
        <BatteryNote />
        <StepCard steps={stepsOn(all, dayKey())} goal={DAILY_STEP_GOAL} button={counting ? <Pill kind="status" label="Counting" color={colors.ok} style={styles.counting} /> : null} />
        <Card style={styles.note}>
          <Button label="Record a route" variant="secondary" onPress={() => router.push('/record')} />
          <Text variant="caption" color={colors.textDim} center>
            For a map, distance and pace. Only this uses your location. Your steps count without it.
          </Text>
        </Card>
        <StreakCard days={flameDays(all)} start={`Walk ${FLAME_STEPS.toLocaleString('en')} steps today to start your streak.`} />
        <Card style={styles.week}>
          <View style={styles.row}>
            <Text variant="heading">This week</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Open the report" onPress={() => router.push('/report')} style={styles.chip} hitSlop={6}>
              <Text variant="captionStrong">Report</Text>
              <Icon name="chevronRight" size={14} />
            </Pressable>
          </View>
          <Divider />
          <WeekStrip days={weekGoals(all.map(toSummary))} />
        </Card>
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  week: { gap: spacing.lg },
  note: { gap: spacing.md },
  pair: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  counting: { alignSelf: 'center', marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 34, paddingHorizontal: spacing.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong },
}));
