import { useRouter } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';

import { Button, Card, Pill, ProgressBar, Row, Text, toast } from '@/components';
import { colors, spacing, themed } from '@/theme';
import { formatReward, formatToken } from '@/utils/format';
import { flightStarts, sceneSize } from '../flight';
import { groveTitle, lockLabel, lockProgress, needsMembership, plaqueTier, poolWho, shareLabel, stakeBlock, TREES } from '../rules';
import { useOrchardStore } from '../store';
import type { Grove, Orchard, Pool } from '../types';
import { FruitFlight } from './FruitFlight';
import { GroveScene, KIND, treeKind } from './GroveScene';

const TIER_COLOR = { bronze: '#B87333', silver: '#A8B0B8', gold: '#D4AF37' } as const;
const when = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

type Props = {
  pool: Pool;
  orchard: Orchard;
  width: number;
  now: number;
  /** The page in view: only its tree moves. */
  active: boolean;
  /** The member's numbers across every pool. They stand right under the tree. */
  portfolio: ReactNode;
  /** Last on the page. In the page, not under the pager: the pager is as tall as its longest page. */
  footer?: ReactNode;
  /** Fruit just picked up from this tree, on their way into the portfolio's first line. */
  flight?: Flight;
  /** Picks up one planting's fruit (free) and shows the popup (owned by the Garden screen). `tree`: tapped on the tree itself. */
  onPickUp: (groveId: string, tree?: boolean) => void;
};

/** `count`: how many fruit fly. `amount`: what they were worth. */
export type Flight = { pool: Pool['pool']; count: number; amount: number };

