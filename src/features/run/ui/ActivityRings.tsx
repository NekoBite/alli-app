import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/components';
import { colors, fonts, palette, themed } from '@/theme';
import { formatPoints } from '@/utils/format';

import { RingBurst } from './RingBurst';

type Props = {
  steps: number;
  stepGoal: number;
  activeMinutes: number;
  minuteGoal: number;
  size?: number;
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * The live-run rings (2.3): outer = steps toward the daily goal (brand green), inner = active
 * minutes toward the day's target (the kit's orange). A dot marks each ring's start; the head sits
 * at the live position. Past 100% a ring stays full. A ring that closes while it is being watched
 * throws sparks, once; one that was already full when the screen opened does not.
 */
export function ActivityRings({ steps, stepGoal, activeMinutes, minuteGoal, size = 260 }: Props) {
  const outerW = 18;
  const innerW = 12;
  const c = size / 2;
  const rOuter = c - outerW / 2 - 2;
  const rInner = rOuter - outerW / 2 - innerW / 2 - 8;
  const outer = Math.min(1, steps / stepGoal);
  const inner = Math.min(1, activeMinutes / minuteGoal);

  const still = useReducedMotion();
  const pop = useSharedValue(1);
  const outerBursts = useClosings(outer >= 1);
  const innerBursts = useClosings(inner >= 1);
  const bursts = outerBursts + innerBursts;
  useEffect(() => {
    if (bursts > 0 && !still) pop.value = withSequence(withTiming(1.06, { duration: 160 }), withSpring(1, { damping: 7, stiffness: 140 }));
  }, [bursts, pop, still]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  return (
    <Animated.View
      style={[{ width: size, height: size }, popStyle]}
      accessibilityLabel={`${formatPoints(steps)} of ${formatPoints(stepGoal)} steps, ${Math.round(activeMinutes)} of ${minuteGoal} active minutes`}
    >
      <Svg width={size} height={size}>
        <Ring c={c} r={rOuter} width={outerW} fraction={outer} stroke={colors.primary} still={still} />
        <Ring c={c} r={rInner} width={innerW} fraction={inner} stroke={palette.orange} still={still} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={styles.steps}>{formatPoints(steps)}</Text>
        <Text variant="data" color={colors.textDim}>
          <Text variant="data" color={colors.accent}>●</Text> Steps{' '}
          <Text variant="data" color={colors.textFaint}>
            / {formatPoints(stepGoal)}
          </Text>
        </Text>
        <Text variant="data" color={palette.orange} style={styles.minutes}>
          ● {Math.round(activeMinutes)} / {minuteGoal} min
        </Text>
      </View>
      {still || outerBursts === 0 ? null : <RingBurst key={`o${outerBursts}`} size={size} from={rOuter} />}
      {still || innerBursts === 0 ? null : <RingBurst key={`i${innerBursts}`} size={size} from={rInner} />}
    </Animated.View>
  );
}

/** How many times `closed` has turned true since the first render. */
function useClosings(closed: boolean): number {
  const [seen, setSeen] = useState({ closed, count: 0 });
  if (seen.closed !== closed) setSeen({ closed, count: seen.count + (closed ? 1 : 0) });
  return seen.count;
}

function Ring({ c, r, width, fraction, stroke, still }: { c: number; r: number; width: number; fraction: number; stroke: string; still: boolean }) {
  const length = 2 * Math.PI * r;
  const p = useSharedValue(fraction);
  useEffect(() => {
    p.value = still ? fraction : withTiming(fraction, { duration: 500, easing: Easing.out(Easing.quad) });
  }, [p, fraction, still]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - p.value) }));
  const head = useAnimatedProps(() => {
    const angle = p.value * 2 * Math.PI - Math.PI / 2;
    return { cx: c + r * Math.cos(angle), cy: c + r * Math.sin(angle) };
  });
  return (
    <>
      <Circle cx={c} cy={c} r={r} stroke={colors.track} strokeWidth={width} fill="none" />
      {fraction > 0 ? (
        <AnimatedCircle
          cx={c}
          cy={c}
          r={r}
          stroke={stroke}
          strokeWidth={width}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${length} ${length}`}
          transform={`rotate(-90 ${c} ${c})`}
          animatedProps={arc}
        />
      ) : null}
      <Circle cx={c} cy={c - r} r={width / 4} fill={colors.surface} opacity={0.7} />
      {fraction > 0 ? <AnimatedCircle r={width / 2 - 1} fill={stroke} stroke={colors.surface} strokeWidth={2} animatedProps={head} /> : null}
    </>
  );
}

const styles = themed(() => ({
  center: { alignItems: 'center', justifyContent: 'center', gap: 4 },
  steps: { fontFamily: fonts.bold, fontSize: 48, lineHeight: 58, color: colors.text },
  minutes: { marginTop: 2 },
}));
