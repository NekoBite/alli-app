import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { palette } from '@/theme';

const DOTS = 24;
const TINTS = [palette.amber, palette.orange, palette.leaf, palette.blue, palette.red];

/** One throw of sparks off a ring of radius `from`, in the middle of a `size` box. Mount it to play it. */
export function RingBurst({ size, from }: { size: number; from: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 1300, easing: Easing.out(Easing.cubic) });
  }, [p]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: DOTS }, (_, i) => (
        <Spark key={i} index={i} p={p} centre={size / 2} from={from} />
      ))}
    </View>
  );
}

function Spark({ index, p, centre, from }: { index: number; p: SharedValue<number>; centre: number; from: number }) {
  const angle = (index / DOTS) * 2 * Math.PI;
  const side = 8 + (index % 3) * 4;
  const reach = 30 + ((index * 7) % 5) * 10;
  const style = useAnimatedStyle(() => {
    const r = from + reach * p.value;
    return {
      opacity: p.value < 0.8 ? 1 : 1 - (p.value - 0.8) / 0.2,
      transform: [
        { translateX: centre + Math.cos(angle) * r - side / 2 },
        { translateY: centre + Math.sin(angle) * r - side / 2 },
        { rotate: `${p.value * 220}deg` },
        { scale: 1 - 0.4 * p.value },
      ],
    };
  });
  return (
    <Animated.View
      style={[{ position: 'absolute', left: 0, top: 0, width: side, height: side, borderRadius: index % 2 ? side : 2, backgroundColor: TINTS[index % TINTS.length] }, style]}
    />
  );
}
