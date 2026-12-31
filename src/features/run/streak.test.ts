import { streakDays } from './streak';

const NOON = new Date(2027, 0, 10, 12).getTime();
const run = (daysAgo: number, steps = 1000) => ({ startedAt: new Date(2027, 0, 10 - daysAgo, 9).getTime(), steps });

it('counts days in a row, across a new year', () => {
  expect(streakDays([], NOON)).toBe(0);
  expect(streakDays([run(0)], NOON)).toBe(1);
  expect(streakDays(Array.from({ length: 14 }, (_, i) => run(i)), NOON)).toBe(14);
});

it('is not broken by a today that has no run yet, but is by a missed yesterday', () => {
  expect(streakDays([run(1), run(2)], NOON)).toBe(2);
  expect(streakDays([run(2), run(3)], NOON)).toBe(0);
  expect(streakDays([run(0), run(2)], NOON)).toBe(1);
});

it('counts a day once, and not for a run without steps', () => {
  expect(streakDays([run(0), run(0, 5)], NOON)).toBe(1);
  expect(streakDays([run(0, 0)], NOON)).toBe(0);
});
