import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { BarChart, Card, Divider, EmptyState, ListRow, Row, Screen, ScreenHeader, StatTile, Text } from '@/components';
import { lockLabel, shareLabel } from '@/features/garden/orchard/rules';
import { useOrchardStore } from '@/features/garden/orchard/store';
import type { DividendReport } from '@/features/garden/orchard/types';
import { orchardApi } from '@/services/api';
import { colors, spacing, themed, useTheme } from '@/theme';
import { formatReward, formatToken } from '@/utils/format';

const DAYS = 14;

/**
 * The owner's dividend report: the owner's pool is paid like every pool (straight into the wallet at each sale), but shown
 * as figures, not as a tree. Share, what one membership pays, totals, the last two weeks day by day, and the latest
 * payments.
 */
export default function DividendsScreen() {
  useTheme();
  // The reward decimals staff set arrive with the Garden view: load it when this page is opened directly.
  const { orchard, refresh } = useOrchardStore();
  useEffect(() => {
    if (!orchard) void refresh();
  }, [orchard, refresh]);
  const [report, setReport] = useState<DividendReport | null>(null);
  const [error, setError] = useState<string>();
  const [day, setDay] = useState(DAYS - 1);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    orchardApi
      .dividends('owner')
      .then((r) => live && setReport(r))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, []);

  if (error) {
    return (
      <Screen>
        <ScreenHeader eyebrow="Garden" title="Owner dividends" back />
        <EmptyState title="The report could not load" body={error} />
      </Screen>
    );
  }
  if (!report) {
    return (
      <Screen>
        <ScreenHeader eyebrow="Garden" title="Owner dividends" back />
        <Text variant="body" color={colors.textDim}>
          Loading…
        </Text>
      </Screen>
    );
  }

  const days = report.series.slice(-DAYS);
  const picked = days[Math.min(day, days.length - 1)];
  const t = report.totals;

  return (
    <Screen>
      <ScreenHeader eyebrow="Garden" title="Owner dividends" back />

      <View style={styles.tiles}>
        <StatTile label="Today" value={formatReward(t.today)} unit="USDT" color={colors.ok} style={styles.tile} />
        <StatTile label="Last 7 days" value={formatReward(t.last7Days)} unit="USDT" style={styles.tile} />
      </View>
      <View style={styles.tiles}>
        <StatTile label="Last 30 days" value={formatReward(t.last30Days)} unit="USDT" style={styles.tile} />
        <StatTile label="All time" value={formatReward(t.allTime)} unit="USDT" style={styles.tile} />
      </View>

      <Card style={styles.card}>
        <Text variant="bodyStrong">Your share</Text>
        <Row label="Seeds held" value={`${report.seeds.toLocaleString('en-US')} of ${report.capSeeds.toLocaleString('en-US')}`} />
        <Row label="Share of the owner's pool" value={shareLabel(report.share)} />
        <Row label="The pool gets from each sale" value={`${report.pctOfSale} % · ${formatToken(report.perMembership)} USDT per membership`} />
        <Row label="You get per membership sale" value={`${formatReward(report.myPerMembership)} USDT`} valueColor={colors.ok} />
        <Row label="Sales paid" value={t.sales.toLocaleString('en-US')} />
        <Row label="Average per sale" value={`${formatReward(t.averagePerSale)} USDT`} />
        <Text variant="caption" color={colors.textFaint}>
          Paid into your USDT wallet at every ALLI APP sale. It depends on sales and is not guaranteed.
        </Text>
      </Card>

      <Card style={styles.card}>
        <Text variant="bodyStrong">The last {DAYS} days</Text>
        <Text variant="caption" color={colors.textDim}>
          {picked ? `${new Date(`${picked.day}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: ${formatReward(picked.amount)} USDT from ${picked.sales} sale${picked.sales === 1 ? '' : 's'}` : ''}
        </Text>
        <Divider />
        <BarChart
          bars={days.map((d) => ({ key: d.day, label: String(Number(d.day.slice(-2))), value: d.amount }))}
          selected={Math.min(day, days.length - 1)}
          onSelect={setDay}
          format={(v) => (v >= 100 ? String(Math.round(v)) : v.toFixed(2))}
          unit="USDT"
        />
      </Card>

      <Card style={styles.card}>
        <Text variant="bodyStrong">Latest payments</Text>
        {report.latest.length === 0 ? (
          <Text variant="caption" color={colors.textDim}>
            No sale has paid this pool yet.
          </Text>
        ) : (
          report.latest.map((l) => <ListRow key={l.id} title={`+${formatReward(l.amount)} USDT`} subtitle={new Date(l.at).toLocaleString()} />)
        )}
      </Card>

      {report.stakes.length > 0 ? (
        <Card style={styles.card}>
          <Text variant="bodyStrong">Holdings</Text>
          {report.stakes.map((s) => (
            <Row
              key={s.id}
              label={`${s.seeds.toLocaleString('en-US')} seeds${s.status === 'pending_approval' ? ' · waiting for approval' : ''}`}
              value={s.status === 'active' ? lockLabel(s.lockUntil, now) || '–' : '–'}
            />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = themed(() => ({
  tiles: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  tile: { flex: 1 },
  card: { gap: spacing.sm, marginBottom: spacing.md },
}));
