import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, PermissionsAndroid, Platform, View } from 'react-native';

import { RunnerStrip } from '@/features/landing/RunnerStrip';
import { GOAL_RULES, weekGoals } from '@/features/run/goals';
import { primeStepCounter } from '@/features/run/pedometer';
import { DAILY_STEP_GOAL } from '@/features/run/stepGoal';
import { ActivityRings } from '@/features/run/ui/ActivityRings';
import { RouteMap } from '@/features/run/ui/RouteMap';
import { useRunSession } from '@/features/run/useRunSession';
import { colors, spacing, themed, useTheme } from '@/theme';
import { showAlert } from '@/utils/alert';
import { goBack } from '@/utils/back';
import { formatDistance, formatDuration, formatPace } from '@/utils/format';
import { dayKey } from '@/utils/time';

import { useHistory, useWalkStore } from '../src/store';
import { Button, Pill, Screen, StatTile, Text } from '../src/ui';
import { stepsOn, toSummary } from '../src/walks';

/** Without it the recording still runs, but Android 13+ hides the notice that says so. */
async function askToShowRecordingNotice() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
  await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(() => undefined);
}

export default function RecordScreen() {
  useTheme();
  const router = useRouter();
  const session = useRunSession();
  const walks = useWalkStore((s) => s.walks);
  const save = useWalkStore((s) => s.save);
  const all = useHistory();
  const [busy, setBusy] = useState(false);

  const live = session.status === 'running';
  // Without this walk, which is in the list from the moment it is saved.
  const earlier = walks.filter((w) => w.id !== session.id);
  // The day's count has this walk's steps in it. The other sum is for a phone that only counts while recording.
  const steps = Math.max(stepsOn(all, dayKey()), stepsOn(earlier, dayKey()) + session.steps);
  const minutes = ((weekGoals(earlier.map(toSummary)).find((d) => d.isToday)?.movingSeconds ?? 0) + session.movingSeconds) / 60;

  const closed = Number(steps >= DAILY_STEP_GOAL) + Number(minutes >= GOAL_RULES.activeMinutesGoal);
  const wasClosed = useRef(closed);
  useEffect(() => {
    if (closed > wasClosed.current) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    wasClosed.current = closed;
  }, [closed]);

  // The phone's back button would leave a walk that goes on recording. Finish and Discard are the ways out.
  const underway = session.status !== 'idle';
  useEffect(() => {
    if (!underway) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => listener.remove();
  }, [underway]);

  const start = async () => {
    // First, before anything is awaited: a browser asks for motion access only from a tap.
    const motion = primeStepCounter();
    setBusy(true);
    await motion;
    await askToShowRecordingNotice();
    await session.start();
    setBusy(false);
  };

  const finish = async () => {
    setBusy(true);
    const final = await session.finish();
    if (final.steps === 0 && final.distanceMetres < 10) {
      session.reset();
      goBack(router);
      showAlert('Nothing to save', 'No steps or distance were recorded.');
      return;
    }
    try {
      const walk = await save({
        id: final.id,
        startedAt: final.startedAt,
        endedAt: Date.now(),
        track: final.track,
        distanceMetres: final.distanceMetres,
        movingSeconds: final.movingSeconds,
        steps: final.steps,
      });
      router.replace({ pathname: '/walk/[id]', params: { id: walk.id, done: '1' } });
    } catch {
      setBusy(false);
      showAlert('Could not save this walk', 'The phone may be out of storage. Free some space, then tap Finish again.');
    }
  };

  const discard = () =>
    showAlert('Discard this walk?', 'It will not be saved.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          session.reset();
          goBack(router);
        },
      },
    ]);

  const footer =
    session.status === 'idle' ? (
      <View style={styles.pair}>
        <Button label="Back" variant="secondary" onPress={() => goBack(router)} style={styles.flex} />
        <Button label="Start" loading={busy} onPress={() => void start()} style={styles.flex} />
      </View>
    ) : (
      <View style={styles.pair}>
        {session.status === 'finished' ? null : live ? (
          <Button label="Pause" variant="secondary" onPress={session.pause} style={styles.flex} />
        ) : (
          <Button label="Resume" variant="secondary" onPress={() => void session.resume()} style={styles.flex} />
        )}
        <Button label="Finish" loading={busy} onPress={() => void finish()} style={styles.flex} />
      </View>
    );

  return (
    <Screen footer={footer}>
      <View style={styles.top}>
        {session.status === 'idle' ? (
          <Text variant="heading">Ready when you are</Text>
        ) : (
          <>
            <Pill
              kind="status"
              color={session.track.length > 0 ? colors.ok : colors.warn}
              label={session.permission === 'denied' ? 'Steps only' : session.track.length > 0 ? 'Recording your route' : 'Finding your location'}
            />
            <Pill label={live ? 'Recording' : 'Paused'} color={live ? colors.primary : colors.warn} filled={live} />
          </>
        )}
      </View>
      <RunnerStrip running={live} />
      <View style={styles.rings}>
        <ActivityRings steps={steps} stepGoal={DAILY_STEP_GOAL} activeMinutes={minutes} minuteGoal={GOAL_RULES.activeMinutesGoal} />
      </View>
      <View style={styles.stats}>
        <StatTile label="km" value={formatDistance(session.distanceMetres)} />
        <StatTile label="time" value={formatDuration(session.elapsedSeconds)} />
        <StatTile label="pace /km" value={formatPace(session.speedMps)} />
      </View>
      {session.status === 'idle' ? null : <RouteMap track={session.track} height={140} />}
      <View style={styles.notes}>
        {session.resumedFromDraft && session.status === 'paused' ? (
          <Text variant="caption" color={colors.textDim}>
            This walk was not finished last time. Resume it, or finish it now.
          </Text>
        ) : null}
        {live && session.permission === 'denied' ? (
          <Text variant="caption" color={colors.textDim}>
            Location is off, so there is no route or distance, and steps may be missed while the screen is off. You can allow it in Settings.
          </Text>
        ) : null}
        {session.pedometer === 'unavailable' ? (
          <Text variant="caption" color={colors.warn}>
            Steps are not being counted. Allow physical activity in Settings; some phones have no step sensor.
          </Text>
        ) : null}
        {session.status === 'paused' ? <Button label="Discard this walk" variant="ghost" onPress={discard} /> : null}
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: 10 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32, marginTop: spacing.sm },
  rings: { alignItems: 'center', marginVertical: spacing.xl },
  stats: { flexDirection: 'row', gap: spacing.sm, marginBottom: 14 },
  notes: { gap: spacing.sm, marginTop: spacing.md },
}));
