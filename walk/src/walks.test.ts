import { readWalks, stepsOn, toSaved, toSummary, type SavedWalk } from './walks';

const walk = (daysAgo: number, steps = 1000): SavedWalk => {
  const startedAt = new Date(2027, 0, 10 - daysAgo, 9).getTime();
  return { id: `w${daysAgo}-${steps}`, startedAt, endedAt: startedAt + 60_000, distanceMetres: 700, movingSeconds: 600, steps };
};

it('adds up the steps of one day', () => {
  expect(stepsOn([walk(0, 100), walk(0, 250), walk(1, 999)], '2027-01-10')).toBe(350);
});

it('keeps a walk without its route or its samples', () => {
  const saved = toSaved({ id: 'a', startedAt: 1, endedAt: 2, track: [{ latitude: 1, longitude: 2, timestamp: 3 }], distanceMetres: 10.6, movingSeconds: 5.2, steps: 12, stepSamples: [] });
  expect(saved).toEqual({ id: 'a', startedAt: 1, endedAt: 2, distanceMetres: 11, movingSeconds: 5, steps: 12 });
  expect(toSummary(saved).reward).toMatchObject({ eligibleSteps: 12, stars: 0, questPaid: false });
});

it('drops damaged entries and keeps the rest', () => {
  expect(readWalks(null)).toEqual([]);
  expect(readWalks([walk(0), null, { id: 'x' }, { ...walk(1), steps: 'many' }])).toEqual([walk(0)]);
});
