import { flightMs, flightPath, flightStarts, landedMs, MAX_FLYING, sceneSize } from './flight';

describe('fruit flying into the total', () => {
  it('sets off from inside the scene, at most five at a time', () => {
    for (const width of [320, 375, 430, 900]) {
      const { height } = sceneSize(width);
      for (const seed of [false, true]) {
        const starts = flightStarts('apple', seed, width, 40);
        expect(starts).toHaveLength(MAX_FLYING);
        for (const s of starts) {
          expect(s.x).toBeGreaterThan(0);
          expect(s.x).toBeLessThan(width);
          expect(s.y).toBeGreaterThan(0);
          expect(s.y).toBeLessThan(height);
        }
      }
    }
    expect(flightStarts('mango', false, 375, 2)).toHaveLength(2);
    expect(flightStarts('mango', false, 375, 0)).toEqual([]);
  });

  it('starts on the tree, rises, and ends on the total', () => {
    const [from, to] = [{ x: 150, y: 120 }, { x: 300, y: 330 }];
    const path = flightPath(from, to);
    expect(path[0]).toMatchObject({ ...from, at: 0 });
    expect(path.at(-1)).toMatchObject({ ...to, at: 1 });
    expect(Math.min(...path.map((p) => p.y))).toBeLessThan(from.y);
  });

  it('keeps the popup waiting under two seconds, and until every fruit has landed', () => {
    expect(flightMs(MAX_FLYING)).toBeLessThan(2000);
    expect(flightMs(1)).toBeGreaterThan(landedMs(1));
  });
});
