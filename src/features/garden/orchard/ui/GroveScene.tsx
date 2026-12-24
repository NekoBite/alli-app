import { useIsFocused } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/components';
import { DRESSING, hourOf, orchardPicture } from '@/features/garden/art/orchard';
import { Art } from '@/features/garden/art/TreeArt';
import { BASKET, CANOPY, FRUIT, FRUIT_BOX, LOOSE, LOOSE_BOX, snowOn, spread, sproutLayers, TREE_BOX, treeParts, type TreeKind } from '@/features/garden/art/trees';
import { Particles } from '@/features/landing/Decor';
import { hidden, loop, Scene, Sprite } from '@/features/landing/Scene';
import type { SeasonTheme } from '@/features/landing/themes';
import { useSeason } from '@/features/landing/useSeason';
import { themed } from '@/theme';
import { fruitSprites, MAX_FRUIT_SHOWN } from '../rules';
import type { PoolKey } from '../types';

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
  /** False while its page is swiped away: the scene holds still. */
  active?: boolean;
  /** For the demo and tests: pin the date the season is read from. */
  now?: Date;
};

const KIND: Record<PoolKey, Exclude<TreeKind, 'blossom'>> = { members: 'apple', public: 'orange', investors: 'mango', owner: 'diamond', usdt: 'cherry' };

const SPROUT_BOX = [-60, -100, 120, 118] as const;
const BASKET_BOX = [0, 0, 90, 70] as const;

/**
 * One tree of the orchard in its landscape, with the fruit waiting to be picked up. Outside a theme the sky follows the
 * member's own clock; in a seasonal theme the tree stands in that theme's picture with lights and ornaments on it.
 *
 * The tree is alive: it springs up when it is first shown, its leaves move in the wind in two depths, the odd leaf or petal
 * drifts down, and a tap makes it rustle and shed a few more. For reduced motion it stands still. Drawn as SVG in code
 * (`features/garden/art`), so it is the same on the phone and in a browser without downloading CanvasKit.
 */
