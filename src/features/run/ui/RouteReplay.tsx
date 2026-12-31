import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors, radius, themed } from '@/theme';
import { fitRoute, type RoutePoint } from '../route';
import { REPLAY_MS } from './useCountUp';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const W = 320;
const H = 190;
const PAD = 24;

/** The finished route drawing itself from start to end, with a ring going out where it stops. Nothing without a route. */
export function RouteReplay({ track }: { track: readonly RoutePoint[] }) {
  const still = useReducedMotion();
  const route = useMemo(() => fitRoute(track, W, H, PAD), [track]);
  const p = useSharedValue(still ? 1 : 0);
  const ping = useSharedValue(0);
  useEffect(() => {
    if (still) {
      p.value = 1;
      return;
    }
    p.value = 0;
    p.value = withTiming(1, { duration: REPLAY_MS, easing: Easing.inOut(Easing.cubic) });
    ping.value = withDelay(REPLAY_MS, withSequence(withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 0 })));
  }, [p, ping, still, route]);

  const { xs, ys, at, total } = route ?? { xs: [0, 0], ys: [0, 0], at: [0, 1], total: 1 };
  const line = useAnimatedProps(() => ({ strokeDashoffset: total * (1 - p.value) }));
  const head = useAnimatedProps(() => {
    const want = total * p.value;
    let i = 1;
    while (i < at.length - 1 && at[i]! < want) i += 1;
    const f = Math.min(1, Math.max(0, (want - at[i - 1]!) / (at[i]! - at[i - 1]! || 1)));
    return { cx: xs[i - 1]! + (xs[i]! - xs[i - 1]!) * f, cy: ys[i - 1]! + (ys[i]! - ys[i - 1]!) * f };
  });
  const ring = useAnimatedProps(() => ({ r: 8 + ping.value * 22, opacity: ping.value === 0 ? 0 : 0.7 * (1 - ping.value) }));

  if (!route) return null;
  return (
    <View style={styles.box} accessibilityLabel="The route of this run">
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
        <Path d={route.d} stroke={colors.track} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <AnimatedPath
          d={route.d}
          stroke={colors.primary}
          strokeWidth={6}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`${total} ${total}`}
          animatedProps={line}
        />
        <Circle cx={xs[0]} cy={ys[0]} r={6} fill={colors.surface} stroke={colors.primary} strokeWidth={3} />
        <AnimatedCircle cx={xs[xs.length - 1]} cy={ys[ys.length - 1]} fill="none" stroke={colors.primary} strokeWidth={3} animatedProps={ring} />
        <AnimatedCircle r={8} fill={colors.primary} stroke={colors.surface} strokeWidth={3} animatedProps={head} />
      </Svg>
    </View>
  );
}

const styles = themed(() => ({
  box: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, marginBottom: 14, paddingVertical: 8 },
}));
