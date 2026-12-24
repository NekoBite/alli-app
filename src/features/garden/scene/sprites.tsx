import { Circle, Group, Line, LinearGradient, Oval, Paint, Path, Rect, RoundedRect, Skia, vec } from '@shopify/react-native-skia';
import { useMemo } from 'react';

import type { Health } from '../types';
import {
  DEAD_TINT,
  OUTLINE,
  PREMIUM_ACCENT,
  SPARKLE,
  SPARKLE_GLOW,
  type Season,
  type SeasonPalette,
} from './palette';
import { grassPath, starPath, trianglePath } from './shapes';
import { bareTree, firTree, leafyTree, saplingLayers, sproutLayers, type Layer } from '../art/trees';

/**
 * The plants. Each sprite draws with its base at the origin in sketch units (a
 * full tree is about 230 tall); the scene positions and scales them. The trees
 * are the painted layers of `../art/trees.ts`; the flowers of the sprout stage
 * and the ground come from the Garden Project sketch, with a soft outline
 * (`<Outlined>`: filled, then stroked).
 */

const STROKE = 2;

function Outlined({ fill }: { fill: string }) {
  return (
    <>
      <Paint color={fill} />
      <Paint color={OUTLINE} style="stroke" strokeWidth={STROKE} />
    </>
  );
}

function Blob({ cx, cy, r, fill }: { cx: number; cy: number; r: number; fill: string }) {
  return (
    <Circle cx={cx} cy={cy} r={r}>
      <Outlined fill={fill} />
    </Circle>
  );
}

/** A filled circle with no outline — the sketch's `strokeWeight(0)` highlights. */
function Soft({ cx, cy, r, fill }: { cx: number; cy: number; r: number; fill: string }) {
  return <Circle cx={cx} cy={cy} r={r} color={fill} />;
}

/** The painted layers of `art/trees.ts`. */
function Layers({ layers }: { layers: readonly Layer[] }) {
  const shapes = useMemo(
    () => layers.flatMap((layer) => {
      const path = Skia.Path.MakeFromSVGString(layer.d);
      return path ? [{ layer, path, bounds: path.getBounds() }] : [];
    }),
    [layers],
  );
  return (
    <>
      {shapes.map(({ layer: { fill, stroke, width = 1, opacity = 1 }, path, bounds }, i) => (
        <Group key={i} opacity={opacity}>
          {typeof fill === 'string' ? <Path path={path} color={fill} /> : null}
          {fill && typeof fill !== 'string' ? (
            <Path path={path}>
              <LinearGradient start={vec(0, bounds.y)} end={vec(0, bounds.y + bounds.height)} colors={[...fill]} />
            </Path>
          ) : null}
          {stroke ? <Path path={path} color={stroke} style="stroke" strokeWidth={width} strokeCap="round" strokeJoin="round" /> : null}
        </Group>
      ))}
    </>
  );
}

type SpriteProps = { palette: SeasonPalette; season: Season };

// --- ground -------------------------------------------------------------

export function SoilMound({ palette }: SpriteProps) {
  return (
    <Oval x={-10} y={-5} width={20} height={10}>
      <Outlined fill={palette.soil} />
    </Oval>
  );
}

export function GrassTuft({ palette, lean }: SpriteProps & { lean: 1 | -1 }) {
  return (
    <Path path={grassPath(0, 0, 1, lean)}>
      <Outlined fill={palette.grass} />
    </Path>
  );
}

// --- growth stages ------------------------------------------------------

/** Just planted: a mound and the first two leaves. */
export function Seedling({ palette, season }: SpriteProps) {
  // Winter's leaf is the fir's dark green and spring's the blossom's pink: a new shoot is fresh green in both.
  return <Layers layers={sproutLayers(season === 'summer' || season === 'autumn' ? palette.leaf : undefined)} />;
}

/**
 * The sketch's flower, one per season: petals in spring, corn in summer,
 * a pumpkin in autumn and a snowman in winter.
 */
