import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, useWindowDimensions, View, type ViewToken } from 'react-native';

import { BottomSheet, Button, Card, ConfirmSheet, EmptyState, InviteBanner, Pill, RoundButton, Row, Screen, ScreenHeader, Text, toast } from '@/components';
import { collectAllLabel, shareLabel, stakeBlock, treePoolKeys, visiblePools, TREES } from '@/features/garden/orchard/rules';
import { useOrchardStore } from '@/features/garden/orchard/store';
import type { PickUpResult, Pool } from '@/features/garden/orchard/types';
import { PoolPage } from '@/features/garden/orchard/ui';
import { StatementButton } from '@/features/garden/orchard/ui/StatementButton';
import { useYouGet } from '@/features/referrals/ui';
import { colors, spacing, themed, useTheme } from '@/theme';
import { formatReward, formatRewardIn, formatToken } from '@/utils/format';

const VIEWABILITY = { itemVisiblePercentThreshold: 60 };

/**
 * The Garden: ALLI staking in five pools, one tree each (docs/garden-staking-design.md, section 0). The portfolio on top,
 * then one page per tree, reached by its name, by the arrows at the sides, or by swiping. Every sale pays stakers straight into their wallet; the fruit on the trees is
 * what was paid since the last pick-up, and picking it up shows how much.
 */
