import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { Icon, Logo, Text } from '@/components';
import { colors, radius, spacing, themed } from '@/theme';

import { type Accessory } from './Decor';

/**
 * The pieces of the front page's hero. Every loop here uses transform and opacity only, and every piece shows a still
 * version when the visitor has asked for reduced motion.
 */

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Slow drifting glows of brand green behind the hero. Decoration only. */
export function Aurora({ width, height }: { width: number; height: number }) {
  const still = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    t.value = withRepeat(withTiming(1, { duration: 14000, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [still, t]);

  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -40 + t.value * 80 }, { translateY: t.value * 30 }] }));
  const b = useAnimatedStyle(() => ({ transform: [{ translateX: 50 - t.value * 100 }, { translateY: 20 - t.value * 40 }] }));
  const blob = Math.max(width, height) * 0.9;

  return (
    <View pointerEvents="none" style={[styles.fill, { overflow: 'hidden' }]} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[{ position: 'absolute', left: -blob * 0.35, top: -blob * 0.3 }, a]}>
        <Glow id="aurora-a" size={blob} color={colors.primary} opacity={0.28} />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', right: -blob * 0.4, top: height * 0.15 }, b]}>
        <Glow id="aurora-b" size={blob * 0.8} color={colors.primaryLight} opacity={0.18} />
      </Animated.View>
    </View>
  );
}

function Glow({ id, size, color, opacity }: { id: string; size: number; color: string; opacity: number }) {
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={opacity} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * The logo in the middle of a running track: the track draws itself once, a runner dot laps it, and two rings pulse
 * out from the logo. A theme's `accessory` (a hat, a bow tie…) is placed on it.
 */
export function LogoHalo({ size, accessory }: { size: number; accessory?: Accessory }) {
  const still = useReducedMotion();
  const box = size * 2;
  const r = box / 2 - 4;
  const lap = 2 * Math.PI * r;

  const draw = useSharedValue(still ? 1 : 0);
  const spin = useSharedValue(0);
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (still) {
      draw.value = 1;
      return;
    }
    draw.value = withTiming(1, { duration: 1600, easing: Easing.out(Easing.cubic) });
    spin.value = withDelay(1600, withRepeat(withTiming(1, { duration: 4200, easing: Easing.linear }), -1));
    pulse.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.out(Easing.quad) }), -1);
  }, [still, draw, spin, pulse]);

  const track = useAnimatedProps(() => ({ strokeDashoffset: lap * (1 - draw.value) }));
  const runner = useAnimatedStyle(() => ({ opacity: draw.value >= 1 ? 1 : 0, transform: [{ rotate: `${spin.value * 360}deg` }] }));
  const ring1 = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - pulse.value), transform: [{ scale: 1 + pulse.value * 0.7 }] }));
  const ring2 = useAnimatedStyle(() => {
    const p = (pulse.value + 0.5) % 1;
    return { opacity: 0.45 * (1 - p), transform: [{ scale: 1 + p * 0.7 }] };
  });
  const ringStyle = { position: 'absolute' as const, width: size, height: size, borderRadius: size * 0.22, borderWidth: 2, borderColor: colors.primary };

  return (
    <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
      <View pointerEvents="none" style={styles.fill} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={box} height={box}>
          <Circle cx={box / 2} cy={box / 2} r={r} stroke={colors.border} strokeWidth={2} fill="none" />
          <AnimatedCircle
            cx={box / 2}
            cy={box / 2}
            r={r}
            stroke={colors.primary}
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${lap} ${lap}`}
            animatedProps={track}
            transform={`rotate(-90 ${box / 2} ${box / 2})`}
          />
        </Svg>
        {still ? null : (
          <Animated.View style={[styles.fill, runner]}>
            <View style={[styles.runner, { left: box / 2 - 6, top: -2 }]} />
          </Animated.View>
        )}
      </View>
      {still ? null : (
        <>
          <Animated.View pointerEvents="none" style={[ringStyle, ring1]} />
          <Animated.View pointerEvents="none" style={[ringStyle, ring2]} />
        </>
      )}
      <View style={styles.logoShadow}>
        <Logo size={size} />
      </View>
      {accessory ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: size,
            height: size,
            alignItems: 'center',
            justifyContent: 'center',
            // Centred on: the top-right corner, the top edge's middle, or the bottom edge's middle.
            left: box / 2 - size / 2 + (accessory.at === 'corner' ? size * 0.42 : 0),
            top: box / 2 - size / 2 + (accessory.at === 'corner' ? -size * 0.52 : accessory.at === 'top' ? -size * 0.7 : size * 0.52),
          }}
        >
          {accessory.draw(size)}
        </View>
      ) : null}
    </View>
  );
}

/** One line that changes every few seconds, sliding up into place. Still: the first line only. */
export function RotatingLine({ lines, color }: { lines: readonly string[]; color: string }) {
  const still = useReducedMotion();
  const [i, setI] = useState(0);
  const show = useSharedValue(1);

  useEffect(() => {
    if (still || lines.length < 2) return;
    const id = setInterval(() => {
      show.value = withTiming(0, { duration: 250 });
      setTimeout(() => {
        setI((n) => (n + 1) % lines.length);
        show.value = withTiming(1, { duration: 350, easing: Easing.out(Easing.cubic) });
      }, 260);
    }, 2800);
    return () => clearInterval(id);
  }, [still, lines.length, show]);

  const style = useAnimatedStyle(() => ({ opacity: show.value, transform: [{ translateY: (1 - show.value) * 10 }] }));
  return (
    <Animated.View style={style} accessibilityLiveRegion="none">
      <Text variant="heading" center color={color}>
        {lines[still ? 0 : i]}
      </Text>
    </Animated.View>
  );
}

/** Days, hours, minutes and seconds to midnight on 1 January (the visitor's own clock), then "Happy New Year". */
export function NewYearCountdown() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const d = new Date(now);
  // From 27 December the count is to the coming 1 January; from 1 January it is the year just begun.
  const year = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
  const left = new Date(year, 0, 1).getTime() - now;
  const pad = (n: number) => String(n).padStart(2, '0');
  const text =
    left > 0
      ? `${Math.floor(left / 86_400_000)}d ${pad(Math.floor(left / 3_600_000) % 24)}h ${pad(Math.floor(left / 60_000) % 60)}m ${pad(Math.floor(left / 1000) % 60)}s to ${year}`
      : `Happy New Year ${year}!`;
  return (
    <View style={styles.countdown} accessibilityRole="timer" accessibilityLabel={left > 0 ? `Countdown to ${year}` : text}>
      <Text variant="dataStrong" color={colors.accent}>
        {text}
      </Text>
    </View>
  );
}

/** A number that counts up from zero once it is known. Still: the number at once. */
function useCountUp(target: number, ms = 1200): number {
  const still = useReducedMotion();
  const [p, setP] = useState(0);
  useEffect(() => {
    if (still) return;
    let raf = 0;
    const start = Date.now();
    const tick = () => {
      const q = Math.min(1, (Date.now() - start) / ms);
      setP(q);
      if (q < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, still]);
  return still ? target : target * (1 - Math.pow(1 - p, 3));
}

export type Stat = { value: number; decimals?: number; suffix?: string; label: string };

/** A row of live figures. Only ever fed from the server's own settings, never made-up numbers. */
export function LiveStats({ stats }: { stats: Stat[] }) {
  return (
    <View style={styles.stats}>
      {stats.map((s) => (
        <StatCell key={s.label} stat={s} />
      ))}
    </View>
  );
}

function StatCell({ stat }: { stat: Stat }) {
  const n = useCountUp(stat.value);
  const shown = n.toFixed(stat.decimals ?? 0);
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${stat.value.toFixed(stat.decimals ?? 0)}${stat.suffix ?? ''} ${stat.label}`}>
      <Text variant="title" color={colors.accent}>
        {shown}
        {stat.suffix ? <Text variant="bodyStrong" color={colors.accent}>{stat.suffix}</Text> : null}
      </Text>
      <Text variant="caption" color={colors.textDim} center>
        {stat.label}
      </Text>
    </View>
  );
}

