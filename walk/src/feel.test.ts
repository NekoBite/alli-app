import { createFeeler } from './feel';

/** A phone that bounces `steps` times, twice a second, fifty readings a second, from `from` ms. */
function walking(steps: number, from = 0): number[] {
  return Array.from({ length: steps * 25 }, (_, i) => [from + i * 20, 0, 0, 9.8 + 3 * Math.sin((2 * Math.PI * i) / 25)]).flat();
}

it('feels a walk while it happens', () => {
  const feel = createFeeler();
  let steps = 0;
  const all = walking(40);
  for (let i = 0; i < all.length; i += 40) steps += feel(all.slice(i, i + 40));
  expect(steps).toBeGreaterThanOrEqual(38);
  expect(steps).toBeLessThanOrEqual(40);
});

it('ignores a phone that lies still or is only picked up', () => {
  const feel = createFeeler();
  expect(feel(Array.from({ length: 500 }, (_, i) => [i * 20, 0, 0, 9.8]).flat())).toBe(0);
  expect(feel(walking(3, 20_000))).toBe(0);
  expect(feel(walking(3, 40_000))).toBe(0);
});
