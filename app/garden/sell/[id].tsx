import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button, Card, ConfirmSheet, Row, Screen, ScreenHeader, Text, toast } from '@/components';
import { groveTitle } from '@/features/garden/orchard/rules';
import { useOrchardStore } from '@/features/garden/orchard/store';
import type { SellResult } from '@/features/garden/orchard/types';
import { colors, spacing, themed, useTheme } from '@/theme';
import { formatToken } from '@/utils/format';

/** Sell a grove back after its lock: the ALLI it returns was fixed on planting day, and every fruit is picked with it. */
export default function SellGroveScreen() {
  useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { orchard, refresh, sell, busy } = useOrchardStore();
  const [confirm, setConfirm] = useState(false);
  const [receipt, setReceipt] = useState<SellResult | null>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const grove = orchard?.groves.find((g) => g.id === id);

  const confirmSell = async () => {
    try {
      setReceipt(await sell(String(id)));
      setConfirm(false);
    } catch (error) {
      setConfirm(false);
      toast((error as Error).message, 'error');
    }
  };

  if (receipt) {
    return (
      <Screen footer={<Button label="Back to the Garden" onPress={() => router.replace('/(tabs)/garden')} />}>
        <ScreenHeader eyebrow="Receipt" title="Trees sold back" />
        <Card style={styles.card}>
          <Row label="ALLI returned" value={`${formatToken(receipt.alliReturned)} ALLI`} emphasis />
          <Row label="Fruit picked with the sale" value={`${formatToken(receipt.fruitPicked)} USDT`} />
          <Row label="Your ALLI balance" value={`${formatToken(receipt.alliBalance)} ALLI`} />
          <Text variant="caption" color={colors.textFaint}>
            The ALLI stays in the app until sending ALLI on-chain opens. The tree has been dug up and no longer shares in sales.
          </Text>
        </Card>
      </Screen>
    );
  }

  if (!grove) {
    return (
      <Screen>
        <ScreenHeader eyebrow="Garden" title="Sell trees" back />
        <Text variant="body" color={colors.textDim}>{orchard ? 'That tree is not in your orchard.' : 'Loading…'}</Text>
      </Screen>
    );
  }

  const sellable = grove.status === 'active' && grove.canSell;
  return (
    <Screen footer={<Button label={sellable ? `Sell ${grove.trees === 1 ? 'tree' : `${grove.trees} trees`}` : 'Still locked'} disabled={!sellable} onPress={() => setConfirm(true)} />}>
      <ScreenHeader eyebrow="Garden" title="Sell trees" back />
      <Card style={styles.card}>
        <Text variant="bodyStrong">{groveTitle(grove)}</Text>
        <Row label="You receive" value={`${formatToken(grove.alliReturnedOnSale ?? 0)} ALLI`} emphasis />
        <Row label="Ripe fruit picked with it" value={String(grove.fruit.ripe)} />
        <Row label="Fruit still growing, also picked" value={String(grove.fruit.green)} />
        <Text variant="caption" color={colors.textFaint}>
          Every unpicked fruit is added to your USDT balance with the sale, so you never lose fruit by selling. The ALLI amount was fixed the day this was planted.
        </Text>
      </Card>
      <ConfirmSheet
        visible={confirm}
        title="Sell trees back"
        eyebrow="Garden"
        lines={[
          { label: 'Trees', value: String(grove.trees) },
          { label: 'Fruit picked with the sale', value: `${grove.fruit.ripe + grove.fruit.green}` },
        ]}
        total={{ label: 'You receive', value: `${formatToken(grove.alliReturnedOnSale ?? 0)} ALLI` }}
        note="This cannot be undone. The trees stop sharing in sales from this moment."
        confirmLabel="Sell"
        busy={busy === grove.id}
        onConfirm={() => void confirmSell()}
        onCancel={() => setConfirm(false)}
      />
    </Screen>
  );
}

const styles = themed(() => ({
  card: { gap: spacing.sm },
}));
