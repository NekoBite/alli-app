import { CANOPY, spread, TREE_BOX, type TreeKind } from '@/features/garden/art/trees';
import { MAX_FRUIT_SHOWN } from './rules';

/** The measures of a tree's landscape at a page width. The scene, the arrows beside it and the flying fruit share them. */
export function sceneSize(width: number) {
  const height = Math.min(Math.round(width * 0.76), 380);
  const treeHeight = height * 0.93;
  return { height, treeHeight, treeWidth: (TREE_BOX[2] * treeHeight) / TREE_BOX[3], unit: treeHeight / TREE_BOX[3] };
}

/** Where a tree's fruit hang, in the tree's own drawing. Fixed places, so a tree never reshuffles. */
export const fruitSpots = (kind: TreeKind) => spread(CANOPY[kind], MAX_FRUIT_SHOWN, 5, 34);

export type Point = { x: number; y: number };

/** At most this many fruit fly, however many were picked up. */
export const MAX_FLYING = 5;
/** One fruit's way from the tree to the total, and how far apart they set off. */
export const FLIGHT_MS = 750;
export const FLIGHT_GAP_MS = 110;
/** The new total and what was added stay in view this long before the popup. */
const LOOK_MS = 550;

export const landedMs = (count: number) => FLIGHT_MS + Math.max(0, count - 1) * FLIGHT_GAP_MS;
/** From the first fruit leaving the tree to the popup. */
export const flightMs = (count: number) => landedMs(count) + LOOK_MS;

/** Where the fruit set off, on a page `width` wide with the scene at its top: their places on the tree, or a seed's basket. */
export function flightStarts(kind: TreeKind, seed: boolean, width: number, count: number): Point[] {
  const { height, treeHeight, treeWidth, unit } = sceneSize(width);
  const flying = Math.min(MAX_FLYING, Math.max(0, count));
  if (seed) return Array.from({ length: flying }, (_, i) => ({ x: width / 2 + height * 0.42 + (i % 3) * 10, y: height * 0.8 }));
  return fruitSpots(kind)
    .slice(0, flying)
    .map(([x, y]) => ({ x: (width - treeWidth) / 2 + (x - TREE_BOX[0]) * unit, y: height - treeHeight + (y - TREE_BOX[1]) * unit }));
}

const STEPS = 12;

/** Points of one fruit's way: up off the tree, over, and down into the total, slow at both ends. */
export function flightPath(from: Point, to: Point): (Point & { at: number; scale: number; opacity: number })[] {
  const bend = { x: from.x + (to.x - from.x) * 0.75, y: from.y - 60 };
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const at = i / STEPS;
    const p = at * at * (3 - 2 * at);
    const q = 1 - p;
    const on = (a: number, b: number, c: number) => q * q * a + 2 * q * p * b + p * p * c;
    return { at, x: on(from.x, bend.x, to.x), y: on(from.y, bend.y, to.y), scale: 1.1 - 0.5 * p, opacity: i === 0 || i === STEPS ? 0 : 1 };
  });
}
