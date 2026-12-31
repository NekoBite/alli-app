import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { goBack } from '@/utils/back';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Pill, ProgressBar, Screen, Text } from '@/components';
import { GOAL_RULES, weekGoals } from '@/features/run/goals';
import { REWARD_RULES } from '@/features/run/rewards';
import { primeStepCounter } from '@/features/run/pedometer';
import { formatGap, useScreenOffWhileRunning } from '@/features/run/screenOff';
import { rememberTrack } from '@/features/run/lastTrack';
import { useRunStore } from '@/features/run/store';
import { liveStepReward, type StepRewardRules } from '@/features/run/stepRewards';
import { RunnerStrip } from '@/features/landing/RunnerStrip';
import type { RunSession } from '@/features/run/types';
import { ActivityRings } from '@/features/run/ui/ActivityRings';
import { RouteMap } from '@/features/run/ui/RouteMap';
import { useRunSession } from '@/features/run/useRunSession';
import { colors, spacing, useTheme } from '@/theme';
import { formatDistance, formatDuration, formatPace, formatPoints, formatStars } from '@/utils/format';
import { showAlert } from '@/utils/alert';

/** 2.3 Live run — rings, the stat row, the route, and Pause / Finish. */
export default function ActiveRunScreen() {
  useTheme();
  const router = useRouter();
  const session = useRunSession();
  const { previewReward, submitRun, beginRun, history, liveRun, checkpoint } = useRunStore();
  /** The rings as they stood at Finish, while the run is being saved: once it is, the day's total holds its steps too. */
  const [held, setHeld] = useState<{ steps: number; minutes: number } | null>(null);
  const submitting = held !== null;
  const [starting, setStarting] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const screenOff = useScreenOffWhileRunning(session.status === 'running');

  const preview = previewReward({ distanceMetres: session.distanceMetres, steps: session.steps });
  const todayMoving = weekGoals(history).find((d) => d.isToday)?.movingSeconds ?? 0;
  const { steps: stepsToday, minutes: activeMinutes } = held ?? {
    steps: preview.stepsToday,
    minutes: (todayMoving + session.movingSeconds) / 60,
  };

  // A ring completing pulses the phone once.
  const done = useRef({ steps: stepsToday >= REWARD_RULES.dailyStepGoal, minutes: activeMinutes >= GOAL_RULES.activeMinutesGoal });
  useEffect(() => {
    const steps = stepsToday >= REWARD_RULES.dailyStepGoal;
    const minutes = activeMinutes >= GOAL_RULES.activeMinutesGoal;
    if ((steps && !done.current.steps) || (minutes && !done.current.minutes)) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
    done.current = { steps, minutes };
  }, [stepsToday, activeMinutes]);

  // Stars per 200 steps, counted live where the back end pays them (the live ALLI APP site).
  const stars = liveRun ? liveStepReward(liveRun, session.steps) : null;
  const finishing = useRef(false);

  const finish = useCallback(async () => {
    // Once only: the auto-stop and a tap on Finish can arrive together.
    if (finishing.current) return;
    finishing.current = true;
    setHeld({ steps: stepsToday, minutes: activeMinutes });
    // Finishing collects whatever the background task buffered, so the run is
    // built from the snapshot it hands back rather than from this render.
    const final = await session.finish();

    const record: RunSession = {
      id: final.id || `run-${Date.now()}`,
      startedAt: final.startedAt || Date.now() - final.elapsedSeconds * 1000,
      endedAt: Date.now(),
      track: final.track,
      distanceMetres: final.distanceMetres,
      movingSeconds: final.movingSeconds,
      steps: final.steps,
      stepSamples: final.stepSamples,
    };

    try {
      const summary = await submitRun(record);
      rememberTrack(summary.id, record.track);
      router.replace({ pathname: '/run/summary', params: { id: summary.id } });
    } catch (error) {
      finishing.current = false;
      setHeld(null);
      showAlert('Could not save run', (error as Error).message);
    }
  }, [router, session, submitRun, stepsToday, activeMinutes]);

  // The run stops by itself once it cannot pay more stars: no run cycles left, or today's star limit reached.
  const live = session.status === 'running';
  const outOfStars = live && !!stars?.limitReached;
  useEffect(() => {
    if (!outOfStars) return;
    const timer = setTimeout(() => void finish(), 0);
    return () => clearTimeout(timer);
  }, [outOfStars, finish]);

  // The steps so far are saved on the server every 30 s, so a run the app never finishes is still paid.
  // Read through refs, so the 30 s timer is not restarted by every render while the steps tick up.
  const steps = useRef(session.steps);
  const finishRef = useRef(finish);
  useEffect(() => {
    steps.current = session.steps;
    finishRef.current = finish;
  }, [session.steps, finish]);
  useEffect(() => {
    if (!live || !liveRun) return;
    const timer = setInterval(() => {
      void checkpoint(steps.current).then((stop) => {
        if (stop) void finishRef.current();
      });
    }, 30_000);
    return () => clearInterval(timer);
  }, [live, liveRun, checkpoint]);

  // Where the back end books the run cycle at the start (the live site), it is used before
  // recording begins, so nobody runs 5 km to be told afterwards that they had no cycle left.
  const begin = useCallback(async () => {
    // First, before anything is awaited: iOS Safari asks for motion access only from a tap.
    const motion = primeStepCounter();
    setStarting(true);
    try {
      await beginRun();
    } catch (error) {
      setStarting(false);
      showAlert('Could not start the run', (error as Error).message);
      return;
    }
    setStarting(false);
    await motion;
    await session.start();
  }, [beginRun, session]);

  const confirmDiscard = () => {
    showAlert(
      'Discard this run?',
      liveRun
        ? 'This screen stops recording. Steps already saved are paid as stars when you start your next run.'
        : 'The distance you have covered will not be saved.',
      [
      { text: 'Keep running', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          session.reset();
          goBack(router);
        },
      },
    ]);
  };

  const footer =
    session.status === 'idle' ? (
      <View style={styles.pair}>
        <Button label="Back" variant="secondary" onPress={() => goBack(router)} style={styles.flex} />
        <Button label="Start run" loading={starting} onPress={() => void begin()} style={styles.flex} />
      </View>
    ) : (
      <>
        <View style={styles.pair}>
          {live ? (
            <Button label="Pause" variant="secondary" onPress={session.pause} style={styles.flex} />
          ) : (
            <Button label="Resume" variant="secondary" onPress={() => {
                void primeStepCounter();
                void session.resume();
              }} style={styles.flex} />
          )}
          <Button
            label="Finish"
            loading={submitting}
            onPress={() => void finish()}
            onLongPress={confirmDiscard}
            style={styles.flex}
          />
        </View>
        <Text variant="caption" color={colors.textFaint} center style={styles.hint}>
          Vehicle-speed segments are flagged and not counted. Long-press Finish to discard.
        </Text>
      </>
    );

  return (
    <Screen footer={footer}>
      <View style={styles.top}>
        <Pill
          kind="status"
          color={session.track.length > 0 ? colors.ok : colors.warn}
          label={session.track.length > 0 ? `GPS locked · ${session.track.length} fixes` : 'Waiting for GPS'}
        />
        {live ? <Pill label="● Rec" color={colors.primary} filled /> : session.status === 'paused' ? <Pill label="Paused" color={colors.warn} /> : null}
      </View>

      <RunnerStrip running={live} />

      {screenOff ? (
        <Card tone="warn" style={styles.notice}>
          <Text variant="caption" color={colors.textDim}>
            Steps were not counted for {formatGap(screenOff.totalMs)} while the screen was off: a browser cannot read the
            step sensor then. Keep this screen open during a run (it stays on by itself), and don’t press the side button.
          </Text>
        </Card>
      ) : null}

      {session.resumedFromDraft && session.status === 'paused' ? (
        <Card tone="warn" style={styles.notice}>
          <Text variant="caption" color={colors.textDim}>
            Unfinished run restored: {formatDistance(session.distanceMetres)} km ·{' '}
            {formatDuration(session.elapsedSeconds)}. Resume to keep recording, or long-press Finish
            to discard it.
          </Text>
        </Card>
      ) : null}

      {liveRun && stars && session.status !== 'idle' ? <StarCounter rules={liveRun} reward={stars} /> : null}

      <View style={styles.rings}>
        <ActivityRings
          steps={stepsToday}
          stepGoal={REWARD_RULES.dailyStepGoal}
          activeMinutes={activeMinutes}
          minuteGoal={GOAL_RULES.activeMinutesGoal}
        />
      </View>

      <View style={styles.stats}>
        <Stat value={formatDistance(session.distanceMetres)} label="km" />
        <Stat value={formatDuration(session.elapsedSeconds)} label="time" />
        <Stat value={formatPace(session.speedMps)} label="pace /km" />
      </View>

      <View style={styles.routeHead}>
        <Text variant="label" color={colors.textFaint}>
          Route
        </Text>
        <Pressable accessibilityRole="button" onPress={() => setMapOpen((o) => !o)} hitSlop={8}>
          <Text variant="data" color={colors.accent}>
            {mapOpen ? 'Collapse' : 'Expand'}
          </Text>
        </Pressable>
      </View>
      <RouteMap track={session.track} height={mapOpen ? 320 : 110} />

      <Text variant="data" color={colors.textFaint} style={styles.meta}>
        {formatPoints(session.steps)} steps counted
        {session.droppedSteps > 0 ? ` · ${formatPoints(session.droppedSteps)} over the cadence limit` : ''}
        {session.rejectedPoints > 0 ? ` · ${session.rejectedPoints} GPS fixes dropped` : ''}
      </Text>
      {live && session.permission === 'denied' ? (
        <Text variant="caption" color={colors.textDim} style={styles.meta}>
          Location is off, so distance and the route are not recorded. Your steps still count.
        </Text>
      ) : null}
      {live && session.background !== 'started' ? (
        <Text variant="caption" color={colors.warn} style={styles.meta}>
          {session.background === 'denied'
            ? 'Background location is off, so this run stops when the screen locks. Allow it in Settings to record with the phone away.'
            : 'Keep the screen on — this build cannot record in the background.'}
        </Text>
      ) : null}
      {session.pedometer === 'unavailable' ? (
        <Text variant="caption" color={colors.warn} style={styles.meta}>
          {Platform.OS === 'web'
            ? 'Steps need this phone’s motion sensor. Allow Motion & Orientation access when asked (on iPhone: Settings › Safari), and open this page on your phone, not a computer.'
            : 'No step counter on this device. Steps are what earn — this run records distance only.'}
        </Text>
      ) : null}
      {session.error ? (
        <Text variant="caption" color={colors.danger} style={styles.meta}>
          {session.error}
        </Text>
      ) : null}
    </Screen>
  );
}