/** A light sweep across its child every few seconds, for the main call to action. */
export function Shimmer({ children, style }: { children: React.ReactNode; style?: object }) {
  const still = useReducedMotion();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (still || !w) return;
    x.value = withRepeat(withSequence(withTiming(0, { duration: 0 }), withDelay(2400, withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }))), -1);
  }, [still, w, x]);
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: -90 + x.value * (w + 180) }, { skewX: '-20deg' }] }));
  return (
    <View style={[{ borderRadius: radius.pill, overflow: 'hidden' }, style]} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
      {children}
      {still || !w ? null : (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 70 }, sweep]}>
          <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
        </Animated.View>
      )}
    </View>
  );
}

/** "See how it works" with a gently bouncing chevron. */
export function ScrollCue({ onPress }: { onPress: () => void }) {
  const still = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    y.value = withRepeat(withSequence(withTiming(6, { duration: 600, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 600, easing: Easing.inOut(Easing.quad) })), -1);
  }, [still, y]);
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.cue}>
      <Text variant="captionStrong" color={colors.textDim}>
        See how it works
      </Text>
      <Animated.View style={bob}>
        <Icon name="chevronDown" size={20} color={colors.accent} />
      </Animated.View>
    </Pressable>
  );
}

const styles = themed(() => ({
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  runner: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primaryLight,
    shadowColor: colors.primary,
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  logoShadow: {
    borderRadius: 24,
    shadowColor: colors.primary,
    shadowOpacity: 0.55,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 0 },
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 560,
    width: '100%',
  },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  countdown: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.primary },
  cue: { alignItems: 'center', gap: 2, paddingVertical: spacing.xs },
}));