export function GroveScene({ pool, stage, fruit, width, onPickFruit, busy, active = true, now }: Props) {
  const { theme } = useSeason();
  const still = useReducedMotion();
  const moving = useIsFocused() && active;
  const date = now ?? new Date();
  const hour = hourOf(date.getHours());
  const picture = useMemo(() => theme?.picture ?? orchardPicture(hour), [theme, hour]);
  // Cherries blossom in December to February, the months the wild Himalayan cherry blooms in northern Thailand.
  const kind: TreeKind = pool === 'usdt' && [11, 0, 1].includes(date.getMonth()) ? 'blossom' : KIND[pool];

  const height = Math.min(Math.round(width * 0.76), 380);
  const treeHeight = height * 0.93;
  const unit = treeHeight / TREE_BOX[3];
  const treeWidth = TREE_BOX[2] * unit;
  const place = (x: number, y: number) => ({ left: (x - TREE_BOX[0]) * unit, top: (y - TREE_BOX[1]) * unit });
  const fruitSize = Math.max(30, Math.round(treeHeight * 0.125));
  // Fixed places, so a tree never reshuffles.
  const spots = useMemo(() => spread(CANOPY[kind], MAX_FRUIT_SHOWN, 5, 34), [kind]);
  const sprites = fruitSprites(fruit);
  const seed = stage === 'seed';
  const tree = treeParts(kind);
  const swing = (deg: number, ms: number, gone: number) =>
    still ? null : loop({ frames: { from: { transform: [{ rotate: `${-deg}deg` }] }, to: { transform: [{ rotate: `${deg}deg` }] } }, ms, gone, back: true, ease: 'ease-in-out' }, moving);
  /** The wind in the leaves: they lean and swell from where the branches start. */
  const wind = (deg: number, swell: number, ms: number, gone: number) =>
    still
      ? null
      : loop(
          {
            frames: { from: { transform: [{ rotate: `${-deg}deg` }, { scaleX: 1 }, { scaleY: 1 }] }, to: { transform: [{ rotate: `${deg}deg` }, { scaleX: 1 + swell }, { scaleY: 1 - swell * 0.7 }] } },
            ms,
            gone,
            back: true,
            ease: 'ease-in-out',
          },
          moving,
        );
  const springUp = still ? null : loop({ frames: SPRING, ms: 900, ease: 'ease-out', once: true }, true);

  // A tap: the tree shakes, and sheds a handful of leaves (a new key plays them again).
  const shake = useSharedValue(0);
  const [taps, setTaps] = useState(0);
  const rustle = () => {
    if (still) return;
    shake.value = withSequence(...[1, -0.9, 0.7, -0.45, 0.2, 0].map((v) => withTiming(v, { duration: 85 })));
    setTaps((t) => t + 1);
  };
  const shaken = useAnimatedStyle(() => ({ transform: [{ rotate: `${shake.value * 2.6}deg` }] }));

  return (
    <View style={[styles.sky, { width, height }]} accessibilityLabel={`${seed ? 'A seed' : 'A tree'}, ${fruit} fruit ready to pick up`}>
      <Scene picture={picture} width={width} height={height} active={moving} cast={theme ? 0.72 : 1} style={styles.under} />

      {seed ? (
        <Animated.View pointerEvents="none" style={[styles.seed, { left: width / 2 - height * 0.25, bottom: height * 0.03 }, springUp]} {...hidden}>
          <Animated.View style={[{ transformOrigin: '50% 86%' }, wind(2.4, 0.03, 1700, 0)]}>
            <Art layers={sproutLayers()} box={SPROUT_BOX} height={height * 0.49} />
          </Animated.View>
        </Animated.View>
      ) : (
        <Animated.View style={[styles.tree, { width: treeWidth, height: treeHeight, left: (width - treeWidth) / 2 }, springUp]}>
          <Animated.View style={[styles.whole, { transformOrigin: '50% 94%' }, shaken]}>
            <View pointerEvents="none" style={styles.under} {...hidden}>
              <Art layers={tree.wood} box={TREE_BOX} height={treeHeight} />
            </View>
            <Animated.View pointerEvents="none" style={[styles.under, { transformOrigin: ROOT_OF_CANOPY }, wind(1.5, 0.018, 2900, 900)]} {...hidden}>
              <Art layers={tree.back} box={TREE_BOX} height={treeHeight} />
            </Animated.View>
            <Animated.View style={[styles.whole, { transformOrigin: ROOT_OF_CANOPY }, wind(1.1, 0.012, 2300, 0)]}>
              <Pressable onPress={rustle} style={styles.whole} {...hidden}>
                <Art layers={tree.front} box={TREE_BOX} height={treeHeight} />
              </Pressable>
              {theme ? <Dressed theme={theme} kind={kind} unit={unit} height={treeHeight} place={place} swing={swing} moving={moving} /> : null}
              {kind === 'diamond' ? <Glints unit={unit} place={place} moving={moving} /> : null}
              {spots.slice(0, sprites.shown).map(([x, y], i) => {
                const at = place(x, y);
                return (
                  <Pressable
                    key={`r${i}`}
                    accessibilityRole="button"
                    accessibilityLabel="Pick up your fruit"
                    disabled={busy}
                    hitSlop={8}
                    onPress={() => {
                      rustle();
                      onPickFruit();
                    }}
                    style={[styles.fruit, { left: at.left - fruitSize / 2, top: at.top - fruitSize / 2 }]}
                  >
                    <Animated.View style={[{ transformOrigin: '50% 0%' }, swing(8, 1100 + (i % 4) * 170, i * 310)]}>
                      <Art layers={FRUIT[KIND[pool]]} box={FRUIT_BOX} height={fruitSize} />
                    </Animated.View>
                  </Pressable>
                );
              })}
            </Animated.View>
          </Animated.View>
          {still ? null : (
            <>
              <Falling kind={kind} width={treeWidth} height={treeHeight} count={kind === 'blossom' ? 9 : 5} moving={moving} />
              {taps ? <Falling key={taps} kind={kind} width={treeWidth} height={treeHeight} count={10} moving once /> : null}
            </>
          )}
        </Animated.View>
      )}

      {theme ? <Particles spec={theme.picture.particles} width={width} height={height} active={moving} count={14} /> : null}

      {seed && fruit > 0 ? (
        // A seed earns from the day it is planted: its fruit wait in a basket beside it.
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pick up from the basket: ${fruit} fruit`}
          disabled={busy}
          onPress={onPickFruit}
          style={[styles.basket, { bottom: height * 0.05, right: Math.max(18, width / 2 - height * 0.62) }]}
        >
          <View style={styles.inBasket} {...hidden}>
            {[0, 1, 2].slice(0, Math.min(3, fruit)).map((i) => (
              <Art key={i} layers={FRUIT[KIND[pool]]} box={FRUIT_BOX} height={26} />
            ))}
          </View>
          <Art layers={BASKET} box={BASKET_BOX} height={58} />
          <View style={styles.count}>
            <Text variant="captionStrong" color="#1B1B1B">
              {fruit}
            </Text>
          </View>
        </Pressable>
      ) : null}

      {sprites.hidden > 0 && !seed ? (
        <View style={styles.more}>
          <Text variant="captionStrong" color="#1B1B1B">
            +{sprites.hidden} more
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Where the branches meet the leaves: the point the canopy turns about. */
const ROOT_OF_CANOPY = '50% 58%';

/** Up out of the ground, a little too far, and back. */
const SPRING = Object.fromEntries(
  ([['0%', 0.15], ['45%', 1.08], ['65%', 0.96], ['82%', 1.02], ['100%', 1]] as const).map(([at, k]) => [at, { transform: [{ scale: k }] }]),
);

/** Leaves or petals drifting from the canopy to the grass, rocking as they go. `once`: one shower, for a tap. */
function Falling({ kind, width, height, count, moving, once }: { kind: TreeKind; width: number; height: number; count: number; moving: boolean; once?: boolean }) {
  const leaves = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const part = (k: number) => ((i * k + 0.37) * 0.618) % 1;
        const [drop, drift] = [height * (0.42 + part(3) * 0.12), (part(5) - 0.5) * width * 0.3];
        const at = (share: number, opacity: number) => ({ opacity, transform: [{ translateY: drop * share }, { translateX: drift * share }] });
        return {
          left: width * (0.14 + part(1) * 0.7),
          top: height * (0.34 + part(2) * 0.12),
          fall: { frames: { '0%': at(0, 0), '8%': at(0.08, 1), '85%': at(0.92, 1), '100%': at(1, 0) }, ms: once ? 1500 + part(7) * 1100 : 5200 + part(7) * 5000, gone: once ? 0 : part(4) * 9000, once },
          rock: { frames: { from: { transform: [{ translateX: -9 }, { rotate: '-55deg' }] }, to: { transform: [{ translateX: 9 }, { rotate: '40deg' }] } }, ms: 700 + part(6) * 500, gone: part(8) * 900, back: true, ease: 'ease-in-out' as const },
        };
      }),
    [width, height, count, once],
  );
  return (
    <View pointerEvents="none" style={styles.whole} {...hidden}>
      {leaves.map((l, i) => (
        <Animated.View key={i} style={[{ position: 'absolute', left: l.left, top: l.top }, loop(l.fall, moving)]}>
          <Animated.View style={loop(l.rock, moving)}>
            <Art layers={LOOSE[kind]} box={LOOSE_BOX} height={height * 0.026} />
          </Animated.View>
        </Animated.View>
      ))}
    </View>
  );
}

/** Light running over the Diamond tree's facets. */
function Glints({ unit, place, moving }: { unit: number; place: DressedProps['place']; moving: boolean }) {
  const still = useReducedMotion();
  return (
    <View pointerEvents="none" style={styles.under} {...hidden}>
      {([[-70, -196], [38, -214], [80, -160], [-20, -130], [-88, -150], [10, -176], [56, -112]] as const).map(([x, y], i) => {
        const at = place(x, y);
        const size = (16 + (i % 3) * 7) * unit;
        return (
          <Animated.View
            key={i}
            style={[
              { position: 'absolute', left: at.left - size / 2, top: at.top - size / 2 },
              still ? null : loop({ frames: { from: { transform: [{ scale: 0.2 }, { rotate: '0deg' }], opacity: 0 }, to: { transform: [{ scale: 1.1 }, { rotate: '45deg' }], opacity: 1 } }, ms: 900 + i * 130, gone: i * 610, back: true, ease: 'ease-in-out' }, moving),
            ]}
          >
            <Sprite name="twinkle" height={size} />
          </Animated.View>
        );
      })}
    </View>
  );
}

type DressedProps = {
  theme: SeasonTheme;
  kind: TreeKind;
  unit: number;
  height: number;
  place: (x: number, y: number) => { left: number; top: number };
  swing: (deg: number, ms: number, gone: number) => object | null;
  moving: boolean;
};

/** Garlands over the canopy: start, lowest point and end of each. */
const GARLANDS = [[-62, -214, 4, -176, 66, -212], [-92, -170, 0, -126, 94, -170], [-78, -122, 0, -84, 80, -124]] as const;
/** Where ornaments hang: under the lower edge of the canopy, clear of the fruit. */
const HOOKS = [[-88, -112], [-48, -92], [34, -92], [66, -96], [96, -114]] as const;

/** A tree dressed for the season: snow, two garlands of twinkling bulbs, ornaments on threads and something on the top. */
function Dressed({ theme, kind, unit, height, place, swing, moving }: DressedProps) {
  const still = useReducedMotion();
  const { hang, top, snow } = DRESSING[theme.id];
  const bulbs = useMemo(
    () =>
      GARLANDS.flatMap(([x1, y1, cx, cy, x2, y2]) =>
        Array.from({ length: 9 }, (_, i) => {
          const t = (i + 0.5) / 9;
          const u = 1 - t;
          return [u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2] as const;
        }),
      ),
    [],
  );
  const size = Math.max(5, 7.5 * unit);
  const peak = Math.min(...CANOPY[kind].map(([, y, r]) => y - r));
  return (
    <View pointerEvents="none" style={styles.under} {...hidden}>
      {snow ? (
        <View style={styles.under}>
          <Art layers={snowOn(kind)} box={TREE_BOX} height={height} />
        </View>
      ) : null}
      <Svg width={TREE_BOX[2] * unit} height={height} viewBox={TREE_BOX.join(' ')} style={styles.under}>
        <Path d={GARLANDS.map(([x1, y1, cx, cy, x2, y2]) => `M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`).join('')} stroke="rgba(15, 40, 25, 0.55)" strokeWidth={1.8} fill="none" />
      </Svg>
      {bulbs.map(([x, y], i) => {
        const color = theme.picture.lights[i % theme.picture.lights.length] ?? '#F5C451';
        const at = place(x, y);
        return (
          <Animated.View
            key={i}
            style={[
              { position: 'absolute', left: at.left - size / 2, top: at.top - size / 2, width: size, height: size * 1.3, borderRadius: size, backgroundColor: color, boxShadow: `0 0 ${Math.round(size * 1.4)}px ${color}` },
              still ? null : loop({ frames: { from: { opacity: 1 }, to: { opacity: 0.35 } }, ms: 850, gone: (i * 430) % 1700, back: true, ease: 'ease-in-out' }, moving),
            ]}
          />
        );
      })}
      {HOOKS.map(([x, y], i) => {
        const at = place(x, y);
        const thread = (8 + (i % 3) * 5) * unit;
        return (
          <Animated.View key={i} style={[styles.hook, { left: at.left - 24, top: at.top, transformOrigin: '50% 0%' }, swing(8, 1500 + i * 160, i * 420)]}>
            <View style={{ width: 1.4, height: thread, backgroundColor: 'rgba(40, 25, 15, 0.6)' }} />
            <Sprite name={hang[i] ?? ''} height={24 * unit} />
          </Animated.View>
        );
      })}
      {top ? (
        <View style={[styles.hook, { left: place(0, 0).left - 24, top: place(0, peak).top - 22 * unit }]}>
          <Sprite name={top} height={32 * unit} />
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  sky: { overflow: 'hidden', position: 'relative' },
  under: { position: 'absolute', left: 0, top: 0 },
  whole: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  tree: { position: 'absolute', bottom: 0, transformOrigin: '50% 100%' },
  seed: { position: 'absolute', transformOrigin: '50% 100%' },
  hook: { position: 'absolute', width: 48, alignItems: 'center' },
  fruit: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  basket: { position: 'absolute', alignItems: 'center' },
  inBasket: { flexDirection: 'row', marginBottom: -46, gap: -4 },
  count: { position: 'absolute', right: -8, top: 6, minWidth: 26, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.92)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 13 },
  more: { position: 'absolute', left: 12, bottom: 10, backgroundColor: 'rgba(255,255,255,0.88)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
}));
