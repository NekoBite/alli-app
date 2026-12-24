/**
 * The garden's trees and fruit, drawn in code as layers of paths, so the same art works in react-native-svg (the orchard,
 * `TreeArt.tsx`) and in Skia (the tree stage). Every plant stands on the origin and grows up (negative y); a full tree is
 * about 240 units tall. Pure and deterministic: a tree looks the same each time it is drawn.
 */
export type Layer = {
  d: string;
  /** One colour, or a gradient from the top of the shape to its bottom. */
  fill?: string | readonly [string, string];
  stroke?: string;
  width?: number;
  opacity?: number;
  /** Which part of a tree it belongs to, for the wind: `back` leaves and `front` leaves move apart; the wood stands. */
  part?: 'back' | 'front';
};

export type TreeKind = 'apple' | 'orange' | 'mango' | 'cherry' | 'blossom' | 'diamond';

/** Where a full tree fits: x, y, width, height. */
export const TREE_BOX = [-128, -262, 256, 278] as const;

/** Leaf colours from the shade under the canopy to the sunlit top. */
export type Tones = readonly [shade: string, body: string, light: string, sun: string];

type Disc = readonly [x: number, y: number, r: number];

const n = (v: number) => String(Math.round(v * 10) / 10);

/** The same run of numbers between 0 and 1 for the same seed. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Several round clumps as one shape. */
const clumps = (discs: readonly Disc[]) => discs.map(([x, y, r]) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`).join('');

const grown = (discs: readonly Disc[], dx: number, dy: number, k: number): Disc[] => discs.map(([x, y, r]) => [x + dx, y + dy, r * k]);

/** A pointed leaf from (x, y), `l` long, turned `a` radians. */
function leaf(x: number, y: number, l: number, a: number, fat = 0.32): string {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const at = (u: number, v: number) => `${n(x + u * c - v * s)} ${n(y + u * s + v * c)}`;
  return `M${at(0, 0)}Q${at(l * 0.45, -l * fat)} ${at(l, 0)}Q${at(l * 0.45, l * fat)} ${at(0, 0)}Z`;
}

/** A five-petal flower. */
function flower(x: number, y: number, r: number, a = 0): string {
  return Array.from({ length: 5 }, (_, i) => leaf(x, y, r, a + (i * Math.PI * 2) / 5, 0.42)).join('');
}

/** Leaves around the rim of the clumps, pointing outwards, so the outline is foliage and not circles. */
function rim(discs: readonly Disc[], length: number, step: number, seed: number, droop = 0): string {
  const r = seeded(seed);
  let d = '';
  for (const [i, [x, y, radius]] of discs.entries()) {
    const count = Math.round((2 * Math.PI * radius) / step);
    for (let k = 0; k < count; k += 1) {
      const a = (k / count) * Math.PI * 2 + r() * 0.2;
      const [px, py] = [x + Math.cos(a) * radius * 0.93, y + Math.sin(a) * radius * 0.93];
      const inside = discs.some(([ox, oy, or], j) => j !== i && Math.hypot(px - ox, py - oy) < or * 0.86);
      if (!inside) d += leaf(px, py, length * (0.75 + r() * 0.5), a + (r() - 0.5) * 0.9 + (Math.cos(a) > 0 ? droop : -droop));
    }
  }
  return d;
}

/** Leaves scattered over the clumps; `up` keeps them to the sunlit upper left. */
function scatter(discs: readonly Disc[], count: number, length: number, seed: number, up: boolean, droop = 0): string {
  const r = seeded(seed);
  let d = '';
  for (let k = 0; k < count; k += 1) {
    const [x, y, radius] = discs[Math.floor(r() * discs.length)]!;
    const a = up ? Math.PI * (0.85 + r() * 0.75) : r() * Math.PI * 2;
    const far = Math.sqrt(r()) * radius * 0.84;
    d += leaf(x + Math.cos(a) * far, y + Math.sin(a) * far, length * (0.7 + r() * 0.6), a + droop + (r() - 0.5) * 1.6);
  }
  return d;
}

/** Points spread evenly over the clumps, for blossom, lights and the like. */
export function spread(discs: readonly Disc[], count: number, seed: number, apart = 14): [number, number][] {
  const r = seeded(seed);
  const out: [number, number][] = [];
  for (let tries = 0; out.length < count && tries < count * 80; tries += 1) {
    const [x, y, radius] = discs[Math.floor(r() * discs.length)]!;
    const a = r() * Math.PI * 2;
    const far = Math.sqrt(r()) * radius * 0.9;
    const p: [number, number] = [x + Math.cos(a) * far, y + Math.sin(a) * far];
    if (out.every(([ox, oy]) => Math.hypot(ox - p[0], oy - p[1]) > apart)) out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------- wood

type Wood = readonly [light: string, dark: string, line: string];
const BARK: Wood = ['#A9713F', '#6B4023', '#4A2A15'];

/** A trunk with spread roots and branches that reach into the canopy. */
function trunk([light, dark, line]: Wood): Layer[] {
  return [
    { d: 'M-34 3C-20 0 -15 -12 -13 -30C-11 -56 -12 -78 -18 -98C-24 -114 -38 -126 -52 -136L-44 -143C-30 -136 -18 -128 -10 -116C-8 -132 -10 -150 -14 -166L-4 -168C1 -150 3 -134 3 -118C12 -130 26 -140 42 -146L48 -138C34 -130 20 -118 15 -100C10 -78 11 -54 13 -30C15 -12 20 0 36 3C22 7 12 4 5 1C1 6 -5 6 -9 1C-16 5 -26 7 -34 3Z', fill: [light, dark] },
    { d: 'M5 -4C11 -22 8 -56 11 -84C13 -98 18 -110 28 -122C14 -114 6 -104 4 -88C1 -60 3 -28 -3 -2Z', fill: dark, opacity: 0.55 },
    { d: 'M-8 -20C-6 -34 -8 -48 -7 -62M-2 -40C0 -54 -2 -70 -4 -84M-10 -78C-9 -86 -12 -94 -16 -100M4 -14C5 -22 4 -28 5 -36', stroke: line, width: 1.8, opacity: 0.5 },
    { d: 'M-4 -52a5 7 0 1 0 0.1 0Z', fill: line, opacity: 0.55 },
  ];
}

const shadow = (half: number): Layer => ({ d: `M${-half} 4a${half} 9 0 1 0 ${half * 2} 0a${half} 9 0 1 0 ${-half * 2} 0Z`, fill: '#0B2A12', opacity: 0.22 });

const GRASS: Layer = {
  d: [-44, -36, -28, 27, 35, 44, 52].map((x, i) => leaf(x, 6, 12 + (i % 3) * 4, -Math.PI / 2 + (i % 2 ? 0.35 : -0.3), 0.14)).join(''),
  fill: '#4F9A3A',
};

// ---------------------------------------------------------------- canopies

const ROUND: readonly Disc[] = [[-52, -128, 44], [54, -130, 42], [0, -118, 42], [-60, -166, 38], [62, -168, 36], [0, -166, 58], [-30, -198, 38], [34, -198, 36], [2, -210, 32]];
const DOME: readonly Disc[] = [[-68, -122, 34], [70, -124, 34], [-26, -128, 44], [32, -128, 44], [-72, -156, 34], [74, -158, 32], [0, -164, 58], [-42, -186, 40], [46, -186, 38], [2, -204, 38]];
const SPREAD: readonly Disc[] = [[-78, -134, 30], [80, -136, 30], [-40, -134, 34], [40, -134, 34], [0, -140, 38], [-66, -164, 36], [68, -166, 34], [-22, -176, 44], [30, -178, 42], [4, -204, 30], [-48, -190, 26], [54, -192, 24]];

/** The clumps of each tree's canopy: where its fruit, blossom and holiday lights can sit. */
export const CANOPY: Record<TreeKind, readonly Disc[]> = { apple: ROUND, orange: ROUND, mango: DOME, cherry: SPREAD, blossom: SPREAD, diamond: ROUND };

type Foliage = { discs: readonly Disc[]; tones: Tones; leaf: number; droop?: number; seed: number };

/** Four depths of leaves: shade, body, light and sun, each a little higher and further left than the last. */
function foliage({ discs, tones: [shade, body, light, sun], leaf: size, droop = 0, seed }: Foliage): Layer[] {
  const inner = grown(discs, -3, -6, 0.86);
  const upper = grown(discs.slice(Math.floor(discs.length / 3)), -9, -13, 0.56);
  return parts([
    { d: rim(discs, size, 9, seed, droop) + clumps(discs), fill: shade },
    { d: rim(inner, size * 0.9, 10, seed + 1, droop) + clumps(inner), fill: [light, body] },
    { d: scatter(discs, 70, size * 0.95, seed + 2, false, droop), fill: shade, opacity: 0.38 },
    { d: clumps(upper), fill: light, opacity: 0.55 },
    { d: scatter(inner, 80, size, seed + 3, true, droop), fill: light },
    { d: scatter(upper, 46, size * 0.8, seed + 4, true, droop), fill: sun, opacity: 0.9 },
  ]);
}

/** The first layer is the back of the canopy, the rest its front. */
const parts = (layers: Layer[]): Layer[] => layers.map((layer, i) => ({ ...layer, part: i === 0 ? 'back' : 'front' }));
const front = (layers: Layer[]): Layer[] => layers.map((layer) => ({ ...layer, part: 'front' }));

const blossom = (discs: readonly Disc[], count: number, size: number, seed: number, petals: string, heart: string): Layer[] => {
  const at = spread(discs, count, seed);
  return front([
    { d: at.map(([x, y], i) => flower(x, y, size * (0.8 + (i % 4) * 0.12), i)).join(''), fill: petals },
    { d: clumps(at.map(([x, y]) => [x, y, size * 0.2] as const)), fill: heart },
  ]);
};

function crystal(): Layer[] {
  // Facets fanned around a core, lit from the upper left.
  const out: [number, number][] = [[-104, -150], [-88, -196], [-46, -228], [4, -244], [52, -226], [92, -194], [106, -148], [84, -106], [40, -86], [-4, -80], [-46, -88], [-86, -108]];
  const mid: [number, number][] = [[-58, -150], [-50, -178], [-24, -196], [4, -204], [30, -194], [54, -176], [60, -148], [44, -122], [22, -110], [-2, -106], [-26, -110], [-46, -124]];
  const poly = (...p: [number, number][]) => `M${p.map(([x, y]) => `${x} ${y}`).join('L')}Z`;
  const next = (i: number) => (i + 1) % out.length;
  const side = (i: number) => poly(out[i]!, out[next(i)]!, mid[i]!);
  const between = (i: number) => poly(out[next(i)]!, mid[next(i)]!, mid[i]!);
  const pick = (from: (i: number) => string, list: number[]) => list.map(from).join('');
  const spike = (x: number, y: number, h: number, w: number) => poly([x, y - h], [x + w, y - h * 0.3], [x, y], [x - w, y - h * 0.3]);
  return parts([
    { d: spike(-92, -176, 34, 9) + spike(96, -174, 32, 9) + spike(-58, -214, 30, 8) + spike(64, -214, 28, 8), fill: ['#E0F7FF', '#60A5FA'] },
    { d: poly(...out), fill: ['#A5E8FF', '#4F7DF0'] },
    { d: pick(side, [0, 1, 2]) + pick(between, [1, 2, 3]), fill: '#EAFBFF', opacity: 0.72 },
    { d: pick(side, [3, 11, 10]) + pick(between, [0, 11]), fill: '#8FD8FF', opacity: 0.8 },
    { d: pick(side, [5, 6, 7]) + pick(between, [5, 6]), fill: '#3B5BDB', opacity: 0.55 },
    { d: pick(side, [8, 9]) + pick(between, [7, 8]), fill: '#7C5CFF', opacity: 0.5 },
    { d: poly(...mid), fill: ['#F4FDFF', '#7CC4FF'] },
    { d: poly([-58, -150], [-50, -178], [-24, -196], [0, -156]) + poly([4, -204], [30, -194], [0, -156]), fill: '#FFFFFF', opacity: 0.7 },
    { d: poly([60, -148], [44, -122], [22, -110], [0, -156]), fill: '#4F7DF0', opacity: 0.4 },
    { d: poly(...out) + mid.map(([x, y], i) => `M${x} ${y}L${out[i]![0]} ${out[i]![1]}M${x} ${y}L0 -156`).join(''), stroke: '#FFFFFF', width: 1.4, opacity: 0.65 },
    { d: [[-70, -196, 12], [38, -214, 9], [80, -160, 8], [-20, -130, 8]].map(([x, y, r]) => glint(x!, y!, r!)).join(''), fill: '#FFFFFF' },
  ]);
}

const glint = (x: number, y: number, r: number) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;

const GREENS = {
  apple: ['#1F6B34', '#33994A', '#5CC05F', '#B5E67A'],
  orange: ['#17603A', '#23894A', '#4DB25A', '#A3DB6B'],
  mango: ['#2A6B2A', '#4A9A35', '#7FBF45', '#F2B863'],
  cherry: ['#1E6A3C', '#3BA055', '#74C86B', '#C9EE94'],
  blossom: ['#C2457E', '#F07FB2', '#FBB6D3', '#FFF0F7'],
} as const satisfies Record<string, Tones>;

const cache = new Map<string, Layer[]>();
const once = (key: string, draw: () => Layer[]) => {
  let layers = cache.get(key);
  if (!layers) cache.set(key, (layers = draw()));
  return layers;
};

/** A grown tree of the orchard. */
export function treeLayers(kind: TreeKind): Layer[] {
  return once(kind, () => {
    const discs = CANOPY[kind];
    switch (kind) {
      case 'apple':
        return [shadow(82), ...trunk(BARK), ...foliage({ discs, tones: GREENS.apple, leaf: 13, seed: 7 }), ...blossom(discs, 9, 7, 21, '#FFF1F5', '#FBBF24'), GRASS];
      case 'orange':
        return [shadow(80), ...trunk(['#9C7A55', '#5F4630', '#3E2C1C']), ...foliage({ discs, tones: GREENS.orange, leaf: 12, seed: 31 }), ...blossom(discs, 14, 7.5, 47, '#FFFFFF', '#FDE047'), GRASS];
      case 'mango':
        // Long leaves that hang, with the coppery flush of new growth on top.
        return [shadow(90), ...trunk(['#8A6A4A', '#4E3A28', '#33241A']), ...foliage({ discs, tones: GREENS.mango, leaf: 20, droop: 0.7, seed: 53 }), GRASS];
      case 'cherry':
        return [shadow(90), ...trunk(['#A0544A', '#5E2A2C', '#3B1719']), ...foliage({ discs, tones: GREENS.cherry, leaf: 13, seed: 71 }), ...blossom(discs, 10, 7, 83, '#FFE4F0', '#F472B6'), GRASS];
      case 'blossom':
        return [shadow(90), ...trunk(['#A0544A', '#5E2A2C', '#3B1719']), ...foliage({ discs, tones: GREENS.blossom, leaf: 11, seed: 71 }), ...blossom(discs, 46, 9, 83, '#FFF5FA', '#EC4899'), { d: [[-70, 5], [-40, 9], [-14, 7], [24, 9], [56, 6], [78, 8]].map(([x, y], i) => leaf(x!, y!, 8, i, 0.4)).join(''), fill: '#FBB6D3' }, GRASS];
      case 'diamond':
        return [shadow(80), ...trunk(['#C7D2FE', '#6D6BD6', '#3730A3']), ...crystal(), { d: [[-46, 4, 12, 5], [40, 5, 15, 6], [54, 5, 9, 4]].map(([x, y, h, w]) => `M${x} ${y! - h!}L${x! + w!} ${y! - 3}L${x} ${y}L${x! - w!} ${y! - 3}Z`).join(''), fill: ['#E0F7FF', '#60A5FA'] }];
    }
  });
}

/** A tree in the parts the wind moves apart: the wood, the leaves behind and the leaves in front. */
export function treeParts(kind: TreeKind): { wood: Layer[]; back: Layer[]; front: Layer[] } {
  let split = partCache.get(kind);
  if (!split) {
    const layers = treeLayers(kind);
    split = { wood: layers.filter((l) => !l.part), back: layers.filter((l) => l.part === 'back'), front: layers.filter((l) => l.part === 'front') };
    partCache.set(kind, split);
  }
  return split;
}
const partCache = new Map<TreeKind, { wood: Layer[]; back: Layer[]; front: Layer[] }>();

/** One loose leaf or petal of each tree, in a 20 x 12 box: what drifts down from it. */
export const LOOSE_BOX = [0, 0, 20, 12] as const;
export const LOOSE: Record<TreeKind, Layer[]> = {
  apple: [{ d: leaf(1, 6, 18, 0, 0.36), fill: [GREENS.apple[3], GREENS.apple[1]] }],
  orange: [{ d: leaf(1, 6, 18, 0, 0.36), fill: [GREENS.orange[3], GREENS.orange[1]] }],
  mango: [{ d: leaf(0, 6, 20, 0, 0.26), fill: [GREENS.mango[3], GREENS.mango[1]] }],
  cherry: [{ d: leaf(1, 6, 18, 0, 0.36), fill: [GREENS.cherry[3], GREENS.cherry[1]] }],
  blossom: [{ d: leaf(3, 6, 14, 0, 0.42), fill: ['#FFF0F7', '#F78CBB'] }],
  diamond: [{ d: glint(10, 6, 6), fill: ['#FFFFFF', '#8FD8FF'] }],
};

/** Mixes two '#RRGGBB' colours; `t` 0 is the first. */
export function mix(a: string, b: string, t: number): string {
  const part = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** The four leaf tones from one leaf colour. */
export const tonesOf = (leafColor: string): Tones => [leafColor === '#FEDDFF' ? '#D27FB4' : mix(leafColor, '#0A2A18', 0.45), leafColor, mix(leafColor, '#FFFFFF', 0.28), mix(leafColor, '#FFFBD6', 0.62)];

/** A round leafy tree in any leaf colour, for the seasons of the tree stage. */
export function leafyTree(leafColor: string, trunkColor: string): Layer[] {
  return once(`leafy ${leafColor} ${trunkColor}`, () => [
    shadow(82),
    ...trunk([mix(trunkColor, '#FFFFFF', 0.2), mix(trunkColor, '#000000', 0.25), mix(trunkColor, '#000000', 0.55)]),
    ...foliage({ discs: ROUND, tones: tonesOf(leafColor), leaf: 13, seed: 7 }),
  ]);
}

/** A bare tree: branches only. */
export function bareTree(color: string): Layer[] {
  return once(`bare ${color}`, () => [
    shadow(60),
    ...trunk([mix(color, '#FFFFFF', 0.25), mix(color, '#000000', 0.2), mix(color, '#000000', 0.5)]),
    { d: 'M-48 -139C-62 -150 -70 -168 -74 -186M-56 -150C-68 -152 -82 -150 -92 -156M-9 -166C-14 -186 -24 -200 -38 -214M-9 -166C-4 -188 4 -204 6 -228M0 -196C10 -204 18 -212 30 -218M45 -142C58 -152 66 -168 70 -188M54 -150C68 -154 80 -156 92 -164M-22 -200C-20 -210 -22 -220 -20 -230', stroke: mix(color, '#000000', 0.12), width: 6 },
  ]);
}

/** A fir with snow on its boughs, for the winter stage. */
export function firTree(leafColor: string, trunkColor: string): Layer[] {
  return once(`fir ${leafColor} ${trunkColor}`, () => {
    const [shade, body, light] = tonesOf(leafColor);
    const tiers = [[-26, 92, 74], [-72, 78, 66], [-116, 62, 58], [-158, 44, 52]] as const;
    /** A bough layer: point at the top, scalloped along the bottom. */
    const bough = (y: number, half: number, h: number) => {
      const scallops = 6;
      const step = (half * 2) / scallops;
      let d = `M0 ${y - h}C${n(half * 0.28)} ${n(y - h * 0.45)} ${n(half * 0.62)} ${n(y - h * 0.12)} ${half} ${y}`;
      for (let i = 0; i < scallops; i += 1) d += `Q${n(half - step * (i + 0.5))} ${y + 13} ${n(half - step * (i + 1))} ${i === scallops - 1 ? y : y + 2}`;
      return `${d}C${n(-half * 0.62)} ${n(y - h * 0.12)} ${n(-half * 0.28)} ${n(y - h * 0.45)} 0 ${y - h}Z`;
    };
    return [
      shadow(88),
      { d: 'M-13 4L-10 -40L10 -40L13 4Z', fill: [mix(trunkColor, '#FFFFFF', 0.2), trunkColor] },
      ...tiers.flatMap(([y, half, h]): Layer[] => [
        { d: bough(y + 5, half, h), fill: shade },
        { d: bough(y, half * 0.97, h), fill: [light, body] },
        { d: `M0 ${y - h}C${n(half * 0.2)} ${n(y - h * 0.62)} ${n(half * 0.32)} ${n(y - h * 0.44)} ${n(half * 0.42)} ${n(y - h * 0.34)}Q${n(half * 0.2)} ${n(y - h * 0.2)} ${n(half * 0.04)} ${n(y - h * 0.38)}Q${n(-half * 0.14)} ${n(y - h * 0.16)} ${n(-half * 0.42)} ${n(y - h * 0.34)}C${n(-half * 0.32)} ${n(y - h * 0.44)} ${n(-half * 0.2)} ${n(y - h * 0.62)} 0 ${y - h}Z`, fill: '#FFFFFF', opacity: 0.94 },
      ]),
      { d: 'M-104 6Q-60 -10 0 -4Q64 -12 106 6Q50 14 0 12Q-56 14 -104 6Z', fill: '#FFFFFF', opacity: 0.95 },
    ];
  });
}

/** Snow lying on top of an orchard tree's canopy. */
export const snowOn = (kind: TreeKind): Layer[] =>
  once(`snow ${kind}`, () => {
    const caps = CANOPY[kind].filter(([, y]) => y < -150);
    return [
      {
        d: caps.map(([x, y, r]) => `M${n(x - r * 0.86)} ${n(y - r * 0.5)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r * 0.86)} ${n(y - r * 0.5)}Q${n(x + r * 0.6)} ${n(y - r * 0.18)} ${n(x + r * 0.34)} ${n(y - r * 0.48)}Q${n(x)} ${n(y - r * 0.1)} ${n(x - r * 0.3)} ${n(y - r * 0.5)}Q${n(x - r * 0.6)} ${n(y - r * 0.2)} ${n(x - r * 0.86)} ${n(y - r * 0.5)}Z`).join(''),
        fill: ['#FFFFFF', '#DDF1FF'],
        opacity: 0.95,
      },
    ];
  });

// ---------------------------------------------------------------- young plants

const SOIL: Layer[] = [
  { d: 'M-46 6C-40 -8 -22 -15 0 -15C22 -15 40 -8 46 6C30 13 -30 13 -46 6Z', fill: ['#8A5A34', '#57351D'] },
  { d: 'M-24 -5a2.6 1.8 0 1 0 0.1 0ZM12 -8a3 2 0 1 0 0.1 0ZM26 0a2.6 1.8 0 1 0 0.1 0ZM-8 2a2.4 1.6 0 1 0 0.1 0Z', fill: '#B98555', opacity: 0.8 },
];

/** A seed that has just come up: two bright leaves on a curled stem. */
export const sproutLayers = (leafColor = '#6CC04A'): Layer[] =>
  once(`sprout ${leafColor}`, () => {
    const [shade, body, light, sun] = tonesOf(leafColor);
    return [
      shadow(48),
      ...SOIL,
      { d: 'M-1 -12C2 -26 -3 -36 1 -52', stroke: mix(body, '#0A2A18', 0.2), width: 5 },
      { d: leaf(0, -48, 44, -2.62, 0.36) + leaf(0, -50, 46, -0.5, 0.36), fill: shade },
      { d: leaf(0, -50, 42, -2.62, 0.32) + leaf(1, -52, 44, -0.5, 0.32), fill: [light, body] },
      { d: 'M-2 -51Q-18 -60 -33 -70M3 -53Q18 -62 35 -71', stroke: sun, width: 1.6, opacity: 0.85 },
      { d: leaf(1, -52, 18, -1.6, 0.34), fill: sun },
      { d: clumps([[24, -68, 3.4], [-20, -64, 2.6]]), fill: '#FFFFFF', opacity: 0.85 },
    ];
  });

/** A young tree, half way up. */
export const saplingLayers = (leafColor: string, trunkColor: string): Layer[] =>
  once(`sapling ${leafColor} ${trunkColor}`, () => {
    const discs: Disc[] = [[-13, -48, 14], [14, -50, 14], [0, -62, 18], [-3, -78, 12]];
    return [
      ...SOIL.map((l) => ({ ...l, opacity: l.opacity ?? 1 })),
      { d: 'M-3.5 -10C-2 -24 -4 -34 -2 -46L3 -46C3 -34 3 -24 4.5 -10Z', fill: [mix(trunkColor, '#FFFFFF', 0.2), trunkColor] },
      ...foliage({ discs, tones: tonesOf(leafColor), leaf: 7, seed: 13 }).filter((_, i) => i !== 2),
    ];
  });

// ---------------------------------------------------------------- fruit

/** One fruit in a 40 x 44 box, hung from its top middle. */
export const FRUIT_BOX = [0, 0, 40, 44] as const;

const STEM: Layer = { d: 'M20 11C20 7 21 4 24 2', stroke: '#6B4023', width: 2.6 };
const FRUIT_LEAF: Layer = { d: leaf(21, 8, 15, -0.35, 0.34), fill: ['#8BD46A', '#2F9447'] };
const shine = (x: number, y: number, a: number): Layer => ({ d: leaf(x, y, 11, a, 0.3), fill: '#FFFFFF', opacity: 0.7 });

export const FRUIT: Record<Exclude<TreeKind, 'blossom'>, Layer[]> = {
  apple: [
    STEM,
    { d: 'M20 13C25 8 36 10 36 23C36 34 28 42 23 41C21 40.500 19 40.500 17 41C12 42 4 34 4 23C4 10 15 8 20 13Z', fill: ['#FF6B5E', '#C5162B'] },
    { d: 'M28 13C34 18 32 34 22 41C30 41 36 33 36 23C36 17 33 13 28 13Z', fill: '#8E0F22', opacity: 0.35 },
    FRUIT_LEAF, shine(9, 25, -1.2),
  ],
  orange: [
    { d: 'M4 27a16 15.500 0 1 0 32 0a16 15.500 0 1 0 -32 0Z', fill: ['#FFC45C', '#F07C12'] },
    { d: 'M30 15C36 24 32 38 18 42C28 44 36 36 36 27C36 22 34 18 30 15Z', fill: '#C2570C', opacity: 0.35 },
    { d: 'M14 30h.01M20 35h.01M26 30h.01M22 25h.01M13 37h.01', stroke: '#C2570C', width: 1.6, opacity: 0.5 },
    { d: flower(20, 13, 6), fill: '#2F9447' }, FRUIT_LEAF, shine(9, 28, -1.2),
  ],
  mango: [
    STEM,
    { d: 'M20 10C31 9 37 19 34 29C31 39 20 44 12 40C3 35 4 24 9 17C12 13 16 10 20 10Z', fill: ['#FFD54A', '#F59A1B'] },
    { d: 'M20 10C31 9 37 19 34 29C32 22 27 15 20 10Z', fill: '#E4483B', opacity: 0.75 },
    FRUIT_LEAF, shine(9, 30, -1),
  ],
  cherry: [
    { d: 'M12 26C13 16 18 8 26 3C28 12 29 20 29 27', stroke: '#4F8A3A', width: 2.4 },
    { d: 'M2 32a10 10 0 1 0 20 0a10 10 0 1 0 -20 0ZM19 33.500a9.500 9.500 0 1 0 19 0a9.500 9.500 0 1 0 -19 0Z', fill: ['#FF5C7A', '#B00E35'] },
    { d: leaf(26, 4, 13, 0.5, 0.36), fill: ['#8BD46A', '#2F9447'] },
    { d: clumps([[8.5, 28.5, 2.6], [25.5, 30, 2.4]]), fill: '#FFFFFF', opacity: 0.8 },
  ],
  diamond: [
    { d: 'M10 8H30L38 19L20 42L2 19Z', fill: ['#D8F6FF', '#3B82F6'] },
    { d: 'M10 8L14 19H2ZM30 8L38 19H26Z', fill: '#FFFFFF', opacity: 0.65 },
    { d: 'M14 19H26L20 42Z', fill: '#FFFFFF', opacity: 0.4 },
    { d: 'M10 8H30L38 19L20 42L2 19ZM2 19H38M10 8L14 19L20 42L26 19L30 8M14 19L20 8L26 19', stroke: '#FFFFFF', width: 1.2, opacity: 0.8 },
    { d: glint(33, 8, 6), fill: '#FFFFFF' },
  ],
};

/** A wicker basket for the fruit of a tree that is still a seed, in a 90 x 70 box. */
export const BASKET: Layer[] = [
  { d: 'M16 34C16 4 74 4 74 34', stroke: '#8A5A34', width: 5 },
  { d: 'M8 32H82L74 62C73 66 70 68 66 68H24C20 68 17 66 16 62Z', fill: ['#D9A066', '#9A6436'] },
  { d: 'M14 42H76M16 52H74M26 34L30 66M45 34V66M64 34L60 66', stroke: '#6F4423', width: 2, opacity: 0.55 },
  { d: 'M6 29H84C87 29 87 37 84 37H6C3 37 3 29 6 29Z', fill: ['#E9B982', '#B67A45'] },
];