/** Stars this run, steps towards the next one, and the run cycles left to pay them. */
function StarCounter({ rules, reward }: { rules: StepRewardRules; reward: ReturnType<typeof liveStepReward> }) {
  return (
    <Card tone="hero" style={styles.starCard}>
      <View style={styles.starRow}>
        <View>
          <Text variant="label" color={colors.textFaint}>
            Stars this run
          </Text>
          <Text style={styles.starBig}>{formatStars(reward.stars)} ★</Text>
        </View>
        <View style={styles.starSide}>
          <Text variant="label" color={colors.textFaint}>
            Run cycles left
          </Text>
          <Text variant="heading" color={reward.cyclesLeft <= 1 ? colors.warn : colors.text}>
            {reward.cyclesLeft}
          </Text>
        </View>
      </View>
      <ProgressBar progress={reward.stepsIntoNext / rules.stepsPerReward} color={colors.accent} />
      <Text variant="caption" color={colors.textDim}>
        {reward.limitReached
          ? reward.limit === 'daily_limit'
            ? 'Today’s star limit reached. Collecting your stars…'
            : 'No run cycles left. Collecting your stars…'
          : `${formatPoints(reward.stepsIntoNext)} / ${formatPoints(rules.stepsPerReward)} steps to the next star · each star uses one run cycle`}
      </Text>
      {rules.carryStart > 0 ? (
        <Text variant="label" color={colors.textFaint}>
          Includes {formatPoints(rules.carryStart)} steps saved from your last run
        </Text>
      ) : null}
    </Card>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="heading" style={styles.statValue}>
        {value}
      </Text>
      <Text variant="data" color={colors.textFaint}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
  notice: { marginTop: spacing.md },
  rings: { alignItems: 'center', marginVertical: spacing.xl },
  stats: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: spacing.xl },
  stat: { alignItems: 'center', gap: 2 },
  statValue: { fontSize: 26, lineHeight: 32 },
  routeHead: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', marginBottom: spacing.sm },
  meta: { marginTop: spacing.md },
  flags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  pair: { flexDirection: 'row', gap: 10 },
  hint: { fontSize: 11 },
  starCard: { marginTop: spacing.md, gap: spacing.sm },
  starRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  starSide: { alignItems: 'flex-end' },
  starBig: { fontSize: 40, lineHeight: 46, fontWeight: '700', color: colors.accent },
});
