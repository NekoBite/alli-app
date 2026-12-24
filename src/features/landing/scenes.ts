import { type ThemeId } from './season';
import data from './scenes.json';

/**
 * The animated picture of every theme: the drawings (`sprites`) and, by theme, the sky, the ground, who stands where and
 * how they move. `scenes.json` is built in the seasonal-themes framework (`npm run scenes` there) and copied here
 * unchanged, so the app and allicoin.io show the same pictures. Do not edit it by hand.
 */
export type Sprite = { w: number; h: number; svg: string };

export type Motion = 'still' | 'cross' | 'run' | 'bob' | 'sway' | 'lean' | 'spin' | 'pulse' | 'twinkle' | 'rise' | 'burst' | 'flutter';

export type SceneActor = {
  /** The sprite. */
  s: string;
  /** Its centre, in % of the picture's width and height. */
  x: number;
  y: number;
  /** Its height, in % of the picture's height. */
  h: number;
  m: Motion;
  /** Seconds for one round of the motion, and seconds it is already under way at the start. */
  t?: number;
  d?: number;
  /** Behind the ground. */
  back?: boolean;
  /** Only in a wide picture. */
  wide?: boolean;
  /** Mirrored; and crossing from right to left. */
  flip?: boolean;
  rev?: boolean;
};

export type Picture = {
  sky: readonly [string, string, string];
  /** The colours of the drifting glow behind the front page's hero. */
  glow: readonly [string, string, string];
  /** The accent for words, for a dark and for a light page. */
  accent: { dark: string; light: string };
  /** Bulb colours. */
  lights: readonly string[];
  /** The body of a 1200 x 300 svg. */
  ground: string;
  particles: { sprites: readonly string[]; size: readonly [number, number]; rise?: boolean; spin?: boolean };
  actors: readonly SceneActor[];
};

const file = data as unknown as { sprites: Record<string, Sprite>; themes: Record<ThemeId, Picture> };

export const SPRITES = file.sprites;
export const PICTURES = file.themes;
