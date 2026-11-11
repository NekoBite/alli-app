import { Fragment } from 'react';
import { View } from 'react-native';

import { Card, Divider, Icon, Text, type IconName } from '@/components';
import { colors, palette, spacing, themed } from '@/theme';
import { formatDistance, formatDuration, formatPoints, formatStars } from '@/utils/format';
import { dayKey } from '@/utils/time';
import type { RunSummary } from '../types';

const DATE = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });

function Metric({ icon, tint, value }: { icon: IconName; tint: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Icon name={icon} size={18} color={tint} />
      <Text variant="captionStrong" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/** Runs under the local day they started on, in the order given; today's group is titled "Today". */
export function groupByDay(runs: readonly RunSummary[], now: number = Date.now()) {
  const groups = new Map<string, RunSummary[]>();
  for (const run of runs) {
    const key = dayKey(new Date(run.startedAt));
    groups.set(key, [...(groups.get(key) ?? []), run]);
  }
  const today = dayKey(new Date(now));
  return [...groups.entries()].map(([key, list]) => ({
    key,
    title: key === today ? 'Today' : DATE.format(new Date(list[0]!.startedAt)),
    runs: list,
  }));
}

/**
 * The kit's History list: runs grouped under their day, each a line of four figures. The kit's
 * third column is calories; ALLI does not estimate them, so it shows the stars the run earned.
 */
export function RunList({ runs }: { runs: readonly RunSummary[] }) {
  return (
    <View style={styles.root}>
      {groupByDay(runs).map(({ key, title, runs: list }) => (
        <View key={key} style={styles.group}>
          <Text variant="label" color={colors.textDim}>
            {title}
          </Text>
          <Card style={styles.card}>
            {list.map((run, i) => (
              <Fragment key={run.id}>
                {i > 0 ? <Divider /> : null}
                <View
                  style={styles.line}
                  accessibilityLabel={`${formatPoints(run.reward.steps)} steps, ${formatDuration(run.movingSeconds)}, ${formatStars(run.reward.stars)} stars, ${formatDistance(run.distanceMetres)} kilometres`}
                >
                  <Metric icon="footprints" tint={colors.accent} value={formatPoints(run.reward.steps)} />
                  <Metric icon="time" tint={palette.orange} value={formatDuration(run.movingSeconds)} />
                  <Metric icon="star" tint={palette.amber} value={formatStars(run.reward.stars)} />
                  <Metric icon="location" tint={palette.leaf} value={formatDistance(run.distanceMetres)} />
                </View>
                {run.reward.eligibleSteps === 0 ? (
                  <Text variant="label" color={colors.warn}>
                    Not counted{run.reward.flags.length ? ` · ${run.reward.flags.join(' · ')}` : ''}
                  </Text>
                ) : null}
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
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  metric: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
}));
