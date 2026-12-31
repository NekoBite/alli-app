import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { averageSpeed } from '@/features/run/geo';
import type { RoutePoint } from '@/features/run/route';
import { DAILY_STEP_GOAL } from '@/features/run/stepGoal';
import { RingBurst } from '@/features/run/ui/RingBurst';
import { RouteReplay } from '@/features/run/ui/RouteReplay';
import { StreakCard } from '@/features/run/ui/StreakCard';
import { useCountUp } from '@/features/run/ui/useCountUp';
import { colors, fonts, spacing, themed, useTheme } from '@/theme';
import { showAlert } from '@/utils/alert';
import { goBack } from '@/utils/back';
import { formatDistance, formatDuration, formatPace, formatPoints } from '@/utils/format';
import { dayKey } from '@/utils/time';

import { flameDays, FLAME_STEPS } from '../../src/steps';
import { loadRoute, useHistory, useWalkStore } from '../../src/store';
import { Button, Card, EmptyState, Screen, ScreenHeader, StatTile, Text } from '../../src/ui';
import { stepsOn } from '../../src/walks';

const DATE = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric' });

/** One walk: straight after Finish (`done`), or opened from the list. */
export default function WalkScreen() {
  useTheme();
  const router = useRouter();
  const { id, done } = useLocalSearchParams<{ id: string; done?: string }>();
  const walks = useWalkStore((s) => s.walks);
  const remove = useWalkStore((s) => s.remove);
  const all = useHistory();
  const walk = walks.find((w) => w.id === id);
  const [route, setRoute] = useState<RoutePoint[]>([]);
  useEffect(() => {
    let open = true;
    void loadRoute(id).then((r) => open && setRoute(r));
    return () => {
      open = false;
    };
  }, [id]);
  const steps = useCountUp(walk?.steps ?? 0);

  const fresh = done === '1';
  const leave = () => (fresh ? router.replace('/(tabs)') : goBack(router));
  if (!walk) {
    return (
      <Screen>
        <ScreenHeader title="Walk" back={leave} />
        <EmptyState icon="run" title="Walk not found" body="It is no longer on this phone." actionLabel="Back" onAction={leave} />
      </Screen>
    );
  }

  const today = stepsOn(all, dayKey());
  const reachedNow = fresh && today >= DAILY_STEP_GOAL && today - walk.steps < DAILY_STEP_GOAL;
  const confirmDelete = () =>
    showAlert('Delete this walk?', 'It is removed from this phone and cannot be brought back.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          leave();
          void remove(walk.id);
        },
      },
    ]);

  return (
    <Screen
      footer={fresh ? <Button label="Done" onPress={leave} /> : <Button label="Delete this walk" variant="danger" onPress={confirmDelete} />}
    >
      <ScreenHeader eyebrow={fresh ? undefined : DATE.format(new Date(walk.startedAt))} title={fresh ? 'Nice walk' : 'Walk'} back={leave} />
      <Card tone="hero" style={styles.hero}>
        {reachedNow ? (
          <View style={styles.burst} pointerEvents="none">
            <View style={styles.burstBox}>
              <RingBurst size={160} from={44} />
            </View>
          </View>
        ) : null}
        <Text style={styles.big} center>
          {formatPoints(steps)}
        </Text>
        <Text variant="captionStrong" color={colors.accent} center>
          {reachedNow ? 'steps, and today’s goal is done' : 'steps'}
        </Text>
      </Card>
      <RouteReplay track={route} />
      <View style={styles.stats}>
        <StatTile label="Distance" value={`${formatDistance(walk.distanceMetres)} km`} />
        <StatTile label="Moving" value={formatDuration(walk.movingSeconds)} />
        <StatTile label="Pace" value={formatPace(averageSpeed(walk.distanceMetres, walk.movingSeconds))} />
      </View>
      {fresh ? <StreakCard days={flameDays(all)} start={`Walk ${FLAME_STEPS.toLocaleString('en')} steps today to start your streak.`} /> : null}
    </Screen>
  );
}

const styles = themed(() => ({
  hero: { alignItems: 'center', paddingVertical: spacing.xl, marginBottom: 14, overflow: 'hidden' },
  burst: { position: 'absolute', top: -20, left: 0, right: 0, alignItems: 'center' },
  burstBox: { width: 160, height: 160 },
  big: { fontFamily: fonts.bold, fontSize: 60, lineHeight: 72, color: colors.text, letterSpacing: -1.2 },
  stats: { flexDirection: 'row', gap: spacing.sm, marginBottom: 14 },
}));
