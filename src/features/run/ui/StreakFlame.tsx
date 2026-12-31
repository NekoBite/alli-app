import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { colors, palette } from '@/theme';
import { flameStage } from '../flame';

const OUTER = 'M50 6C56 28 82 40 82 70C82 94 67 112 50 112C33 112 18 94 18 70C18 54 28 46 33 34C37 44 42 47 45 46C49 36 46 20 50 6Z';
const MIDDLE = 'M51 40C55 54 70 60 70 80C70 97 61 108 50 108C39 108 30 97 30 82C30 70 38 66 42 56C45 62 48 63 50 60C52 54 50 47 51 40Z';
const CORE = 'M50 72C53 80 61 84 61 93C61 102 56 107 50 107C44 107 39 102 39 94C39 86 47 82 50 72Z';

/** Share of the box the flame fills at each stage; 0 is an ember that is out. */
const FILL = [0.52, 0.56, 0.68, 0.8, 0.9, 1] as const;

/** The day streak as a flame: small on the first day, taller at 3, 7, 14 and 30, grey when there is none. */
export function StreakFlame({ days, size = 72 }: { days: number; size?: number }) {
  const stage = flameStage(days);
  const lit = stage > 0;
  const still = useReducedMotion();
  const focused = useIsFocused();
  const grow = useSharedValue(still ? FILL[stage]! : 0.3);
  const sway = useSharedValue(0);
  useEffect(() => {
    grow.value = still ? FILL[stage]! : withSpring(FILL[stage]!, { damping: 9, stiffness: 90 });
  }, [grow, stage, still]);
  useEffect(() => {
    if (!lit || still || !focused) return;
    const beat = { duration: 420, easing: Easing.inOut(Easing.sin) };
    sway.value = withRepeat(withSequence(withTiming(1, beat), withTiming(-0.7, beat), withTiming(0.4, beat), withTiming(0, beat)), -1);
    return () => cancelAnimation(sway);
  }, [sway, lit, still, focused]);

  // Both hold the foot of the flame in place, so it licks upwards instead of bobbing.
  const body = useAnimatedStyle(() => ({
    transformOrigin: 'bottom',
    transform: [{ scale: grow.value }, { scaleY: 1 + sway.value * 0.05 }, { skewX: `${sway.value * 3}deg` }],
  }));
  const inner = useAnimatedStyle(() => ({
    transformOrigin: 'bottom',
    transform: [{ scaleY: 1 - sway.value * 0.09 }, { skewX: `${-sway.value * 4}deg` }],
  }));

  return (
    <View style={{ width: size, height: size * 1.16, justifyContent: 'flex-end' }} accessibilityLabel={lit ? `${days} day streak` : 'No streak yet'}>
      <Animated.View style={[{ width: size, height: size * 1.16 }, body]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 116">
          <Path d={OUTER} fill={lit ? (stage >= 4 ? palette.red : palette.orange) : colors.track} />
        </Svg>
        {lit ? (
          <Animated.View style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }, inner]}>
            <Svg width="100%" height="100%" viewBox="0 0 100 116">
              <Path d={MIDDLE} fill={stage >= 4 ? palette.orange : palette.amber} />
              {stage >= 2 ? <Path d={CORE} fill="#FFF3C4" /> : null}
            </Svg>
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
}