export function Sprout({ palette, season, petal }: SpriteProps & { petal: string }) {
  const size = 30;
  const petalSize = size / 2;
  const spacing = petalSize / 2;

  if (season === 'spring') {
    const y = -size;
    return (
      <Group>
        <SoilMound palette={palette} season={season} />
        <Line p1={{ x: 0, y: 0 }} p2={{ x: 0, y }} color={OUTLINE} strokeWidth={STROKE} />
        <Blob cx={-spacing} cy={y - spacing} r={petalSize / 2} fill={petal} />
        <Blob cx={spacing} cy={y - spacing} r={petalSize / 2} fill={petal} />
        <Blob cx={-spacing} cy={y + spacing} r={petalSize / 2} fill={petal} />
        <Blob cx={spacing} cy={y + spacing} r={petalSize / 2} fill={petal} />
        <Blob cx={0} cy={y} r={petalSize / 2} fill="#fffa73" />
      </Group>
    );
  }

  if (season === 'summer') {
    const y = -size;
    return (
      <Group>
        <SoilMound palette={palette} season={season} />
        <Line p1={{ x: 0, y: 0 }} p2={{ x: 0, y }} color={OUTLINE} strokeWidth={STROKE} />
        <Oval x={-8} y={y - 12} width={16} height={24}>
          <Outlined fill="#75B560" />
        </Oval>
        <Oval x={-spacing - 12} y={y - 4} width={16} height={9}>
          <Outlined fill="#75B560" />
        </Oval>
        <RoundedRect x={-8.75} y={y - spacing - 17.5} width={17.5} height={35} r={8}>
          <Outlined fill="#E7CF50" />
        </RoundedRect>
      </Group>
    );
  }

  if (season === 'autumn') {
    const s = size * 1.5;
    const p = petalSize * 1.5;
    const sp = spacing * 1.5;
    return (
      <Group>
        <Rect x={-sp / 2} y={-s - sp / 2} width={sp} height={sp}>
          <Outlined fill="#75B560" />
        </Rect>
        <Oval x={-sp - sp * 1.4} y={-p * 2} width={sp * 2.8} height={p * 2}>
          <Outlined fill="#ECAD32" />
        </Oval>
        <Oval x={sp - sp * 1.4} y={-p * 2} width={sp * 2.8} height={p * 2}>
          <Outlined fill="#ECAD32" />
        </Oval>
        <Oval x={-sp} y={-p * 2} width={sp * 2} height={p * 2}>
          <Outlined fill="#ECAD32" />
        </Oval>
      </Group>
    );
  }

  // winter: a snowman
  return (
    <Group>
      <Blob cx={0} cy={-petalSize} r={size / 2} fill="#DBFBFF" />
      <Blob cx={0} cy={-petalSize * 2.5} r={size / 2} fill="#DBFBFF" />
      <Soft cx={-spacing * 0.5} cy={-petalSize * 2.8} r={1.5} fill={OUTLINE} />
      <Soft cx={spacing * 0.5} cy={-petalSize * 2.8} r={1.5} fill={OUTLINE} />
      <Path path={trianglePath(0, -petalSize * 2.2, 0, 0)} color="#ECAD32" />
      <Path
        path={`M0 ${-petalSize * 2.7} L0 ${-petalSize * 2.2} L${-size * 0.75} ${-petalSize * 2.45} Z`}
      >
        <Outlined fill="#ECAD32" />
      </Path>
    </Group>
  );
}

/** A young tree: a slim stem and a small crown. */
export function Sapling({ palette }: SpriteProps) {
  return <Layers layers={saplingLayers(palette.leaf, palette.trunk)} />;
}

type TreeProps = SpriteProps & {
  health: Health;
  premium: boolean;
  starPoints: number;
};

/**
 * The full tree. Health changes what it wears: a wilting tree yellows and
 * sheds, a retired one stands bare in its own trunk colour, a dead one goes
 * grey. In winter it is a fir with snow on its boughs and a star on top.
 */
export function Tree({ palette, season, health, premium, starPoints }: TreeProps) {
  const dead = health === 'dead';
  const bare = dead || health === 'retired';
  const fir = season === 'winter';
  const leaf = health === 'wilting' ? palette.leafWilting : palette.leaf;
  const layers = bare ? bareTree(dead ? DEAD_TINT : palette.trunk) : fir ? firTree(leaf, palette.trunk) : leafyTree(leaf, palette.trunk);

  return (
    <Group>
      <Layers layers={layers} />
      {health === 'wilting' ? <FallenLeaves color={palette.leafWilting} /> : null}
      {health === 'retired' ? <FallenLeaves color={palette.fruit} /> : null}
      {!bare && (fir || premium) ? (
        <Path path={starPath(0, fir ? -214 : -246, 8, 19, fir ? starPoints : 5)}>
          <Outlined fill={premium ? PREMIUM_ACCENT : '#F5C451'} />
        </Path>
      ) : null}
    </Group>
  );
}

/** Leaves on the ground around the trunk: what a tree in trouble looks like from across the garden. */
function FallenLeaves({ color }: { color: string }) {
  const leaves: readonly (readonly [number, number, number])[] = [
    [-70, 6, 0.4],
    [-42, 14, -0.3],
    [38, 10, 0.6],
    [66, 4, -0.5],
    [90, 14, 0.2],
    [-95, 12, -0.6],
  ];
  return (
    <Group>
      {leaves.map(([x, y, rot]) => (
        <Group key={`${x},${y}`} transform={[{ rotate: rot }]} origin={{ x, y }}>
          <Oval x={x - 9} y={y - 4} width={18} height={8}>
            <Outlined fill={color} />
          </Oval>
        </Group>
      ))}
    </Group>
  );
}

/**
 * A sparkle: one share of the day's stars, waiting to be tapped. Drawn in
 * canvas coordinates, outside the plant's transform, so its hit area matches
 * what `sparkleSpots` reported.
 */
export function Sparkle({ x, y, r, opacity }: { x: number; y: number; r: number; opacity?: number }) {
  return (
    <Group opacity={opacity}>
      <Circle cx={x} cy={y} r={r * 1.5} color={SPARKLE_GLOW} opacity={0.35} />
      <Path path={starPath(x, y, r * 0.42, r, 4)}>
        <Outlined fill={SPARKLE} />
      </Path>
      <Circle cx={x} cy={y} r={r * 0.22} color="#FFFFFF" />
    </Group>
  );
}
