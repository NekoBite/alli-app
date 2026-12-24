import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, useWindowDimensions, View, type ViewToken } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { BottomSheet, Button, Card, ConfirmSheet, EmptyState, InviteBanner, Pill, RoundButton, Row, Screen, ScreenHeader, Text, toast } from '@/components';
import { flightMs, MAX_FLYING, sceneSize } from '@/features/garden/orchard/flight';
import { collectAllLabel, shareLabel, stakeBlock, treePoolKeys, visiblePools, TREES } from '@/features/garden/orchard/rules';
import { useOrchardStore } from '@/features/garden/orchard/store';
import type { PickUpResult, Pool } from '@/features/garden/orchard/types';
import { PickedTotal, PoolPage, type Flight } from '@/features/garden/orchard/ui';
import { StatementButton } from '@/features/garden/orchard/ui/StatementButton';
import { useYouGet } from '@/features/referrals/ui';
import { colors, spacing, themed, useTheme } from '@/theme';
import { formatReward, formatRewardIn, formatToken } from '@/utils/format';

const ARROW = 36;
const VIEWABILITY = { itemVisiblePercentThreshold: 60 };

/**
 * The Garden: ALLI staking in five pools, one tree each (docs/garden-staking-design.md, section 0). One page per
 * tree, reached by its name, by the arrows at the sides, or by swiping: the tree first, the portfolio right under it, then the pool. Every sale pays stakers straight into their wallet; the fruit on the trees is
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
  const still = useReducedMotion();
  /** The total before a pick-up, kept on show until its fruit have flown in. */
  const [held, setHeld] = useState<number>();
  const [flight, setFlight] = useState<Flight>();
  /** A second tap before the first is answered, or while the fruit fly, does nothing. */
  const picking = useRef(false);
  const landing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(landing.current), []);
  /** Where the row of tree names ends and the pages begin. */
  const [pagesTop, setPagesTop] = useState(0);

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
  /**
   * Picks up one planting, or all. `seen`: from the tree or the button under it, so the fruit are seen flying into the total
   * before the popup. The money was paid at each sale; nothing waits for the animation but the popup.
   */
  const pick = async (groveId?: string, seen = false) => {
    if (picking.current) return;
    picking.current = true;
    setConfirmAll(false);
    const count = Math.min(MAX_FLYING, withFruit.filter((g) => g.pool === current?.pool && (!groveId || g.id === groveId)).reduce((n, g) => n + g.fruit, 0));
    const fly = seen && !still && current !== undefined && count > 0;
    if (fly) setHeld(p.pickedTotal);
    try {
      const result = await pickUp(groveId);
      if (!fly) {
        picking.current = false;
        setPicked(result);
        return;
      }
      setFlight({ pool: current.pool, count, amount: result.amount });
      landing.current = setTimeout(() => {
        picking.current = false;
        setFlight(undefined);
        setHeld(undefined);
        setPicked(result);
      }, flightMs(count));
    } catch (e) {
      picking.current = false;
      setHeld(undefined);
      toast((e as Error).message, 'error');
    }
  };
  /** The arrows go round: after the last tree comes the first. */
  const show = (to: number) => {
    const i = (to + pools.length) % pools.length;
    setIndex(i);
    pager.current?.scrollToIndex({ index: i, animated: true });
  };
  /** The arrows open level with the middle of the tree. */
  const besideTree = pagesTop + sceneSize(width).height / 2 - ARROW / 2;
  const beside = (step: 1 | -1) => TREES[pools[(index + step + pools.length) % pools.length]!.pool].tree;
  const collectAll = () => {
    if (withFruit.length === 1) void pick(withFruit[0]!.id, true);
    else if (collect.fee > 0) setConfirmAll(true);
    else void pick(undefined, true);
  };

  // On every tree's page, right under its tree. What a member came to see and do is first: the total and the button.
  const portfolio = (
    <>
      <Card style={styles.portfolio}>
        <Row label="Picked up so far" right={<PickedTotal total={p.pickedTotal} held={held} landing={flight?.count ?? 0} />} />
        {withFruit.length > 0 ? <Button label={collect.label} onPress={collectAll} loading={busy === 'pick'} disabled={flight !== undefined} /> : null}
        {withFruit.length > 1 && collect.fee > 0 ? (
          <Text variant="caption" color={colors.textFaint}>
            Or open a tree and pick up one planting at a time, free.
          </Text>
        ) : null}
        <View style={styles.between}>
          <Text variant="captionStrong" color={colors.textDim}>
            Your portfolio
          </Text>
          {!orchard.enabled ? <Pill label="Paused" color={colors.warn} /> : null}
        </View>
        <Row label="Your trees return" value={`${formatToken(p.alliStaked + p.usdtTreeAlli)} ALLI${p.usdtReturned > 0 ? ` + ${formatToken(p.usdtReturned)} USDT` : ''} · ${p.seeds} trees`} />
        <Row label="You get per membership sale" value={`${formatToken(p.perMembership)} USDT`} valueColor={p.perMembership > 0 ? colors.ok : undefined} />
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
    </>
  );

  const invite = orchard.referralVisible ? <InviteBanner title="Invite gardeners" subtitle={youGetGarden} href="/referrals/garden" /> : null;

  return (
    <Screen inTabs scroll={false} style={styles.screen}>
      {/* The whole page scrolls, so the tree is never squeezed. */}
      <View style={styles.flex}>
        <ScrollView style={styles.flex} showsVerticalScrollIndicator={false}>
          <View onLayout={(e) => setPagesTop(e.nativeEvent.layout.height)}>
            <View style={styles.inset}>
              <ScreenHeader eyebrow="Stake to earn" title="Garden" right={<StatementButton onPress={() => router.push('/garden/statement')} />} />
            </View>
            {/* One row, so the tree stays high on the page; it scrolls sideways when the names do not fit. */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
              {pools.map((pool, i) => (
                <Pressable
                  key={pool.pool}
                  accessibilityRole="tab"
                  accessibilityLabel={`${TREES[pool.pool].tree} tree`}
                  accessibilityState={{ selected: i === index }}
                  onPress={() => show(i)}
                  style={[styles.tab, i === index && styles.tabOn]}
                >
                  <Text variant="captionStrong" color={i === index ? colors.accent : colors.textDim} style={styles.tabName} numberOfLines={1}>
                    {TREES[pool.pool].icon} {TREES[pool.pool].tree}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          {/* Someone who holds only the owner's pool, shown as a report, has no tree's page to put it on. */}
          {pools.length === 0 ? (
            <View style={[styles.inset, styles.stack]}>
              {portfolio}
              {invite}
            </View>
          ) : null}
          <FlatList
            ref={pager}
            data={pools}
            keyExtractor={(pool) => pool.pool}
            horizontal
            extraData={[index, held, flight]}
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={VIEWABILITY}
            renderItem={({ item, index: i }) => <PoolPage active={i === index} pool={item} orchard={orchard} width={width} now={now} portfolio={portfolio} footer={invite} flight={flight?.pool === item.pool ? flight : undefined} onPickUp={(id, tree) => void pick(id, tree)} />}
          />
        </ScrollView>
        {/* Over the page's side margins, so they stay in reach however far down a tree's page the member is. */}
        {pools.length > 1 && pagesTop > 0 ? (
          <>
            <View style={[styles.arrow, styles.left, { top: besideTree }]}>
              <RoundButton icon="chevronLeft" label={`Previous tree: ${beside(-1)}`} size={ARROW} onPress={() => show(index - 1)} />
            </View>
            <View style={[styles.arrow, styles.right, { top: besideTree }]}>
              <RoundButton icon="chevronRight" label={`Next tree: ${beside(1)}`} size={ARROW} onPress={() => show(index + 1)} />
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
        onConfirm={() => void pick(undefined, true)}
        onCancel={() => setConfirmAll(false)}
      />
    </Screen>
  );
}

const styles = themed(() => ({
  screen: { paddingHorizontal: 0 },
  inset: { paddingHorizontal: spacing.gutter },
  stack: { gap: spacing.sm },
  portfolio: { gap: spacing.xs },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tabs: { flexGrow: 1, justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  // Four names fit a 360 pt phone.
  tabName: { fontSize: 13 },
  tab: { paddingHorizontal: 7, paddingVertical: spacing.sm, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  tabOn: { borderColor: colors.accent, backgroundColor: colors.primarySoft },
  arrow: { position: 'absolute' },
  left: { left: 3 },
  right: { right: 3 },
  cta: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.textFaint },
  dotActive: { backgroundColor: colors.accent, width: 18 },
  soon: { gap: spacing.md, marginTop: spacing.xl },
  flex: { flex: 1 },
}));
