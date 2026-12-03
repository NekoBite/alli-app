import { Pressable, View } from 'react-native';

import { Text } from '@/components';
import { PALETTES } from '@/features/garden/scene';
import { themed } from '@/theme';
import { fruitSprites, treeIcon } from '../rules';
import type { PoolKey } from '../types';

/** Where the ripe fruit hang on the canopy, as fractions of its width and height. Fixed, so a tree never reshuffles. */
const SPOTS: readonly (readonly [number, number])[] = [
  [0.22, 0.34], [0.5, 0.18], [0.78, 0.34], [0.34, 0.52], [0.66, 0.52], [0.12, 0.58], [0.88, 0.58],
  [0.42, 0.34], [0.6, 0.34], [0.5, 0.62], [0.26, 0.7], [0.74, 0.7], [0.5, 0.42], [0.38, 0.72],
];

type Props = {
  pool: PoolKey;
  /** A seed until its owner's first daily activity; a pool the member has no seeds in is drawn as a tree too. */
  stage: 'seed' | 'tree';
  /** Sales paid since the last pick-up. */
  fruit: number;
  width: number;
  /** A tap on a fruit picks up everything waiting. */
  onPickFruit: () => void;
  /** Taps are ignored while a request is in flight. */
  busy?: boolean;
  /** For the demo and tests: pin the date the season is read from. */
  now?: Date;
};

/**
 * A placeholder scene: sky, hills, a tree or a seed in the ground, and the fruit on it. No Skia, so it draws the same on
 * the phone and in a browser without downloading CanvasKit (the design's still-image fallback, in code). The commissioned
 * art replaces it, and the props stay: which tree, a seed or a tree, and how many fruit wait to be picked up.
 */
export function GroveScene({ pool, stage, fruit, width, onPickFruit, busy, now = new Date() }: Props) {
  // Cherries blossom in December to February, the months the wild Himalayan cherry blooms in northern Thailand; every other
  // tree and month is the green summer palette. Not the snowy winter one: this is a Thai orchard.
  const blossom = pool === 'usdt' && [11, 0, 1].includes(now.getMonth());
  const palette = PALETTES[blossom ? 'spring' : 'summer'];
  // The owner's Diamond tree has an icy crystal canopy; every other tree keeps the season's green.
  const leaf = pool === 'owner' ? '#5BC0DE' : palette.leaf;
  const height = Math.round(width * 0.66);
  const canopy = Math.round(width * 0.56);
  const sprites = fruitSprites(fruit);
  const seed = stage === 'seed';
  const icon = treeIcon(pool);

  return (
    <View
      style={[styles.sky, { width, height, backgroundColor: palette.sky }]}
      accessibilityLabel={`${seed ? 'A seed' : 'A tree'}, ${fruit} fruit ready to pick up`}
    >
      <View style={[styles.sun, { backgroundColor: palette.sun }]} />
      <View style={[styles.hill, { backgroundColor: palette.hill, width: width * 1.1, left: -width * 0.05, top: height * 0.58, height: height * 0.5 }]} />
      <View style={[styles.ground, { backgroundColor: palette.ground, height: height * 0.3 }]} />

      {seed ? (
        <View style={[styles.seedWrap, { top: height * 0.56 }]}>
          <View style={[styles.mound, { backgroundColor: palette.soil }]} />
          <Text style={styles.sprout}>🌱</Text>
        </View>
      ) : (
        <View style={[styles.treeWrap, { width: canopy, height: canopy, left: (width - canopy) / 2, top: height * 0.06 }]}>
          <View style={[styles.canopy, { backgroundColor: leaf, width: canopy, height: canopy * 0.72, borderRadius: canopy / 2 }]} />
          <View style={[styles.trunk, { backgroundColor: palette.trunk, width: canopy * 0.12, height: canopy * 0.42, left: canopy * 0.44, top: canopy * 0.58 }]} />
          {Array.from({ length: sprites.shown }, (_, i) => {
            const [fx, fy] = SPOTS[i % SPOTS.length]!;
            return (
              <Pressable
                key={`r${i}`}
                accessibilityRole="button"
                accessibilityLabel="Pick up your fruit"
                disabled={busy}
                hitSlop={8}
                onPress={onPickFruit}
                style={[styles.fruitHit, { left: canopy * fx - 16, top: canopy * 0.72 * fy - 16 }]}
              >
                <Text style={styles.fruit}>{icon}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {seed && fruit > 0 ? (
        // A seed earns from the day it is planted: its fruit wait in a basket beside it.
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pick up from the basket: ${fruit} fruit`}
          disabled={busy}
          onPress={onPickFruit}
          style={[styles.basket, { top: height * 0.62, right: width * 0.1 }]}
        >
          <Text style={styles.basketText}>🧺 {fruit}</Text>
        </Pressable>
      ) : null}

      {sprites.hidden > 0 ? (
        <View style={styles.more}>
          <Text variant="captionStrong" color="#1B1B1B">
            +{sprites.hidden} more
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  sky: { overflow: 'hidden', position: 'relative' },
  sun: { position: 'absolute', top: 18, right: 24, width: 44, height: 44, borderRadius: 22, opacity: 0.9 },
  hill: { position: 'absolute', borderRadius: 400 },
  ground: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  seedWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  mound: { width: 96, height: 34, borderRadius: 48, marginTop: 28 },
  sprout: { position: 'absolute', top: 0, fontSize: 44 },
  treeWrap: { position: 'absolute' },
  canopy: { position: 'absolute', left: 0, top: 0, opacity: 0.96 },
  trunk: { position: 'absolute', borderRadius: 6 },
  fruitHit: { position: 'absolute', width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  fruit: { fontSize: 24, position: 'absolute' },
  basket: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  basketText: { fontSize: 18 },
  more: { position: 'absolute', left: 12, bottom: 10, backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
}));
