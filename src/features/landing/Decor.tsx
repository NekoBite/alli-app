import { useMemo } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { hidden, loop, Sprite } from './Scene';
import { type Picture } from './scenes';
import { type AccessoryName } from './themes';

/**
 * The rest of a theme's decoration, around its picture (Scene.tsx): particles, a string of lights, and an accessory for
 * the logo. All of it is decoration: hidden from screen readers and never in the way of a tap. Reduced motion: no
 * particles; lights and accessories stay, still.
 */

/** A seeded random, so the particles sit in the same places on every render. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** The theme's small drawings (snowflakes, petals, bats…) drifting over a box. `active` false or reduced motion: none. */
export function Particles({ spec, width, height, active, count }: { spec: Picture['particles']; width: number; height: number; active: boolean; count: number }) {
  const still = useReducedMotion();
  const items = useMemo(() => {
    const r = seeded(11);
    const [lo, hi] = spec.size;
    return Array.from({ length: count }, (_, i) => {
      const size = lo + r() * (hi - lo);
      const ms = 8000 + r() * 8000;
      const sway = 8 + r() * 22;
      const turn = (r() > 0.5 ? 1 : -1) * (spec.spin ? 40 + r() * 130 : 8);
      const [from, to] = spec.rise ? [height + size, -size * 2] : [-size * 2, height + size];
      return {
        size,
        left: r() * width,
        opacity: 0.6 + r() * 0.4,
        sprite: spec.sprites[i % spec.sprites.length] ?? '',
        travel: { frames: { from: { transform: [{ translateY: from }] }, to: { transform: [{ translateY: to }] } }, ms, gone: r() * ms },
        flutter: {
          frames: {
            from: { transform: [{ translateX: -sway }, { rotate: `${-turn}deg` }] },
            to: { transform: [{ translateX: sway }, { rotate: `${turn}deg` }] },
          },
          ms: 1800 + r() * 2600,
          gone: r() * 2000,
          back: true,
          ease: 'ease-in-out' as const,
        },
      };
    });
  }, [count, width, height, spec]);

  if (still || !active || !width || !height) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden' }} {...hidden}>
      {items.map((p, i) => (
        <Animated.View key={i} style={[{ position: 'absolute', left: p.left, top: 0, opacity: p.opacity }, loop(p.travel, true)]}>
          <Animated.View style={loop(p.flutter, true)}>
            <Sprite name={p.sprite} height={p.size} />
          </Animated.View>
        </Animated.View>
      ))}
    </View>
  );
}

