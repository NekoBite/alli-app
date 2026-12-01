import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, Card, ConfirmSheet, Row, Screen, ScreenHeader, Stepper, Text, toast } from '@/components';
import { maxPlantable, plantQuote } from '@/features/garden/orchard/rules';
import { useOrchardStore } from '@/features/garden/orchard/store';
import { useWalletStore } from '@/features/wallet/store';
import { colors, spacing, themed, useTheme } from '@/theme';
import { formatToken } from '@/utils/format';

/** Plant Cherries: N trees at the staff-set price, paid from the USDT balance, locked, sold back for ALLI. */
export default function PlantCherriesScreen() {
  useTheme();
  const router = useRouter();
  const { orchard, refresh, plantCherries, busy } = useOrchardStore();
  const { balanceOf, balances, load } = useWalletStore();
  const [trees, setTrees] = useState(1);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    void refresh();
    if (balances.length === 0) void load();
  }, [refresh, load, balances.length]);

  const cherry = orchard?.cherry;
  const balance = Number(balanceOf('USDT')?.formatted ?? 0);
  const held = (orchard?.groves ?? []).filter((g) => g.tree === 'cherry' && g.status === 'active').reduce((n, g) => n + g.trees, 0);
  const limit = cherry ? maxPlantable(balance, cherry.pricePerTree, cherry.maxTrees, held) : 0;
  const lockEnds = orchard ? new Date(new Date().setMonth(new Date().getMonth() + orchard.lockMonths)) : null;
  // The stepper never offers more than can be planted: a balance that falls simply lowers the count shown.
  const count = limit > 0 ? Math.min(trees, limit) : trees;
  const affordable = count >= 1 && count <= limit;
  const quote = cherry ? plantQuote(count, cherry.pricePerTree, cherry.alliPriceUsdt) : null;

  const plant = async () => {
    try {
      const r = await plantCherries(count);
      setConfirm(false);
      toast(`${r.trees} Cherry tree${r.trees === 1 ? '' : 's'} planted`, 'ok');
      router.replace('/(tabs)/garden');
    } catch (error) {
      setConfirm(false);
      toast((error as Error).message, 'error');
    }
  };

  if (!orchard || !cherry) {
    return (
      <Screen>
        <ScreenHeader eyebrow="Stake to earn" title="Plant Cherries" back />
        <Text variant="body" color={colors.textDim}>Loading…</Text>
      </Screen>
    );
  }

  const footer = !cherry.open ? (
    <Button label="Planting is not open" disabled onPress={() => undefined} />
  ) : affordable ? (
    <Button label={`Plant ${count} · ${formatToken(quote?.usdt ?? 0)} USDT`} onPress={() => setConfirm(true)} />
  ) : (
    <Button label="Top up USDT" onPress={() => router.push('/wallet/receive')} />
  );

  return (
    <Screen footer={footer}>
      <ScreenHeader eyebrow="Stake to earn" title="Plant Cherries" back />
      <Card style={styles.card}>
        <Row label="Price per tree" value={`${formatToken(cherry.pricePerTree)} USDT`} />
        <Row label="Your USDT balance" value={`${formatToken(balance)} USDT`} valueColor={affordable ? colors.text : colors.warn} />
        <View style={styles.stepper}>
          <Text variant="bodyStrong">Trees</Text>
          <Stepper value={count} onChange={setTrees} min={1} max={Math.max(1, limit)} label="Trees" />
        </View>
      </Card>

      <Card style={styles.card}>
        <Text variant="bodyStrong">Before you plant</Text>
        <Text variant="caption" color={colors.textDim}>
          • Rewards vary with sales and are not guaranteed. Nothing is promised, and no yearly return is shown.
        </Text>
        <Text variant="caption" color={colors.textDim}>
          • Your USDT is locked for {orchard.lockMonths} months{lockEnds ? `, until ${lockEnds.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}. There is no way out before then.
        </Text>
        <Text variant="caption" color={colors.textDim}>
          • Selling back pays <Text variant="captionStrong">ALLI, not USDT</Text>:{' '}
          {quote?.alliReturned === null || quote?.alliReturned === undefined
            ? 'the amount is shown once the ALLI price is set.'
            : `${formatToken(quote.alliReturned)} ALLI for these trees, fixed today at ${formatToken(cherry.alliPriceUsdt)} USDT per ALLI, whatever the price does later.`}
        </Text>
      </Card>

      <ConfirmSheet
        visible={confirm}
        title="Plant Cherry trees"
        eyebrow="Garden"
        lines={[
          { label: 'Trees', value: String(count) },
          { label: 'Price per tree', value: `${formatToken(cherry.pricePerTree)} USDT` },
          { label: 'Locked until', value: lockEnds ? lockEnds.toLocaleDateString() : `${orchard.lockMonths} months` },
          { label: 'Sell-back returns', value: quote?.alliReturned == null ? '–' : `${formatToken(quote.alliReturned)} ALLI` },
        ]}
        total={{ label: 'You pay', value: `${formatToken(quote?.usdt ?? 0)} USDT` }}
        note="Fruit amounts vary and are not guaranteed. Your USDT cannot be withdrawn before the lock ends."
        confirmLabel="Plant"
        busy={busy === 'plant'}
        onConfirm={() => void plant()}
        onCancel={() => setConfirm(false)}
      />
    </Screen>
  );
}

const styles = themed(() => ({
  card: { gap: spacing.sm, marginBottom: spacing.md },
  stepper: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
}));
