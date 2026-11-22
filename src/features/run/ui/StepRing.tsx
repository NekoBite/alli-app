import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { Text } from '@/components';
import { colors, fonts } from '@/theme';
import { formatPoints } from '@/utils/format';

type Props = {
  steps: number;
  goal: number;
  size?: number;
  /** Sits in the gap at the bottom of the ring: the kit's round play / pause button. */
  children?: ReactNode;
};

/** The ring leaves the bottom quarter open, as the kit's does. */
const SWEEP = 0.75;
const TICKS = 13;

/**
 * The kit's step gauge (Home): a 270° ring that fills with the day's steps, a faint scale inside
 * it, the count in the middle and a round button in the gap.
 */
export function StepRing({ steps, goal, size = 280, children }: Props) {
  const width = Math.round(size * 0.1);
  const c = size / 2;
  const r = c - width / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = goal > 0 ? Math.min(1, Math.max(0, steps / goal)) : 0;
  const tickOuter = r - width / 2 - 12;

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityLabel={`${formatPoints(steps)} of ${formatPoints(goal)} steps`}
    >
      <Svg width={size} height={size}>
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
          <Circle
            cx={c}
            cy={c}
            r={r}
            stroke={colors.primary}
            strokeWidth={width}
            strokeLinecap="round"
            strokeDasharray={`${circumference * SWEEP * fraction} ${circumference}`}
            fill="none"
            transform={`rotate(135 ${c} ${c})`}
          />
        ) : null}
        {Array.from({ length: TICKS }, (_, i) => {
          const angle = ((135 + (270 * i) / (TICKS - 1)) * Math.PI) / 180;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          return (
            <Line
              key={i}
              x1={c + cos * tickOuter}
              y1={c + sin * tickOuter}
              x2={c + cos * (tickOuter - 6)}
              y2={c + sin * (tickOuter - 6)}
              stroke={colors.placeholder}
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          );
        })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text variant="body" color={colors.textDim}>
          Steps
        </Text>
        <Text style={{ fontFamily: fonts.bold, fontSize: size * 0.17, lineHeight: size * 0.21 }} adjustsFontSizeToFit numberOfLines={1}>
          {formatPoints(steps)}
        </Text>
        <Text variant="body" color={colors.textDim}>
          /{formatPoints(goal)}
        </Text>
      </View>
      {children ? <View style={styles.slot}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', paddingBottom: 24 },
  slot: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
});
