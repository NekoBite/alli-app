import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Pill, Text } from '@/components';
import { Art } from '@/features/garden/art/TreeArt';
import { FRUIT, FRUIT_BOX, type TreeKind } from '@/features/garden/art/trees';
import { hidden, loop } from '@/features/landing/Scene';
import { colors, themed } from '@/theme';
import { formatReward, formatRewardIn } from '@/utils/format';
import { FLIGHT_GAP_MS, FLIGHT_MS, flightPath, landedMs, type Point } from '../flight';

const SIZE = 30;

type Props = {
  fruit: Exclude<TreeKind, 'blossom'>;
  from: Point[];
  /** The middle of the total they land in. */
  to: Point;
  /** What was picked up, shown over the total once every fruit has landed. */
  amount: number;
};

/** Picked fruit on their way from the tree into "Picked up so far". Only a picture: picking up moves no money. */
export function FruitFlight({ fruit, from, to, amount }: Props) {
  const ways = useMemo(
    () =>
      from.map((start) =>
        Object.fromEntries(
          flightPath(start, to).map((p) => [
            `${Math.round(p.at * 1000) / 10}%`,
            { opacity: p.opacity, transform: [{ translateX: p.x - SIZE / 2 }, { translateY: p.y - SIZE / 2 }, { scale: p.scale }] },
          ]),
        ),
      ),
    [from, to],
  );
  return (
    <View pointerEvents="none" style={styles.layer} {...hidden}>
      {ways.map((frames, i) => (
        // `gone` below zero is a wait: each fruit sets off a little after the one before it.
        <Animated.View key={i} style={[styles.fruit, loop({ frames, ms: FLIGHT_MS, gone: -i * FLIGHT_GAP_MS, once: true }, true)]}>
          <Art layers={FRUIT[fruit]} box={FRUIT_BOX} height={SIZE} />
        </Animated.View>
      ))}
      <Animated.View style={[styles.added, { top: to.y - 44 }, loop({ frames: ADDED, ms: 220, gone: -landedMs(from.length), ease: 'ease-out', once: true }, true)]}>
        <Pill label={`${formatRewardIn(amount)} USDT`} color={colors.primary} filled />
      </Animated.View>
    </View>
  );
}

const ADDED = { from: { opacity: 0, transform: [{ translateY: 10 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };

/** What the member has picked up so far. While fruit fly in, it counts from `held` (the total before them) up to `total`. */
export function PickedTotal({ total, held, landing }: { total: number; held?: number; landing: number }) {
  if (held !== undefined && landing > 0) return <Counting from={held} to={total} landing={landing} />;
  return <Text variant="dataStrong">{formatReward(held ?? total)} USDT</Text>;
}

/** Starts as the first fruit lands and is done as the last one does. */
function Counting({ from, to, landing }: { from: number; to: number; landing: number }) {
  const [share, setShare] = useState(0);
  useEffect(() => {
    const start = Date.now() + FLIGHT_MS * 0.85;
    const end = Date.now() + landedMs(landing);
    let raf = 0;
    const tick = () => {
      const q = Math.min(1, Math.max(0, (Date.now() - start) / (end - start)));
      setShare(q);
      if (q < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [landing]);
  return (
    <Text variant="dataStrong" color={colors.ok}>
      {formatReward(from + (to - from) * share)} USDT
    </Text>
  );
}

const styles = themed(() => ({
  layer: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  fruit: { position: 'absolute', left: 0, top: 0, width: SIZE, height: SIZE, alignItems: 'center' },
  added: { position: 'absolute', right: 40 },
}));
