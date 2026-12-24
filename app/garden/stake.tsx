import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, Button, Card, ConfirmSheet, Row, Screen, ScreenHeader, Stepper, Text, toast } from '@/components';
import { maxSeeds, POOL_ORDER, shareLabel, stakeBlock, stakeQuote, poolWho, seedShortfall, TREES } from '@/features/garden/orchard/rules';
import { useOrchardStore } from '@/features/garden/orchard/store';
import { colors, spacing, themed, useTheme } from '@/theme';
import { formatToken } from '@/utils/format';

/** Stake into a pool in whole seeds, with ALLI or USDT from the in-app balance, whichever staff set for the pool. */
export default function StakeScreen() {
  useTheme();
  const router = useRouter();
  const { pool: param } = useLocalSearchParams<{ pool?: string }>();
  const key = POOL_ORDER.find((p) => p === param) ?? 'public';
  const { orchard, refresh, stake, busy } = useOrchardStore();
  const [seeds, setSeeds] = useState(1);
  const [confirm, setConfirm] = useState(false);
  const [needMore, setNeedMore] = useState(false);

  // On every visit, not just the first: a member who leaves to top up comes back to the new balance.
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const pool = orchard?.pools.find((p) => p.pool === key);
  if (!orchard || !pool) {
    return (
      <Screen>
        <ScreenHeader eyebrow="Garden" title="Stake" back />
        <Text variant="body" color={colors.textDim}>
          Loading…
        </Text>
      </Screen>
    );
  }

  const usdt = pool.currency === 'USDT';
  const balance = usdt ? orchard.usdtBalance : orchard.alliBalance;
  const limit = maxSeeds(balance, pool);
  // Any number the pool has room for can be chosen; when the balance is short, the page says by how much.
  const count = Math.max(1, Math.min(seeds, pool.room));
  const enough = count <= limit;
  const trees = `${count.toLocaleString('en-US')} tree${count === 1 ? '' : 's'}`;
  const quote = stakeQuote(pool, count);
  const block = stakeBlock(pool, orchard.activeMember);
  const lockEnds = new Date(new Date().setMonth(new Date().getMonth() + orchard.lockMonths));
  const tree = TREES[key];
  const gap = seedShortfall(balance, pool, count);
  const back = pool.returnPerSeed === null ? null : `${formatToken(pool.returnPerSeed * count)} ${pool.returnCurrency}`;
  const oneBack = pool.returnPerSeed === null ? pool.returnCurrency : `${formatToken(pool.returnPerSeed)} ${pool.returnCurrency}`;

  const go = async () => {
    try {
      await stake(pool, count);
      setConfirm(false);
      toast(`${count.toLocaleString('en-US')} ${tree.tree} tree${count === 1 ? '' : 's'} planted`, 'ok');
      router.replace('/(tabs)/garden');
    } catch (e) {
      setConfirm(false);
      toast((e as Error).message, 'error');
    }
  };

  // A top-up can arrive while this page is open, so a short balance is read again before the member is told so.
  const tryStake = async () => {
    if (!enough) {
      await refresh();
      const now = useOrchardStore.getState().orchard;
      const p = now?.pools.find((x) => x.pool === key);
      if (!now || !p || count > maxSeeds(p.currency === 'USDT' ? now.usdtBalance : now.alliBalance, p)) return setNeedMore(true);
    }
    setConfirm(true);
  };

  const footer = block ? (
    <Button label={block} disabled onPress={() => undefined} />
  ) : (
    // Anyone may try: the button is the same, and the answer tells them what the trees take.
    <Button label={`Stake ${trees} · ${formatToken(quote.cost)} ${pool.currency}`} onPress={() => void tryStake()} />
  );

  return (
    <Screen footer={footer}>
      <ScreenHeader eyebrow={`${tree.icon} ${tree.tree} · ${poolWho(pool)}`} title={usdt ? 'Buy seeds' : 'Stake ALLI'} back />
      <Card style={styles.card}>
        <Row label="One tree" value={`${formatToken(pool.seedSize)} ${pool.currency}`} />
        <Row label={`Your ${pool.currency} balance in ALLI APP`} value={`${formatToken(balance)} ${pool.currency}`} valueColor={enough ? colors.text : colors.warn} />
        <Row label="Room in this pool" value={`${pool.room.toLocaleString('en-US')} trees`} />
        <View style={styles.stepper}>
          <Text variant="bodyStrong">Trees</Text>
          <Stepper value={count} onChange={setSeeds} min={1} max={Math.max(1, pool.room)} label="Trees" typed />
        </View>
      </Card>

      {!enough && !block ? (
        <Card style={styles.card}>
          <Text variant="bodyStrong" color={colors.warn}>
            {count === 1 ? 'One tree takes' : `${trees} take`} {formatToken(gap.need)} {pool.currency}
          </Text>
          <Text variant="caption" color={colors.textDim}>
            You have {formatToken(balance)} {pool.currency} in ALLI APP, so you need {formatToken(gap.short)} more. {usdt ? 'USDT in another wallet or on an exchange does not count until you deposit it here.' : 'Deposit ALLI, then stake.'} It is locked for {orchard.lockMonths} months, then each tree comes out as {oneBack}.
          </Text>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <Row label="Your share after this" value={shareLabel(quote.share)} />
        {back ? <Row label="You take out after the lock" value={back} /> : null}
        <Row label="You get per membership sale" value={`${formatToken(quote.perMembership)} USDT`} />
        <Text variant="caption" color={colors.textDim}>
          • Paid into your USDT wallet.
        </Text>
        <Text variant="caption" color={colors.textDim}>
          • Locked for {orchard.lockMonths} months, until {lockEnds.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}.
        </Text>
        {!usdt ? (
          <Text variant="caption" color={colors.textFaint}>
            Need more ALLI? Buy it on an exchange and deposit it to your ALLI APP wallet.
          </Text>
        ) : null}
      </Card>

      <BottomSheet
        visible={needMore}
        title={`You need ${formatToken(gap.need)} ${pool.currency} for ${count === 1 ? 'a tree' : trees}`}
        onClose={() => setNeedMore(false)}
        actions={
          <Button
            label={usdt ? 'Top up USDT' : 'Deposit ALLI'}
            onPress={() => {
              setNeedMore(false);
              router.push(usdt ? '/wallet/receive' : '/wallet');
            }}
          />
        }
      >
        <Text variant="body" color={colors.textDim}>
          {`One tree is ${formatToken(pool.seedSize)} ${pool.currency} and is locked for ${orchard.lockMonths} months. You have ${formatToken(balance)} ${pool.currency} in ALLI APP, ${formatToken(gap.short)} short. ${usdt ? 'USDT in another wallet or on an exchange does not count until you deposit it here.' : 'Add it to your ALLI APP wallet, then stake.'}`}
        </Text>
      </BottomSheet>

      <ConfirmSheet
        visible={confirm}
        title={usdt ? 'Buy seeds' : 'Stake ALLI'}
        eyebrow="Garden"
        lines={[
          { label: 'Tree', value: `${tree.icon} ${tree.tree}` },
          { label: 'Trees', value: count.toLocaleString('en-US') },
          { label: 'Your share after this', value: shareLabel(quote.share) },
          { label: 'Locked until', value: lockEnds.toLocaleDateString() },
          ...(back ? [{ label: 'Then you take out', value: back }] : []),
        ]}
        total={{ label: usdt ? 'You pay' : 'You stake', value: `${formatToken(quote.cost)} ${pool.currency}` }}
        note="Shares depend on sales and are not guaranteed. Nothing can be taken out before the lock ends."
        confirmLabel={usdt ? 'Buy' : 'Stake'}
        busy={busy === 'stake'}
        onConfirm={() => void go()}
        onCancel={() => setConfirm(false)}
      />
    </Screen>
  );
}

const styles = themed(() => ({
  card: { gap: spacing.sm, marginBottom: spacing.md },
  stepper: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
}));


