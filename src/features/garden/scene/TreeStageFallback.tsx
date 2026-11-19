import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components';
import { colors, radius, spacing } from '@/theme';
import { PALETTES, seasonFor } from './palette';
import type { TreeStageProps } from './TreeStageCanvas';

/**
 * What a browser that cannot run CanvasKit shows instead of the scene: the tree's state in words. It
 * still takes the taps. Garden v2 replaces this with the artist's still image for each growth stage.
 */
export function TreeStageFallback({
  view,
  season = seasonFor(),
  height = 320,
  popped = 0,
  onTapTree,
  onTapSparkle,
}: TreeStageProps) {
  const palette = PALETTES[season];
  const sparkles = Math.max(0, view.sparkles - popped);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => (sparkles > 0 ? onTapSparkle?.({ index: 0, x: 0, y: 0, r: 0 }) : onTapTree?.())}
      style={[styles.frame, { height, backgroundColor: palette.sky }]}
    >
      <Text variant="heading" color={colors.bg}>
        {view.seed.name} · {view.health}
      </Text>
      <Text variant="caption" color={colors.bg}>
        {sparkles > 0 ? `${sparkles} sparkles waiting, tap to collect` : 'Tap to give it sun'}
        {" · this browser can't draw the garden scene"}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    borderRadius: radius.lg,
    padding: spacing.lg,
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
});
