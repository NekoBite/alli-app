import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, Card, ConfirmSheet, Row, Screen, ScreenHeader, Stepper, Text, toast } from '@/components';
import { groveTitle, shareLabel } from '@/features/garden/orchard/rules';
import { useOrchardStore } from '@/features/garden/orchard/store';
import type { UnstakeResult } from '@/features/garden/orchard/types';
import { colors, spacing, themed, useTheme } from '@/theme';
import { formatToken } from '@/utils/format';

/** After the lock: take any number of seeds out of a stake. What they return goes to the in-app balance; the share falls. */
export default function UnstakeScreen() {
  useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { orchard, refresh, unstake, busy } = useOrchardStore();
  const [seeds, setSeeds] = useState(1);
  const [confirm, setConfirm] = useState(false);
  const [receipt, setReceipt] = useState<UnstakeResult | null>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const grove = orchard?.groves.find((g) => g.id === id);
  const pool = grove ? orchard?.pools.find((p) => p.pool === grove.pool) : undefined;

  if (receipt) {
    return (
      <Screen footer={<Button label="Back to the Garden" onPress={() => router.replace('/(tabs)/garden')} />}>
        <ScreenHeader eyebrow="Receipt" title="Trees taken out" />
        <Card style={styles.card}>
          <Row label="You received" value={`${formatToken(receipt.returned)} ${receipt.returnCurrency}`} emphasis />
          <Row label="Your ALLI APP balance" value={`${formatToken(receipt.balance)} ${receipt.returnCurrency}`} />
          <Row label="Trees left in this planting" value={String(receipt.seedsLeft)} />
          <Text variant="caption" color={colors.textFaint}>
            Your share of the pool fell with the trees, and the room is open for anyone to stake.
          </Text>
        </Card>
      </Screen>
    );
  }

  if (!grove || !pool) {
    return (
      <Screen>
        <ScreenHeader eyebrow="Garden" title="Take trees out" back />
        <Text variant="body" color={colors.textDim}>
          {orchard ? 'That stake is not in your Garden.' : 'Loading…'}
        </Text>
      </Screen>
    );
  }

  const count = Math.min(seeds, grove.seeds);
  const receive = `${formatToken(grove.returned ? (grove.returned * count) / grove.seeds : 0)} ${grove.returnCurrency}`;
  const shareAfter = pool.capSeeds ? (pool.mySeeds - count) / pool.capSeeds : 0;

  const go = async () => {
    try {
      setReceipt(await unstake(grove.id, count === grove.seeds ? undefined : count));
      setConfirm(false);
    } catch (e) {
      setConfirm(false);
      toast((e as Error).message, 'error');
    }
  };

  return (
    <Screen footer={<Button label={grove.canUnstake ? `Take out ${count} tree${count === 1 ? '' : 's'}` : 'Still locked'} disabled={!grove.canUnstake} onPress={() => setConfirm(true)} />}>
      <ScreenHeader eyebrow="Garden" title="Take trees out" back />
      <Card style={styles.card}>
        <Text variant="bodyStrong">{groveTitle(grove)}</Text>
        <View style={styles.stepper}>
          <Text variant="bodyStrong">Trees to take out</Text>
          <Stepper value={count} onChange={setSeeds} min={1} max={grove.seeds} label="Trees" typed />
        </View>
        <Row label="You receive" value={receive} emphasis />
        <Row label="Your share of the pool after" value={shareLabel(shareAfter)} />
        <Text variant="caption" color={colors.textFaint}>
          It goes to your ALLI APP balance. Fruit already paid stays yours, and you can still pick it up.
        </Text>
      </Card>
      <ConfirmSheet
        visible={confirm}
        title="Take trees out"
        eyebrow="Garden"
        lines={[
          { label: 'Trees', value: String(count) },
          { label: 'Share after', value: shareLabel(shareAfter) },
        ]}
        total={{ label: 'You receive', value: receive }}
        note="These trees stop sharing in sales from this moment."
        confirmLabel="Take out"
        busy={busy === grove.id}
        onConfirm={() => void go()}
        onCancel={() => setConfirm(false)}
      />
    </Screen>
  );
}

const styles = themed(() => ({
  card: { gap: spacing.sm },
  stepper: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: spacing.sm },
}));
