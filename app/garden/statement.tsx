import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { Button, Card, EmptyState, ListRow, Screen, ScreenHeader, Text } from '@/components';
import { picksCsv, treeName } from '@/features/garden/orchard/rules';
import { useOrchardStore } from '@/features/garden/orchard/store';
import type { PickRow } from '@/features/garden/orchard/types';
import { orchardApi } from '@/services/api';
import { colors, spacing, themed, useTheme } from '@/theme';
import { formatReward, formatRewardIn } from '@/utils/format';

/** The Statement view: every pick-up, newest first. A CSV downloads in the browser. */
export default function StatementScreen() {
  useTheme();
  // The reward decimals staff set arrive with the Garden view: load it when this page is opened directly.
  const { orchard, refresh } = useOrchardStore();
  useEffect(() => {
    if (!orchard) void refresh();
  }, [orchard, refresh]);
  const [rows, setRows] = useState<PickRow[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string>();

  const more = async (cursor: string) => {
    try {
      const page = await orchardApi.picks(cursor);
      setRows((r) => [...r, ...page.items]);
      setNext(page.nextCursor);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    let live = true;
    orchardApi
      .picks()
      .then((page) => {
        if (!live) return;
        setRows(page.items);
        setNext(page.nextCursor);
        setLoaded(true);
      })
      .catch((e: Error) => {
        if (!live) return;
        setError(e.message);
        setLoaded(true);
      });
    return () => {
      live = false;
    };
  }, []);

  const total = rows.reduce((n, r) => n + r.amount, 0);
  const download = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const url = URL.createObjectURL(new Blob([picksCsv(rows)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'garden-statement.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Screen>
      <ScreenHeader eyebrow="Garden" title="Statement" back />
      {error ? <Text variant="caption" color={colors.danger}>{error}</Text> : null}
      {loaded && rows.length === 0 && !error ? (
        <EmptyState title="Nothing picked yet" body="Every time you pick up your fruit, what it held appears here. The money itself reached your wallet at each sale." glyph="🍒" />
      ) : (
        <>
          <Card style={styles.card}>
            <Text variant="caption" color={colors.textDim}>Picked up, as listed</Text>
            <Text variant="title">{formatReward(total)} USDT</Text>
            <Text variant="caption" color={colors.textFaint}>
              Rewards vary with sales and are not guaranteed. Past picks say nothing about the future.
            </Text>
            {Platform.OS === 'web' ? <Button label="Download CSV" variant="secondary" onPress={download} /> : null}
          </Card>
          {rows.map((r) => (
            <ListRow
              key={r.id}
              title={`${r.pool ? treeName(r.pool) : 'All trees'} · ${r.sales} sale${r.sales === 1 ? '' : 's'}`}
              subtitle={new Date(r.at).toLocaleString()}
              right={`${formatRewardIn(r.amount)} USDT`}
            />
          ))}
          {next ? <Button label="Load more" variant="secondary" onPress={() => void more(next)} /> : null}
        </>
      )}
    </Screen>
  );
}

const styles = themed(() => ({
  card: { gap: spacing.sm, marginBottom: spacing.md },
}));