export default function GardenScreen() {
  useTheme();
  const router = useRouter();
  const youGetGarden = useYouGet('garden');
  const { width } = useWindowDimensions();
  const { orchard, refresh, loading, error, pickUp, busy } = useOrchardStore();
  const [index, setIndex] = useState(0);
  const pager = useRef<FlatList<Pool>>(null);
  const [now, setNow] = useState(() => Date.now());
  const [picked, setPicked] = useState<PickUpResult | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  // Look again once a minute, so fruit from new sales appears while the Garden is open.
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      void refresh();
    }, 60_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0];
    if (first && typeof first.index === 'number') setIndex(first.index);
  }, []);

  const pick = async (groveId?: string) => {
    setConfirmAll(false);
    try {
      setPicked(await pickUp(groveId));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  if (!orchard) {
    return (
      <Screen inTabs>
        <ScreenHeader eyebrow="Stake to earn" title="Garden" />
        {error ? (
          <EmptyState title="The Garden could not load" body={error} actionLabel="Try again" onAction={() => void refresh()} />
        ) : (
          <Text variant="body" color={colors.textDim}>
            {loading ? 'Loading your Garden…' : ''}
          </Text>
        )}
      </Screen>
    );
  }

  const pools = visiblePools(treePoolKeys(orchard.ownerView).map((k) => orchard.pools.find((p) => p.pool === k)).filter((p) => p !== undefined), orchard.groves);
  if ((!orchard.enabled && orchard.groves.length === 0) || (pools.length === 0 && !orchard.groves.some((g) => g.pool === 'owner'))) {
    return (
      <Screen inTabs>
        <ScreenHeader eyebrow="Stake to earn" title="Garden" right={<Pill label="Coming soon" color={colors.accent} filled />} />
        <Card style={styles.soon}>
          <Text variant="title" center>
            The Garden is almost ready
          </Text>
          <Text variant="body" color={colors.textDim} center>
            Stake ALLI in a tree and every ALLI APP sale pays you a share, straight into your wallet. We will tell you the moment it opens.
          </Text>
        </Card>
      </Screen>
    );
  }

  // The owner's pool is not a tree: whoever holds it gets a dividend dashboard instead.
  const owner = orchard.pools.find((x) => x.pool === 'owner');
  // Only in report mode: as the Diamond tree the owner's pool is a page of the pager like the others.
  const ownsOwner = orchard.ownerView === 'report' && ((owner?.mySeeds ?? 0) > 0 || orchard.groves.some((g) => g.pool === 'owner' && g.status !== 'sold'));
  const p = orchard.portfolio;
  const withFruit = orchard.groves.filter((g) => g.fruit > 0);
  const collect = collectAllLabel(withFruit.length, orchard.collectAllFeeAlli);
  const current = pools[Math.min(index, pools.length - 1)];
  /** The arrows go round: after the last tree comes the first. */
  const show = (to: number) => {
    const i = (to + pools.length) % pools.length;
    setIndex(i);
    pager.current?.scrollToIndex({ index: i, animated: true });
  };
  const beside = (step: 1 | -1) => TREES[pools[(index + step + pools.length) % pools.length]!.pool].tree;
  const collectAll = () => {
    if (withFruit.length === 1) void pick(withFruit[0]!.id);
    else if (collect.fee > 0) setConfirmAll(true);
    else void pick();
  };

  return (
    <Screen inTabs scroll={false} style={styles.screen}>
      {/* The whole page scrolls, so the tree is never squeezed under the portfolio. */}
      <View style={styles.flex}>
        <ScrollView style={styles.flex} showsVerticalScrollIndicator={false}>
          <View style={styles.top}>
            <ScreenHeader eyebrow="Stake to earn" title="Garden" right={<StatementButton onPress={() => router.push('/garden/statement')} />} />
            <Card style={styles.portfolio}>
              <View style={styles.between}>
                <Text variant="captionStrong" color={colors.textDim}>
                  Your portfolio
                </Text>
                {!orchard.enabled ? <Pill label="Paused" color={colors.warn} /> : null}
              </View>
              <Row label="Your trees return" value={`${formatToken(p.alliStaked + p.usdtTreeAlli)} ALLI${p.usdtReturned > 0 ? ` + ${formatToken(p.usdtReturned)} USDT` : ''} · ${p.seeds} trees`} />
              <Row label="You get per membership sale" value={`${formatToken(p.perMembership)} USDT`} valueColor={p.perMembership > 0 ? colors.ok : undefined} />
              <Row label="Picked up so far" value={`${formatReward(p.pickedTotal)} USDT`} />
              {withFruit.length > 0 ? <Button label={collect.label} onPress={collectAll} loading={busy === 'pick'} /> : null}
              {withFruit.length > 1 && collect.fee > 0 ? (
                <Text variant="caption" color={colors.textFaint}>
                  Or open a tree and pick up one planting at a time, free.
                </Text>
              ) : null}
            </Card>
            {ownsOwner && owner ? (
              <Card style={styles.portfolio}>
                <Text variant="captionStrong" color={colors.textDim}>
                  Owner dividends
                </Text>
                <Row label="Your share of the owner's pool" value={shareLabel(owner.myShare)} />
                <Row label="Per membership sale" value={`${formatReward(owner.myPerMembership)} USDT`} valueColor={colors.ok} />
                <Button label="Open the dividend report" variant="secondary" onPress={() => router.push('/garden/dividends')} />
              </Card>
            ) : null}
            {orchard.referralVisible ? <InviteBanner title="Invite gardeners" subtitle={youGetGarden} href="/referrals/garden" /> : null}
          </View>
          <View style={styles.tabs}>
            {pools.map((pool, i) => (
              <Pressable
                key={pool.pool}
                accessibilityRole="tab"
                accessibilityLabel={`${TREES[pool.pool].tree} tree`}
                accessibilityState={{ selected: i === index }}
                onPress={() => show(i)}
                style={[styles.tab, i === index && styles.tabOn]}
              >
                <Text variant="captionStrong" color={i === index ? colors.accent : colors.textDim}>
                  {TREES[pool.pool].icon} {TREES[pool.pool].tree}
                </Text>
              </Pressable>
            ))}
          </View>

          <FlatList
            ref={pager}
            data={pools}
            keyExtractor={(pool) => pool.pool}
            horizontal
            extraData={index}
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={VIEWABILITY}
            renderItem={({ item, index: i }) => <PoolPage active={i === index} pool={item} orchard={orchard} width={width} now={now} onPickUp={(id) => void pick(id)} />}
          />
        </ScrollView>
        {/* Over the page's side margins, so they stay in reach however far down a tree's page the member is. */}
        {pools.length > 1 ? (
          <>
            <View style={[styles.arrow, styles.left]}>
              <RoundButton icon="chevronLeft" label={`Previous tree: ${beside(-1)}`} size={36} onPress={() => show(index - 1)} />
            </View>
            <View style={[styles.arrow, styles.right]}>
              <RoundButton icon="chevronRight" label={`Next tree: ${beside(1)}`} size={36} onPress={() => show(index + 1)} />
            </View>
          </>
        ) : null}
      </View>

      {current && !stakeBlock(current, orchard.activeMember) ? (
        <View style={styles.cta}>
          <Button
            label={`Purchase ${TREES[current.pool].tree} plant`}
            onPress={() => router.push({ pathname: '/garden/stake', params: { pool: current.pool } })}
          />
        </View>
      ) : null}

      <View style={styles.dots} accessibilityLabel={`Tree ${index + 1} of ${pools.length}`}>
        {pools.map((pool, i) => (
          <View key={pool.pool} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>

      <BottomSheet
        visible={picked !== null}
        title="Fruit picked up"
        onClose={() => setPicked(null)}
        actions={<Button label="Nice" onPress={() => setPicked(null)} style={styles.flex} />}
      >
        <Text variant="title" center color={colors.ok}>
          {formatRewardIn(picked?.amount ?? 0)} USDT
        </Text>
        <Text variant="body" center color={colors.textDim}>
          Your staking share from {picked?.sales ?? 0} sale{picked?.sales === 1 ? '' : 's'}. It is already in your wallet: your balance is {formatToken(picked?.balance ?? 0)} USDT.
        </Text>
        {(picked?.trees ?? []).map((t) => (
          <Row key={t.stakeId} label={`${TREES[t.pool].icon} ${TREES[t.pool].tree}`} value={`${formatReward(t.amount)} USDT`} />
        ))}
        {picked && picked.feeAlli > 0 ? <Row label="Collect-all fee" value={`−${formatToken(picked.feeAlli)} ALLI`} /> : null}
      </BottomSheet>

      <ConfirmSheet
        visible={confirmAll}
        title="Collect all fruit"
        eyebrow="Garden"
        lines={[
          { label: 'Plantings with fruit', value: String(withFruit.length) },
          { label: 'Your ALLI balance', value: `${formatToken(orchard.alliBalance)} ALLI` },
        ]}
        total={{ label: 'Collect-all fee', value: `${formatToken(collect.fee)} ALLI` }}
        note="The fruit is already in your wallet; collecting shows it. One planting at a time is free."
        confirmLabel="Collect all"
        busy={busy === 'pick'}
        onConfirm={() => void pick()}
        onCancel={() => setConfirmAll(false)}
      />
    </Screen>
  );
}

const styles = themed(() => ({
  screen: { paddingHorizontal: 0 },
  top: { paddingHorizontal: spacing.gutter, marginBottom: spacing.sm, gap: spacing.sm },
  portfolio: { gap: spacing.xs },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
  tab: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  tabOn: { borderColor: colors.accent, backgroundColor: colors.primarySoft },
  // Low enough to sit beside the tree, not the portfolio above it, when the page opens.
  arrow: { position: 'absolute', top: '80%', marginTop: -18 },
  left: { left: 3 },
  right: { right: 3 },
  cta: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.textFaint },
  dotActive: { backgroundColor: colors.accent, width: 18 },
  soon: { gap: spacing.md, marginTop: spacing.xl },
  flex: { flex: 1 },
}));
