import { type ReactNode, useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { Text } from '@/components';
import { hidden, loop, Sprite } from '@/features/landing/Scene';
import { SHOE, type SeasonTheme } from '@/features/landing/themes';
import { colors, fonts, useTheme } from '@/theme';
import { formatPoints } from '@/utils/format';

type Props = {
  steps: number;
  goal: number;
  size?: number;
  /** The season's theme: its colours on the ring, its bulbs on the scale and its hat on the shoe. */
  theme?: SeasonTheme | null;
  /** False holds the decoration still, e.g. while another tab is showing. */
  active?: boolean;
  /** Sits in the gap at the bottom of the ring: the kit's round play / pause button. */
  children?: ReactNode;
};

/** The ring leaves the bottom quarter open, as the kit's does. */
const SWEEP = 0.75;
const BULBS = 13;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * The step counter (Home), on the kit's 270° gauge: the ring fills with the day's steps, the ALLI shoe runs at its head, a
 * bulb on the scale lights up for every twelfth of the way, and the count is in the middle, with a round button in the gap.
 */
export function StepRing({ steps, goal, size = 280, theme, active = true, children }: Props) {
  const { scheme } = useTheme();
  const still = useReducedMotion();
  const id = useId().replace(/\W/g, '');
  const width = Math.round(size * 0.1);
  const c = size / 2;
  const r = c - width / 2 - 6;
  const circumference = 2 * Math.PI * r;
  const fraction = goal > 0 ? Math.min(1, Math.max(0, steps / goal)) : 0;
  const done = fraction >= 1;
  const bulbRing = r - width / 2 - 13;
  const glow = theme?.picture.glow ?? [colors.primaryLight, colors.primary, colors.primary];
  const lights = theme?.picture.lights ?? [colors.primary];
  const accent = theme ? theme.picture.accent[scheme === 'dark' ? 'dark' : 'light'] : colors.text;

  // The ring runs up to today's steps when it appears, and on with every step after that.
  const p = useSharedValue(still ? fraction : 0);
  useEffect(() => {
    p.value = still ? fraction : withTiming(fraction, { duration: 1400, easing: Easing.out(Easing.cubic) });
  }, [p, fraction, still]);
  const filled = useAnimatedProps(() => ({ strokeDashoffset: circumference * SWEEP * (1 - p.value) }));
  const shoeSize = Math.round(size * 0.17);
  const runner = useAnimatedStyle(() => {
    const angle = ((135 + 270 * p.value) * Math.PI) / 180;
    return { transform: [{ translateX: c + Math.cos(angle) * r - shoeSize * 0.62 }, { translateY: c + Math.sin(angle) * r - shoeSize * 0.62 }] };
  });

  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`${formatPoints(steps)} of ${formatPoints(goal)} steps`}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={`ring-${id}`} x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={glow[0]} />
            <Stop offset="0.55" stopColor={glow[1]} />
            <Stop offset="1" stopColor={glow[2]} />
          </LinearGradient>
        </Defs>
        <Circle
          cx={c}
          cy={c}
          r={r}
          stroke={colors.track}
          strokeWidth={width}
          strokeLinecap="round"
          strokeDasharray={`${circumference * SWEEP} ${circumference}`}
          fill="none"
          transform={`rotate(135 ${c} ${c})`}
        />
        {fraction > 0 ? (
          <AnimatedCircle
            cx={c}
            cy={c}
            r={r}
            stroke={`url(#ring-${id})`}
            strokeWidth={width}
            strokeLinecap="round"
            strokeDasharray={`${circumference * SWEEP} ${circumference}`}
            animatedProps={filled}
            fill="none"
            transform={`rotate(135 ${c} ${c})`}
          />
        ) : null}
      </Svg>

      <View pointerEvents="none" style={StyleSheet.absoluteFill} {...hidden}>
        {Array.from({ length: BULBS }, (_, i) => {
          const angle = ((135 + (270 * i) / (BULBS - 1)) * Math.PI) / 180;
          const lit = fraction > 0 && fraction >= i / (BULBS - 1);
          const color = lights[i % lights.length] ?? colors.primary;
          return (
            <Animated.View
              key={i}
              style={[
                styles.bulb,
                { left: c + Math.cos(angle) * bulbRing - 4, top: c + Math.sin(angle) * bulbRing - 4, backgroundColor: lit ? color : colors.track },
                lit ? { boxShadow: `0 0 8px ${color}` } : null,
                lit && !still ? loop({ frames: { from: { opacity: 1, transform: [{ scale: 1.15 }] }, to: { opacity: 0.55, transform: [{ scale: 0.85 }] } }, ms: 900, gone: (i * 290) % 1800, back: true, ease: 'ease-in-out' }, active) : null,
              ]}
            />
          );
        })}
      </View>

      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text variant="body" color={colors.textDim}>
          {done ? 'Goal reached' : 'Steps'}
        </Text>
        <Text style={{ fontFamily: fonts.bold, fontSize: size * 0.17, lineHeight: size * 0.21 }} color={accent} adjustsFontSizeToFit numberOfLines={1}>
          {formatPoints(steps)}
        </Text>
        <Text variant="body" color={colors.textDim}>
          /{formatPoints(goal)}
        </Text>
      </View>

      <Animated.View pointerEvents="none" style={[styles.runner, runner]} {...hidden}>
        <Animated.View
          style={still ? null : loop({ frames: { from: { transform: [{ translateY: 2 }, { rotate: '4deg' }] }, to: { transform: [{ translateY: -shoeSize * 0.16 }, { rotate: '-8deg' }] } }, ms: 330, back: true, ease: 'ease-out' }, active)}
        >
          <Sprite name={SHOE[theme?.id ?? 'plain']} height={shoeSize} />
        </Animated.View>
      </Animated.View>

      {children ? <View style={styles.slot}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', paddingBottom: 24 },
  bulb: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  runner: { position: 'absolute', left: 0, top: 0 },
  slot: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
});