/** One pool: its tree with the member's fruit, how full it is, the member's share, and their stakes in it. */
export function PoolPage({ pool, orchard, width, now, active, portfolio, footer, flight, onPickUp }: Props) {
  const router = useRouter();
  const { dew, busy } = useOrchardStore();
  const groves = orchard.groves.filter((g) => g.pool === pool.pool && g.status !== 'sold');
  const fruit = groves.reduce((n, g) => n + g.fruit, 0);
  // A tap on the tree picks up the planting with the most fruit: one planting at a time is free.
  const fullest = groves.filter((g) => g.fruit > 0).sort((a, b) => b.fruit - a.fruit)[0];
  const stage = groves.some((g) => g.status === 'active' && g.stage === 'seed') && !groves.some((g) => g.stage === 'tree') ? 'seed' : 'tree';
  const tier = plaqueTier(pool.mySeeds);
  const block = stakeBlock(pool, orchard.activeMember);
  const quiet = busy !== undefined;

  const water = async () => {
    try {
      const grown = await dew();
      toast(grown > 0 ? 'Morning dew: your seeds grew into trees' : 'Morning dew done for today', 'ok');
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  };

  return (
    <View style={{ width }}>
      {/* No tree until the member has a seed in this pool (or one waiting for approval). */}
      {groves.length > 0 ? (
        <GroveScene pool={pool.pool} stage={stage} fruit={fruit} width={width} onPickFruit={() => fullest && onPickUp(fullest.id, true)} busy={quiet} active={active} />
      ) : null}
      <View style={styles.portfolio}>{portfolio}</View>
      {flight ? <Flying key={flight.amount} flight={flight} seed={stage === 'seed'} width={width} /> : null}
      <View style={styles.body}>
        <View style={styles.plaqueRow}>
          <View style={[styles.plaque, { borderColor: TIER_COLOR[tier] }]}>
            <Text variant="bodyStrong">
              {TREES[pool.pool].icon} {TREES[pool.pool].tree}
            </Text>
            <Text variant="caption" color={colors.textDim}>
              {poolWho(pool)}
            </Text>
          </View>
          <Pill label={pool.open ? 'Open' : 'Closed'} color={pool.open ? colors.ok : colors.textDim} />
        </View>

        <Card style={styles.card}>
          <View style={styles.between}>
            <Text variant="captionStrong" color={colors.textDim}>
              Pool filled
            </Text>
            <Text variant="captionStrong" color={colors.textDim}>
              {pool.seedsStaked.toLocaleString('en-US')} / {pool.capSeeds.toLocaleString('en-US')} trees
            </Text>
          </View>
          <ProgressBar progress={pool.capSeeds ? pool.seedsStaked / pool.capSeeds : 0} />
          <Row label="This pool gets from each sale" value={`${pool.pctOfSale} % · ${formatToken(pool.perMembership)} USDT per membership`} />
          <Row label="One tree" value={`${formatToken(pool.seedSize)} ${pool.currency}`} />
          {pool.returnPerSeed !== null ? <Row label="One tree returns after the lock" value={`${formatToken(pool.returnPerSeed)} ${pool.returnCurrency}`} /> : null}
          <Row label="Your trees" value={pool.mySeeds.toLocaleString('en-US')} />
          <Row label="Your share" value={shareLabel(pool.myShare)} />
          <Row label="You get per membership sale" value={`${formatReward(pool.myPerMembership)} USDT`} valueColor={pool.myPerMembership > 0 ? colors.ok : undefined} />
          <Text variant="caption" color={colors.textFaint}>
            {`Your share is your trees ÷ the pool's ${pool.capSeeds.toLocaleString('en-US')} trees.`} It is paid into your wallet at every sale; the part nobody has staked stays with ALLI. Amounts depend on sales and are not guaranteed.
          </Text>
        </Card>

        {groves.some((g) => g.status === 'active' && g.stage === 'seed') ? (
          <Button label="Water your seeds to grow them" variant="secondary" onPress={() => void water()} disabled={quiet} />
        ) : null}
        {block ? (
          <>
            <Text variant="caption" color={colors.textDim} center>
              {block}
            </Text>
            {needsMembership(pool, orchard.activeMember) ? (
              <Button label="Activate an ALLI RUN membership" variant="secondary" onPress={() => router.push('/account/balance')} />
            ) : null}
          </>
        ) : (
          <Button
            label={`Purchase ${TREES[pool.pool].tree} plant`}
            variant={fruit > 0 ? 'secondary' : 'primary'}
            onPress={() => router.push({ pathname: '/garden/stake', params: { pool: pool.pool } })}
          />
        )}

        {!block ? (
          <Text variant="caption" color={colors.textFaint} center>
            {`One tree is ${formatToken(pool.seedSize)} ${pool.currency}, locked for ${orchard.lockMonths} months. Hold it in your ALLI APP wallet and tap stake.`}
          </Text>
        ) : null}

        {pool.pool === 'owner' ? (
          <Button label="Open the dividend report" variant="secondary" onPress={() => router.push('/garden/dividends')} />
        ) : null}

        {groves.length > 1 ? (
          <Text variant="captionStrong" color={colors.textDim}>
            Your {TREES[pool.pool].tree} plantings ({groves.length})
          </Text>
        ) : null}
        {groves.map((g) => (
          <StakeCard key={g.id} grove={g} now={now} onPickUp={() => onPickUp(g.id)} busy={busy === `pick:${g.id}`} quiet={quiet} />
        ))}
        {footer}
      </View>
    </View>
  );
}

/** The portfolio's first line is the total: its middle is this far under the scene, and this far in from the right. */
const TOTAL = { down: spacing.md + spacing.lg + 16, in: spacing.gutter + spacing.lg + 34 };

function Flying({ flight, seed, width }: { flight: Flight; seed: boolean; width: number }) {
  const from = useMemo(() => flightStarts(treeKind(flight.pool, new Date()), seed, width, flight.count), [flight, seed, width]);
  const to = useMemo(() => ({ x: width - TOTAL.in, y: sceneSize(width).height + TOTAL.down }), [width]);
  return <FruitFlight fruit={KIND[flight.pool]} from={from} to={to} amount={flight.amount} />;
}

function StakeCard({ grove, now, onPickUp, busy, quiet }: { grove: Grove; now: number; onPickUp: () => void; busy: boolean; quiet: boolean }) {
  const router = useRouter();
  return (
    <Card style={styles.card}>
      <View style={styles.between}>
        <Text variant="bodyStrong">{groveTitle(grove)}</Text>
        {grove.status === 'pending_approval' ? <Pill label="Waiting for approval" /> : <Text variant="captionStrong" color={grove.canUnstake ? colors.ok : colors.textDim}>{lockLabel(grove.lockUntil, now)}</Text>}
      </View>
      {grove.status === 'active' ? (
        <>
          <Text variant="caption" color={colors.textDim}>
            Locked until {when(grove.lockUntil)}
          </Text>
          <ProgressBar progress={lockProgress(grove.plantedAt, grove.lockUntil, now)} color={grove.canUnstake ? colors.ok : undefined} />
          <Row label="Taking it all out returns" value={grove.returned === null ? '–' : `${formatToken(grove.returned)} ${grove.returnCurrency}`} />
          <Row label="Picked up so far" value={`${formatReward(grove.pickedTotal)} USDT`} />
        </>
      ) : null}
      {grove.note ? (
        <Text variant="caption" color={colors.textDim}>
          {grove.note}
        </Text>
      ) : null}
      {grove.fruit > 0 ? <Button label={`Pick up this planting's fruit (${grove.fruit > 99 ? '99+' : grove.fruit}) · free`} size="sm" onPress={onPickUp} loading={busy} disabled={quiet} /> : null}
      {grove.canUnstake ? (
        <Button label="Take trees out" variant="secondary" size="sm" onPress={() => router.push({ pathname: '/garden/unstake/[id]', params: { id: grove.id } })} />
      ) : null}
    </Card>
  );
}

const styles = themed(() => ({
  portfolio: { paddingHorizontal: spacing.gutter, paddingTop: spacing.md, gap: spacing.sm },
  body: { padding: spacing.gutter, gap: spacing.md },
  plaqueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  plaque: { borderWidth: 3, borderRadius: 12, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.surface },
  card: { gap: spacing.sm },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
}));
