import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors } from '@/theme';

/**
 * Christmas decoration for the front page: snow over the hero, a string of lights under the top bar, a Santa hat for
 * the logo. All of it is decoration: hidden from screen readers and never in the way of a tap.
 */

const RED = '#E5484D';
const GOLD = '#F5C451';
const WHITE = '#F4F7FB';
const hidden = { 'aria-hidden': true, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

/** A seeded random, so the flakes sit in the same places on every render. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Light snowfall over a box. `active` false (the hero scrolled away) or reduced motion: no snow at all. `dark` picks a
 * flake colour that shows on the theme's background.
 */
export function Snowfall({ width, height, active, dark, count = 42 }: { width: number; height: number; active: boolean; dark: boolean; count?: number }) {
  const still = useReducedMotion();
  const flakes = useMemo(() => {
    const r = seeded(7);
    return Array.from({ length: count }, () => ({
      x: r() * width,
      size: 2 + r() * 4,
      duration: 7000 + r() * 7000,
      start: r(),
      sway: 8 + r() * 18,
      waves: 1 + r() * 2,
      opacity: 0.45 + r() * 0.5,
    }));
  }, [count, width]);

  if (still || !active || !width || !height) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden' }} {...hidden}>
      {flakes.map((f, i) => (
        <Flake key={i} {...f} height={height} color={dark ? WHITE : '#A9BCD0'} />
      ))}
    </View>
  );
}

function Flake({ x, size, duration, start, sway, waves, opacity, height, color }: { x: number; size: number; duration: number; start: number; sway: number; waves: number; opacity: number; height: number; color: string }) {
  const p = useSharedValue(start);
  useEffect(() => {
    p.value = withSequence(
      withTiming(1, { duration: (1 - start) * duration, easing: Easing.linear }),
      withRepeat(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration, easing: Easing.linear })), -1),
    );
  }, [p, start, duration]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: -10 + p.value * (height + 20) }, { translateX: Math.sin(p.value * Math.PI * 2 * waves) * sway }],
  }));
  return <Animated.View style={[{ position: 'absolute', left: x, top: 0, width: size, height: size, borderRadius: size, backgroundColor: color, opacity }, style]} />;
}

const BULBS = [RED, GOLD, '#3FBE7A', WHITE];
/** On a light page a white bulb vanishes, so it is a cool silver there. */
const SILVER = '#AFC0D2';

/** A wire of twinkling bulbs across the page, hung under the top bar. Still: lit, not twinkling. */
export function StringLights({ width, dark }: { width: number; dark: boolean }) {
  const n = Math.max(6, Math.floor(width / 34));
  const gap = width / n;
  return (
    <View pointerEvents="none" style={{ height: 20, width, overflow: 'hidden' }} {...hidden}>
      <Svg width={width} height={12} style={{ position: 'absolute', top: 0 }}>
        <Path
          d={Array.from({ length: n }, (_, i) => `${i === 0 ? 'M0 2' : ''} Q${i * gap + gap / 2} 10 ${(i + 1) * gap} 2`).join(' ')}
          stroke={colors.borderStrong}
          strokeWidth={1}
          fill="none"
        />
      </Svg>
      {Array.from({ length: n }, (_, i) => (
        <Bulb key={i} left={i * gap + gap / 2 - 3.5} color={i % BULBS.length === 3 && !dark ? SILVER : (BULBS[i % BULBS.length] ?? GOLD)} delay={(i * 370) % 1500} />
      ))}
    </View>
  );
}

function Bulb({ left, color, delay }: { left: number; color: string; delay: number }) {
  const still = useReducedMotion();
  const glow = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    glow.value = withDelay(delay, withRepeat(withSequence(withTiming(0.35, { duration: 900 }), withTiming(1, { duration: 900 })), -1));
  }, [still, glow, delay]);
  const style = useAnimatedStyle(() => ({ opacity: glow.value }));
  return (
    <Animated.View
      style={[
        { position: 'absolute', top: 6, left, width: 7, height: 11, borderRadius: 4, backgroundColor: color, shadowColor: color, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
        style,
      ]}
    />
  );
}

/** A Santa hat, tipped to the right, to sit on the corner of the logo. */
export function SantaHat({ size }: { size: number }) {
  const w = size * 0.75;
  return (
    <View style={{ transform: [{ rotate: '18deg' }] }} {...hidden}>
      <Svg width={w} height={w * 0.85} viewBox="0 0 100 85">
        <Path d="M12 66 C 20 30, 48 6, 78 14 C 86 16, 90 30, 92 44 C 80 34, 70 32, 64 36 C 70 46, 74 56, 76 66 Z" fill={RED} />
        <Path d="M8 62 Q 44 52 82 62 L 82 78 Q 44 68 8 78 Z" fill={WHITE} />
        <Circle cx={92} cy={46} r={9} fill={WHITE} />
      </Svg>
    </View>
  );
}

export const christmasColors = { red: RED, gold: GOLD };