/** A wire of twinkling bulbs, hung from the top of a picture. Still: lit, not twinkling. */
export function StringLights({ width, bulbs, active = true }: { width: number; bulbs: readonly string[]; active?: boolean }) {
  const still = useReducedMotion();
  const n = Math.max(6, Math.floor(width / 34));
  const gap = width / n;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, height: 24, width, overflow: 'hidden' }} {...hidden}>
      <Svg width={width} height={12} style={{ position: 'absolute', top: 0 }}>
        <Path
          d={Array.from({ length: n }, (_, i) => `${i === 0 ? 'M0 1' : ''} Q${i * gap + gap / 2} 10 ${(i + 1) * gap} 1`).join(' ')}
          stroke="rgba(15, 23, 42, 0.45)"
          strokeWidth={1.4}
          fill="none"
        />
      </Svg>
      {Array.from({ length: n }, (_, i) => {
        const color = bulbs[i % bulbs.length] ?? '#F5C451';
        return (
          <Animated.View
            key={i}
            style={[
              { position: 'absolute', top: 5, left: i * gap + gap / 2 - 4, width: 8, height: 12, borderRadius: 4, backgroundColor: color, boxShadow: `0 0 8px ${color}` },
              still ? null : loop({ frames: { from: { opacity: 1 }, to: { opacity: 0.35 } }, ms: 900, gone: (i * 370) % 1800, back: true, ease: 'ease-in-out' }, active),
            ]}
          />
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- logo accessories
// Each is drawn for a logo of `size` px and placed by LogoHalo: 'corner' sits on the top-right corner, 'top' on the
// top edge's middle, 'bottom' under the bottom edge's middle.

export type Accessory = { at: 'corner' | 'top' | 'bottom'; draw: (size: number) => React.ReactNode };

const WHITE = '#F4F7FB';

const tilt = (deg: number, node: React.ReactNode) => <View style={{ transform: [{ rotate: `${deg}deg` }] }}>{node}</View>;

export const accessories: Record<AccessoryName, Accessory> = {
  santaHat: {
    at: 'corner',
    draw: (size) =>
      tilt(
        18,
        <Svg width={size * 0.75} height={size * 0.64} viewBox="0 0 100 85">
          <Path d="M12 66 C 20 30, 48 6, 78 14 C 86 16, 90 30, 92 44 C 80 34, 70 32, 64 36 C 70 46, 74 56, 76 66 Z" fill="#E5484D" />
          <Path d="M8 62 Q 44 52 82 62 L 82 78 Q 44 68 8 78 Z" fill={WHITE} />
          <Circle cx={92} cy={46} r={9} fill={WHITE} />
        </Svg>,
      ),
  },
  partyHat: {
    at: 'corner',
    draw: (size) =>
      tilt(
        20,
        <Svg width={size * 0.5} height={size * 0.62} viewBox="0 0 60 75">
          <Path d="M30 8 L52 70 L8 70 Z" fill="#8B5CF6" />
          <Path d="M24 25 L36 25 L40 37 L20 37 Z M16 48 L44 48 L48 60 L12 60 Z" fill="#F5C451" />
          <Circle cx={30} cy={8} r={7} fill="#F5C451" />
          <Rect x={6} y={68} width={48} height={6} rx={3} fill="#F5C451" />
        </Svg>,
      ),
  },
  heart: {
    at: 'corner',
    draw: (size) =>
      tilt(
        14,
        <Svg width={size * 0.46} height={size * 0.46} viewBox="0 0 24 24">
          <Path fill="#F43F5E" stroke={WHITE} strokeWidth={1.2} d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </Svg>,
      ),
  },
  bunnyEars: {
    at: 'top',
    draw: (size) => (
      <Svg width={size * 0.7} height={size * 0.55} viewBox="0 0 80 62">
        <G transform="rotate(-14 24 58)">
          <Ellipse cx={24} cy={30} rx={11} ry={28} fill={WHITE} />
          <Ellipse cx={24} cy={32} rx={5.5} ry={20} fill="#F9A8D4" />
        </G>
        <G transform="rotate(14 56 58)">
          <Ellipse cx={56} cy={30} rx={11} ry={28} fill={WHITE} />
          <Ellipse cx={56} cy={32} rx={5.5} ry={20} fill="#F9A8D4" />
        </G>
      </Svg>
    ),
  },
  flower: {
    at: 'corner',
    draw: (size) =>
      tilt(
        10,
        <Svg width={size * 0.5} height={size * 0.5} viewBox="0 0 40 40">
          {[0, 72, 144, 216, 288].map((r) => (
            <Ellipse key={r} cx={20} cy={10} rx={6.5} ry={9} fill="#F9A8D4" transform={`rotate(${r} 20 20)`} />
          ))}
          <Circle cx={20} cy={20} r={6} fill="#F5C451" />
        </Svg>,
      ),
  },
  bowTie: {
    at: 'bottom',
    draw: (size) => (
      <Svg width={size * 0.5} height={size * 0.26} viewBox="0 0 60 30">
        <Path d="M2 3 L26 12 L26 18 L2 27 Z M58 3 L34 12 L34 18 L58 27 Z" fill="#1D4ED8" />
        <Rect x={24} y={9} width={12} height={12} rx={3} fill="#2563EB" />
        <Circle cx={12} cy={10} r={2} fill="#93C5FD" />
        <Circle cx={10} cy={19} r={2} fill="#93C5FD" />
        <Circle cx={48} cy={10} r={2} fill="#93C5FD" />
        <Circle cx={50} cy={19} r={2} fill="#93C5FD" />
      </Svg>
    ),
  },
  sun: {
    at: 'corner',
    draw: (size) => (
      <Svg width={size * 0.55} height={size * 0.55} viewBox="0 0 40 40">
        {Array.from({ length: 8 }, (_, i) => (
          <Rect key={i} x={18.5} y={1} width={3} height={8} rx={1.5} fill="#FBBF24" transform={`rotate(${i * 45} 20 20)`} />
        ))}
        <Circle cx={20} cy={20} r={9} fill="#FCD34D" stroke="#F59E0B" strokeWidth={1.5} />
      </Svg>
    ),
  },
  mapleLeaf: {
    at: 'corner',
    draw: (size) =>
      tilt(
        24,
        <Svg width={size * 0.48} height={size * 0.48} viewBox="0 0 24 24">
          <Path
            fill="#EA580C"
            d="M12 1.5l1.6 3.6 2-1-.4 4.4 2.7-2.4.8 1.8 2.8-.6-1 3 1.6 1-4.6 3.8.7 2-4.6-.8L13 22h-2l-.6-5.7-4.6.8.7-2L1.9 11.3l1.6-1-1-3 2.8.6.8-1.8 2.7 2.4-.4-4.4 2 1z"
          />
        </Svg>,
      ),
  },
  witchHat: {
    at: 'corner',
    draw: (size) =>
      tilt(
        16,
        <Svg width={size * 0.72} height={size * 0.68} viewBox="0 0 90 85">
          <Path d="M40 4 C 52 20, 56 34, 62 62 L 26 62 C 30 40, 34 22, 40 4 Z" fill="#4C1D95" />
          <Path d="M40 4 C 30 4, 22 10, 18 18 C 26 12, 34 10, 40 12 Z" fill="#4C1D95" />
          <Rect x={27} y={50} width={34} height={8} fill="#F97316" />
          <Ellipse cx={44} cy={64} rx={42} ry={9} fill="#5B21B6" />
        </Svg>,
      ),
  },
  lantern: {
    at: 'corner',
    draw: (size) => (
      <Svg width={size * 0.4} height={size * 0.62} viewBox="0 0 40 62">
        <Path d="M20 0 V8" stroke="#F5C451" strokeWidth={2} />
        <Rect x={11} y={7} width={18} height={5} rx={1.5} fill="#F5C451" />
        <Ellipse cx={20} cy={26} rx={17} ry={15} fill="#DC2626" />
        <Path d="M20 11 V41 M11 13 Q6 26 11 39 M29 13 Q34 26 29 39" stroke="#F5C451" strokeWidth={1.4} fill="none" />
        <Rect x={11} y={40} width={18} height={5} rx={1.5} fill="#F5C451" />
        <Path d="M16 45 V60 M20 45 V62 M24 45 V60" stroke="#DC2626" strokeWidth={1.6} />
      </Svg>
    ),
  },
  pilgrimHat: {
    at: 'corner',
    draw: (size) =>
      tilt(
        14,
        <Svg width={size * 0.66} height={size * 0.5} viewBox="0 0 80 60">
          <Path d="M20 8 L60 8 L64 48 L16 48 Z" fill="#292524" />
          <Rect x={17} y={32} width={46} height={9} fill="#78350F" />
          <Rect x={33} y={30} width={14} height={13} rx={2} fill="none" stroke="#F5C451" strokeWidth={3} />
          <Ellipse cx={40} cy={50} rx={38} ry={7} fill="#1C1917" />
        </Svg>,
      ),
  },
  butterfly: { at: 'corner', draw: (size) => tilt(18, <Sprite name="butterflyA" height={size * 0.42} />) },
  beanie: {
    at: 'corner',
    draw: (size) =>
      tilt(
        18,
        <Svg width={size * 0.66} height={size * 0.6} viewBox="0 0 88 80">
          <Path d="M12 58 C 10 24, 28 12, 44 12 C 60 12, 78 24, 76 58 Z" fill="#0EA5E9" />
          <Path d="M13 44 L22 34 L31 44 L40 34 L49 44 L58 34 L67 44 L75 36" stroke={WHITE} strokeWidth={4} fill="none" strokeLinejoin="round" />
          <Rect x={6} y={54} width={76} height={18} rx={8} fill={WHITE} />
          <Path d="M18 57 V69 M30 57 V69 M42 57 V69 M54 57 V69 M66 57 V69" stroke="#BAE6FD" strokeWidth={3} />
          <Circle cx={44} cy={10} r={9} fill="#F472B6" />
        </Svg>,
      ),
  },
};
