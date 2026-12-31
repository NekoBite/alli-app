import { useRouter } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, View } from 'react-native';

import { groupByDay } from '@/features/run/ui/RunList';
import { colors, palette, spacing, themed } from '@/theme';
import { formatDistance, formatDuration, formatPoints } from '@/utils/format';

import { Card, Divider, Icon, Text, type IconName } from './ui';
import { toSummary, type SavedWalk } from './walks';

function Figure({ icon, tint, value }: { icon: IconName; tint: string; value: string }) {
  return (
    <View style={styles.figure}>
      <Icon name={icon} size={18} color={tint} />
      <Text variant="captionStrong" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/** Walks under their day. A line opens the walk, where its route plays again. */
export function WalkList({ walks }: { walks: readonly SavedWalk[] }) {
  const router = useRouter();
  return (
    <View style={styles.root}>
      {groupByDay(walks.map(toSummary)).map(({ key, title, runs }) => (
        <View key={key} style={styles.group}>
          <Text variant="label" color={colors.textDim}>
            {title}
          </Text>
          <Card style={styles.card}>
            {runs.map((run, i) => (
              <Fragment key={run.id}>
                {i > 0 ? <Divider /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${formatPoints(run.reward.steps)} steps, ${formatDuration(run.movingSeconds)}, ${formatDistance(run.distanceMetres)} kilometres. Open`}
                  onPress={() => router.push({ pathname: '/walk/[id]', params: { id: run.id } })}
                  style={({ pressed }) => [styles.line, pressed && { opacity: 0.6 }]}
                >
                  <Figure icon="footprints" tint={colors.accent} value={formatPoints(run.reward.steps)} />
                  <Figure icon="time" tint={palette.orange} value={formatDuration(run.movingSeconds)} />
                  <Figure icon="location" tint={palette.leaf} value={`${formatDistance(run.distanceMetres)} km`} />
                  <Icon name="chevronRight" size={18} color={colors.textFaint} />
                </Pressable>
              </Fragment>
            ))}
          </Card>
        </View>
      ))}
    </View>
  );
}

const styles = themed(() => ({
  root: { gap: spacing.lg },
  group: { gap: spacing.sm },
  card: { gap: spacing.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 32 },
  figure: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
}));
