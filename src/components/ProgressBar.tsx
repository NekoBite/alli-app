import { View } from 'react-native';

import { colors, themed } from '@/theme';

type Props = {
  /** 0–1. Values outside the range are clamped. */
  progress: number;
  /** A colour other than the brand green. */
  color?: string;
  height?: number;
};

export function ProgressBar({ progress, color, height = 8 }: Props) {
  const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={[styles.track, { height, borderRadius: height / 2 }]}
    >
      <View style={{ height: '100%', width: `${pct}%`, borderRadius: height / 2, backgroundColor: color ?? colors.primary }} />
    </View>
  );
}

const styles = themed(() => ({
  track: { width: '100%', backgroundColor: colors.track, overflow: 'hidden' },
}));
