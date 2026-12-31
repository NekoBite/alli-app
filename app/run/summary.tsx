import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import {
  Button,
  Card,
  Confetti,
  EmptyState,
  KeyValueCard,
  Pill,
  Screen,
  ScreenHeader,
  ShoeMedal,
  StatTile,
  Text,
} from '@/components';
import { isAllirun } from '@/config/env';
import { averageSpeed } from '@/features/run/geo';
import { explainFlag } from '@/features/run/rewards';
import { explainEnd } from '@/features/run/stepRewards';
import { trackOf } from '@/features/run/lastTrack';
import { useRunStore } from '@/features/run/store';
import { RouteReplay } from '@/features/run/ui/RouteReplay';
import { useCountUp } from '@/features/run/ui/useCountUp';
import { colors, fonts, spacing, themed, useTheme } from '@/theme';
import { formatDistance, formatDuration, formatPace, formatPoints, formatStars } from '@/utils/format';

/** 2.4 Run summary — the reward is only final once the server confirms the track. */
export default function RunSummaryScreen() {
  useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const run = useRunStore((state) => state.history.find((item) => item.id === id));
  const shoeTier = useRunStore((state) => state.profile.shoeTier);
  const steps = useCountUp(run?.reward.eligibleSteps ?? 0);
  const toToday = () => router.replace('/(tabs)');

  if (!run) {
    return (
      <Screen>
        <ScreenHeader title="Run summary" back={toToday} />
        <EmptyState
          title="Run not found"
          body="This run is no longer in your history."
          actionLabel="Back to Today"
          onAction={toToday}
        />
      </Screen>
    );
  }

  const { reward } = run;
  const paid = run.stepReward;
  const endNote = paid ? explainEnd(paid.endReason) : null;
  const ended = new Date(run.endedAt ?? run.startedAt);
  const time = `${String(ended.getHours()).padStart(2, '0')}:${String(ended.getMinutes()).padStart(2, '0')}`;

  return (
    <Screen
      footer={
        <View style={styles.pair}>
          {isAllirun && !paid ? null : (
            <Button
              label={isAllirun ? 'Swap stars' : 'Exchange stars'}
              variant="secondary"
              onPress={() => router.replace('/run/stars')}
              style={styles.flex}
            />
          )}
          <Button label="Done" onPress={toToday} style={styles.flex} />
        </View>
      }
    >
      <ScreenHeader eyebrow={`Today · ${time}`} title="Run complete" back={() => router.replace('/(tabs)/run')} />

      <Card tone="hero" style={styles.hero}>
        {reward.questPaid ? <Confetti /> : null}
        {reward.questPaid ? <ShoeMedal tier={shoeTier} size={72} /> : null}
        <Text variant="label" color={colors.accent} center>
          {reward.questPaid ? 'Stars awarded' : 'Steps counted'}
        </Text>
        <Text style={styles.big} center>
          {reward.questPaid ? `+${formatStars(reward.stars)} ★` : formatPoints(steps)}
        </Text>
        <Pill
          label={paid ? `${paid.rewards} run cycle${paid.rewards === 1 ? '' : 's'} used` : isAllirun ? 'Run cycle used' : run.confirmed ? 'Server confirmed' : 'Awaiting server'}
          color={isAllirun || run.confirmed ? colors.ok : colors.warn}
          style={styles.badge}
        />
      </Card>

      <RouteReplay track={trackOf(run.id)} />

      <View style={styles.stats}>
        <StatTile label="Distance" value={`${formatDistance(run.distanceMetres)} km`} />
        <StatTile label="Moving" value={formatDuration(run.movingSeconds)} />
        <StatTile label="Pace" value={formatPace(averageSpeed(run.distanceMetres, run.movingSeconds))} />
      </View>

      {paid ? (
        <KeyValueCard
          title="This run"
          lines={[
            { label: 'Steps counted', value: formatPoints(paid.stepsCredited) },
            ...(paid.carryStart > 0 ? [{ label: 'Saved from your last run', value: `+${formatPoints(paid.carryStart)} steps` }] : []),
            { label: `Stars (1 per ${formatPoints(paid.stepsPerReward)} steps)`, value: `${paid.rewards} × ${paid.rewards ? formatStars(paid.stars / paid.rewards) : '0'} ★` },
            { label: 'Run cycles used', value: String(paid.rewards) },
            { label: 'Saved for your next run', value: `${formatPoints(paid.carry)} steps` },
            { label: 'Run cycles left', value: String(paid.runCycles) },
          ]}
          total={{ label: 'Stars collected', value: `${formatStars(paid.stars)} ★` }}
        />
      ) : isAllirun ? (
        <KeyValueCard
          title="This run"
          lines={[
            { label: 'Steps counted', value: formatPoints(run.steps ?? 0) },
            { label: 'Steps today', value: `${formatPoints(reward.stepsToday)} / ${formatPoints(reward.questGoal)}` },
            { label: 'Stars for runs', value: 'Coming soon' },
          ]}
        />
      ) : (
      <KeyValueCard
        title="How this was calculated"
        lines={[
          { label: 'Steps that counted', value: formatPoints(reward.eligibleSteps) },
          { label: 'Distance (GPS, not paid)', value: `${formatDistance(reward.distanceMetres)} km` },
          { label: 'Steps today', value: `${formatPoints(reward.stepsToday)} / ${formatPoints(reward.questGoal)}` },
          { label: 'Quest reward', value: `${formatStars(reward.baseStars)} ★` },
          { label: 'Shoe multiplier', value: `×${reward.shoeMultiplier.toFixed(1)}` },
        ]}
        total={{ label: 'Stars awarded', value: `${formatStars(reward.stars)} ★` }}
      />
      )}

      {endNote ? (
        <Text variant="caption" color={colors.warn} style={styles.notes}>
          {endNote}
        </Text>
      ) : null}
      {reward.flags.length > 0 ? (
        <View style={styles.notes}>
          {reward.flags.map((flag) => (
            <Text key={flag} variant="caption" color={colors.warn}>
              {explainFlag(flag)}
            </Text>
          ))}
        </View>
      ) : null}
      {!paid && !reward.questPaid && !reward.questCompleted ? (
        <Text variant="caption" color={colors.textDim} style={styles.notes}>
          {formatPoints(Math.max(0, reward.questGoal - reward.stepsToday))} steps left
          before today’s quest pays.
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  hero: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl, marginBottom: 14, overflow: 'hidden' },
  big: { fontFamily: fonts.bold, fontSize: 60, lineHeight: 72, color: colors.text, letterSpacing: -1.2 },
  badge: { alignSelf: 'center' },
  stats: { flexDirection: 'row', gap: spacing.sm, marginBottom: 14 },
  notes: { gap: spacing.xs, marginTop: spacing.md },
  pair: { flexDirection: 'row', gap: 10 },
}));
