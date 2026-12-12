import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, Button, Card, ConfirmSheet, Row, Screen, ScreenHeader, Stepper, Text, toast } from '@/components';
import { maxSeeds, shareLabel, stakeBlock, stakeQuote, poolWho, seedShortfall, TREES } from '@/features/garden/orchard/rules';
import { useOrchardStore } from '@/features/garden/orchard/store';
import { colors, spacing, themed, useTheme } from '@/theme';
import { formatToken } from '@/utils/format';

/** Stake into a pool: ALLI from the in-app balance (members, public), or USDT for the USDT tree, in whole seeds. */
export default function StakeScreen() {
  useTheme();
  const router = useRouter();
  const { pool: param } = useLocalSearchParams<{ pool?: string }>();
  const key = (['members', 'public', 'owner', 'usdt'].includes(String(param)) ? param : 'public') as 'members' | 'public' | 'owner' | 'usdt';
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
  const count = limit > 0 ? Math.min(seeds, limit) : seeds;
  const quote = stakeQuote(pool, count);
  const block = stakeBlock(pool, orchard.activeMember);
  const lockEnds = new Date(new Date().setMonth(new Date().getMonth() + orchard.lockMonths));
  const alliBack = usdt && orchard.alliPriceUsdt > 0 ? quote.cost / orchard.alliPriceUsdt : quote.cost;
  const tree = TREES[key];
  const gap = seedShortfall(balance, pool);

  const go = async () => {
    try {
      await stake(key, count);
      setConfirm(false);
      toast(`${count} ${tree.tree} tree${count === 1 ? '' : 's'} planted`, 'ok');
      router.replace('/(tabs)/garden');
    } catch (e) {
      setConfirm(false);
      toast((e as Error).message, 'error');
    }
  };

  const footer = block ? (
    <Button label={block} disabled onPress={() => undefined} />
  ) : limit >= 1 ? (
    <Button label={`Stake ${count} tree${count === 1 ? '' : 's'} · ${formatToken(quote.cost)} ${pool.currency}`} onPress={() => setConfirm(true)} />
  ) : (
    // Anyone may try: the button is the same, and the answer tells them what a seed takes.
    <Button label={`Stake 1 tree · ${formatToken(pool.seedSize)} ${pool.currency}`} onPress={() => setNeedMore(true)} />
  );

  return (
    <Screen footer={footer}>
      <ScreenHeader eyebrow={`${tree.icon} ${tree.tree} · ${poolWho(pool)}`} title={usdt ? 'Buy seeds' : 'Stake ALLI'} back />
      <Card style={styles.card}>
        <Row label="One tree" value={`${formatToken(pool.seedSize)} ${pool.currency}`} />
        <Row label={`Your ${pool.currency} balance in ALLI APP`} value={`${formatToken(balance)} ${pool.currency}`} valueColor={limit >= 1 ? colors.text : colors.warn} />
        <Row label="Room in this pool" value={`${pool.room.toLocaleString('en-US')} trees`} />
        <View style={styles.stepper}>
          <Text variant="bodyStrong">Trees</Text>
          <Stepper value={count} onChange={setSeeds} min={1} max={Math.max(1, limit)} label="Trees" />
        </View>
      </Card>

      {limit < 1 && !block ? (
        <Card style={styles.card}>
          <Text variant="bodyStrong" color={colors.warn}>
            One tree takes {formatToken(gap.need)} {pool.currency}
          </Text>
          <Text variant="caption" color={colors.textDim}>
            You have {formatToken(balance)} {pool.currency} in ALLI APP, so you need {formatToken(gap.short)} more. {usdt ? `Top up USDT, then buy. It is locked for ${orchard.lockMonths} months and comes out as ALLI.` : `The ALLI is locked for ${orchard.lockMonths} months, then it comes back to you.`}
          </Text>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <Row label="Your share after this" value={shareLabel(quote.share)} />
        <Row label="You get per membership sale" value={`${formatToken(quote.perMembership)} USDT`} />
        <Text variant="caption" color={colors.textDim}>
          • Paid into your USDT wallet at every ALLI APP sale. It depends on sales and is not guaranteed; no yearly return is promised.
        </Text>
        <Text variant="caption" color={colors.textDim}>
          • Locked for {orchard.lockMonths} months, until {lockEnds.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}. After that you can take any number of trees out, and your share falls with them.
        </Text>
        <Text variant="caption" color={colors.textDim}>
          • {usdt ? `Taking it out pays ALLI, not USDT: ${formatToken(alliBack)} ALLI, fixed today at ${formatToken(orchard.alliPriceUsdt)} USDT per ALLI.` : `Taking it out returns your ${formatToken(quote.cost)} ALLI to your ALLI APP balance.`}
        </Text>
        {!usdt ? (
          <Text variant="caption" color={colors.textFaint}>
            Need more ALLI? Buy it on an exchange and deposit it to your ALLI APP wallet.
          </Text>
        ) : null}
      </Card>

      <BottomSheet
        visible={needMore}
        title={`You need ${formatToken(gap.need)} ${pool.currency} for a tree`}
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
          {`One tree is ${formatToken(gap.need)} ${pool.currency} and is locked for ${orchard.lockMonths} months. You have ${formatToken(balance)} ${pool.currency} in ALLI APP, ${formatToken(gap.short)} short. ${usdt ? 'Top up USDT, then buy.' : 'Add it to your ALLI APP wallet, then stake.'}`}
        </Text>
      </BottomSheet>

      <ConfirmSheet
        visible={confirm}
        title={usdt ? 'Buy seeds' : 'Stake ALLI'}
        eyebrow="Garden"
        lines={[
          { label: 'Tree', value: `${tree.icon} ${tree.tree}` },
          { label: 'Trees', value: String(count) },
          { label: 'Your share after this', value: shareLabel(quote.share) },
          { label: 'Locked until', value: lockEnds.toLocaleDateString() },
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


