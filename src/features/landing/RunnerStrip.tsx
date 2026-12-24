import { useIsFocused } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { radius, spacing, themed } from '@/theme';

import { Scene } from './Scene';
import { useSeason } from './useSeason';

/** The season's picture on the live-run screen: its characters move while the member runs and wait while the run is paused. */
export function RunnerStrip({ running }: { running: boolean }) {
  const { theme } = useSeason();
  const focused = useIsFocused();
  const [width, setWidth] = useState(0);
  if (!theme) return null;
  const height = Math.round(Math.min(200, Math.max(92, width * 0.16)));
  return (
    <View style={[styles.strip, { height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Scene picture={theme.picture} width={width} height={height} active={running && focused} />
    </View>
  );
}

const styles = themed(() => ({
  strip: { marginTop: spacing.md, borderRadius: radius.lg, overflow: 'hidden' },
}));
