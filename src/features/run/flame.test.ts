import { daysToNextFlame, flameStage } from './flame';

it('grows at 1, 3, 7, 14 and 30 days', () => {
  expect([0, 1, 2, 3, 6, 7, 13, 14, 29, 30, 400].map(flameStage)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
});

it('says how long until it grows again', () => {
  expect(daysToNextFlame(0)).toBe(1);
  expect(daysToNextFlame(1)).toBe(2);
  expect(daysToNextFlame(7)).toBe(7);
  expect(daysToNextFlame(29)).toBe(1);
  expect(daysToNextFlame(30)).toBeNull();
});
