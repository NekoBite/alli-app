import { SEASON_IDS } from '@/features/landing/season';
import { SPRITES } from '@/features/landing/scenes';
import { MAX_FRUIT_SHOWN } from '../orchard/rules';
import { DRESSING, hourOf, orchardPicture } from './orchard';
import { CANOPY, FRUIT, spread, TREE_BOX, treeLayers, treeParts, type TreeKind } from './trees';

const KINDS = Object.keys(CANOPY) as TreeKind[];

describe('the orchard art', () => {
  it.each(KINDS)('%s: every fruit has its own place inside the drawing', (kind) => {
    const spots = spread(CANOPY[kind], MAX_FRUIT_SHOWN, 5, 34);
    expect(spots).toHaveLength(MAX_FRUIT_SHOWN);
    const [x0, y0, w, h] = TREE_BOX;
    for (const [x, y] of spots) {
      expect(x).toBeGreaterThan(x0 + 12);
      expect(x).toBeLessThan(x0 + w - 12);
      expect(y).toBeGreaterThan(y0 + 12);
      expect(y).toBeLessThan(y0 + h);
    }
    expect(spread(CANOPY[kind], MAX_FRUIT_SHOWN, 5, 34)).toEqual(spots);
  });

  it.each(KINDS)('%s: wood that stands and leaves that move, in valid paths', (kind) => {
    const { wood, back, front } = treeParts(kind);
    expect(wood.length + back.length + front.length).toBe(treeLayers(kind).length);
    expect(Math.min(wood.length, back.length, front.length)).toBeGreaterThan(0);
    for (const { d } of [...treeLayers(kind), ...Object.values(FRUIT).flat()]) expect(d).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('every theme dresses the trees with drawings that exist', () => {
    for (const id of SEASON_IDS) {
      const { hang, top } = DRESSING[id];
      expect(hang).toHaveLength(5);
      for (const name of [...hang, ...(top ? [top] : [])]) expect([id, name, SPRITES[name] !== undefined]).toEqual([id, name, true]);
    }
  });

  it('the plain sky follows the clock, with drawings that exist', () => {
    expect([0, 5, 7, 12, 17, 19, 23].map(hourOf)).toEqual(['night', 'dawn', 'day', 'day', 'evening', 'night', 'night']);
    for (const hour of ['dawn', 'day', 'evening', 'night'] as const) for (const a of orchardPicture(hour).actors) expect([a.s, SPRITES[a.s] !== undefined]).toEqual([a.s, true]);
  });
});
