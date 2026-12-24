import type { Picture, SceneActor } from '@/features/landing/scenes';
import type { ThemeId } from '@/features/landing/season';

import { seeded } from './trees';

/**
 * Where the orchard's trees stand, and what they wear for a season. Outside a theme the view follows the member's own
 * clock: morning, day, golden evening, night. In a theme it is that theme's picture (snow, lanterns, pumpkins…).
 */
export type Hour = 'dawn' | 'day' | 'evening' | 'night';

export const hourOf = (hours: number): Hour => (hours >= 5 && hours < 7 ? 'dawn' : hours >= 7 && hours < 17 ? 'day' : hours >= 17 && hours < 19 ? 'evening' : 'night');

const SKY: Record<Hour, Picture['sky']> = {
  dawn: ['#7FB2F0', '#F9C6C9', '#FFE9C7'],
  day: ['#3FA9F5', '#9BDCFB', '#EAF9E8'],
  evening: ['#5B4B9A', '#F0806B', '#FFD27F'],
  night: ['#0B1238', '#23307A', '#5A6BB8'],
};

/** Three rows of round treetops far away. */
const row = (y: number, r: number, step: number, from: number) => {
  let d = '';
  for (let x = from; x < 1200; x += step) d += `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  return d;
};
const spots = (count: number, y0: number, y1: number, seed: number) => {
  const next = seeded(seed);
  return Array.from({ length: count }, () => [Math.round(next() * 1200), Math.round(y0 + next() * (y1 - y0))] as const);
};
const dots = (list: readonly (readonly [number, number])[]) => list.map(([x, y]) => `M${x} ${y}h.01`).join('');
const blades = spots(150, 218, 296, 3).map(([x, y], i) => `M${x} ${y}q${i % 2 ? 2 : -2} -6 ${i % 2 ? 5 : -5} -10`).join('');
let posts = '';
for (let x = 10; x < 1200; x += 46) posts += `M${x} 212V182l5 -6l5 6V212Z`;

/** The outline of the far hills: everything below it is land. */
const LAND = 'M0 170Q150 92 300 138T620 118T930 128T1200 104V300H0Z';

const GROUND =
  `<path d="${LAND}" fill="#A5D8AB"/>` +
  '<path d="M0 176Q200 128 420 162T840 150T1200 160V300H0Z" fill="#63B266"/>' +
  `<path d="${row(168, 11, 44, 18)}" fill="#3C9152"/><path d="${row(182, 13, 52, 40)}" fill="#2F8248"/>` +
  '<path d="M0 194Q300 174 600 190T1200 186V300H0Z" fill="#7CC657"/>' +
  `<path d="M0 188H1200V192H0ZM0 201H1200V205H0Z" fill="#F4E3C3"/><path d="${posts}" fill="#FFF4DC"/>` +
  '<path d="M0 214Q300 200 600 212T1200 206V300H0Z" fill="#5FB548"/>' +
  '<path d="M560 212C600 232 470 252 520 300H700C640 262 660 236 612 212Z" fill="#E9CF9A" opacity="0.75"/>' +
  `<path d="${blades}" fill="none" stroke="#3E8F34" stroke-width="2.200" stroke-linecap="round" opacity="0.7"/>` +
  `<path d="${dots(spots(26, 226, 294, 5))}" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round"/><path d="${dots(spots(26, 226, 294, 5))}" stroke="#FBBF24" stroke-width="3" stroke-linecap="round"/>` +
  `<path d="${dots(spots(18, 230, 294, 7))}" stroke="#F472B6" stroke-width="6" stroke-linecap="round"/><path d="${dots(spots(14, 230, 294, 11))}" stroke="#A78BFA" stroke-width="6" stroke-linecap="round"/>`;

const DAY_ACTORS: SceneActor[] = [
  { s: 'cloud', x: 24, y: 16, h: 15, m: 'cross', t: 95 },
  { s: 'cloud', x: 70, y: 28, h: 10, m: 'cross', t: 130, d: 20 },
  { s: 'bird', x: 40, y: 24, h: 8, m: 'cross', t: 26, wide: true },
  { s: 'butterflyA', x: 14, y: 66, h: 8, m: 'flutter', t: 11 },
  { s: 'butterflyC', x: 84, y: 60, h: 7, m: 'flutter', t: 13, d: 4 },
  { s: 'bee', x: 22, y: 48, h: 7, m: 'flutter', t: 9, d: 2 },
];

const ACTORS: Record<Hour, SceneActor[]> = {
  dawn: [{ s: 'sun', x: 14, y: 44, h: 34, m: 'pulse', t: 6, back: true }, ...DAY_ACTORS],
  day: [{ s: 'sun', x: 87, y: 17, h: 32, m: 'pulse', t: 6, back: true }, { s: 'sunface', x: 87, y: 17, h: 32, m: 'pulse', t: 6, back: true }, ...DAY_ACTORS],
  evening: [{ s: 'sun', x: 86, y: 38, h: 38, m: 'pulse', t: 6, back: true }, ...DAY_ACTORS.slice(0, 4)],
  night: [
    { s: 'moon', x: 86, y: 18, h: 32, m: 'still', back: true },
    ...[[12, 12], [30, 26], [48, 9], [66, 20], [22, 40], [74, 40]].map(([x, y], i): SceneActor => ({ s: 'twinkle', x: x!, y: y!, h: 4 + (i % 3) * 1.5, m: 'twinkle', t: 2.4 + i * 0.4, d: i })),
    // Fireflies.
    ...[[10, 70], [26, 78], [78, 74], [92, 66]].map(([x, y], i): SceneActor => ({ s: 'twinklegold', x: x!, y: y!, h: 5, m: 'flutter', t: 10 + i * 2, d: i * 3 })),
  ],
};

export function orchardPicture(hour: Hour): Picture {
  const dim = hour === 'night' ? `<path d="${LAND}" fill="#0B1238" opacity="0.5"/>` : hour === 'evening' ? `<path d="${LAND}" fill="#C2410C" opacity="0.16"/>` : '';
  return {
    sky: SKY[hour],
    glow: ['#86EFAC', '#FDE68A', '#7DD3FC'],
    accent: { dark: '#86EFAC', light: '#15803D' },
    lights: [],
    ground: GROUND + dim,
    particles: { sprites: [], size: [1, 1] },
    actors: ACTORS[hour],
  };
}

/** What hangs from a tree's lower branches in a theme (scene sprites), what sits on its top, and whether snow lies on it. */
export type Dressing = { hang: readonly string[]; top?: string; snow?: boolean };

export const DRESSING: Record<ThemeId, Dressing> = {
  christmas: { hang: ['ornament', 'candycane', 'gift', 'ornament', 'candycane'], top: 'stargold', snow: true },
  newyear: { hang: ['stargold', 'clock', 'twinklegold', 'champagne', 'stargold'], top: 'stargold' },
  lunarnewyear: { hang: ['lantern', 'envelope', 'lanternglow', 'envelope', 'lantern'] },
  valentines: { hang: ['heart', 'rose', 'heartviolet', 'heartpink', 'heart'], top: 'heart' },
  easter: { hang: ['eggA', 'eggB', 'eggC', 'eggD', 'eggA'], top: 'chick' },
  spring: { hang: ['sakura', 'tulippink', 'plum', 'tulipyellow', 'sakura'], top: 'bird' },
  summer: { hang: ['beachball', 'icecream', 'kite', 'icecream', 'beachball'] },
  fall: { hang: ['mapleA', 'acorn', 'mapleB', 'acorn', 'mapleC'], top: 'bird' },
  halloween: { hang: ['ghost', 'spider', 'jack', 'bat', 'ghost'] },
  winter: { hang: ['flake', 'twinkle', 'flakeblue', 'twinkle', 'flake'], top: 'twinkle', snow: true },
  mothersday: { hang: ['rose', 'heartpink', 'sakura', 'heartpink', 'rose'], top: 'heartpink' },
  fathersday: { hang: ['stargold', 'kite', 'trophy', 'kite', 'stargold'], top: 'stargold' },
  thanksgiving: { hang: ['mapleA', 'wheat', 'pumpkin', 'acorn', 'mapleC'] },
};

