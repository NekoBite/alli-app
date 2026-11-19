import { View } from 'react-native';

import { useInPreview } from '@/components';
import { radius } from '@/theme';
import { PALETTES, seasonFor } from './palette';
import { SkiaWeb } from './skiaWeb';
import type { TreeStageProps } from './TreeStageCanvas';
import { TreeStageFallback } from './TreeStageFallback';

// A dynamic import, so Skia and the scene load only once CanvasKit is ready, and only for members who
// open the Garden.
const loadCanvas = () => import('./TreeStageCanvas');

/**
 * Web build of the stage: the same Skia scene as on phones, drawn through CanvasKit.
 * - Until CanvasKit has downloaded, an empty sky the size of the scene holds its place.
 * - A browser that cannot run CanvasKit gets the fallback in words.
 * - Behind a "Coming soon" cover (the live site, until the Garden launches) the sky is all it draws,
 *   so nobody downloads 8 MB for a blurred preview.
 */
export function TreeStage(props: TreeStageProps) {
  const inPreview = useInPreview();
  const { season = seasonFor(), height = 320 } = props;
  const sky = (
    <View
      accessibilityLabel="Loading the garden"
      style={{ width: '100%', height, borderRadius: radius.lg, backgroundColor: PALETTES[season].sky }}
    />
  );
  if (inPreview) return sky;
  return <SkiaWeb load={loadCanvas} props={props} loading={sky} failed={<TreeStageFallback {...props} />} />;
}

export type { TreeStageProps };
