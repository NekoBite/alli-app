import { addReading, flameDays, history, NO_STEPS, readDailySteps, type DailySteps } from './steps';
import type { SavedWalk } from './walks';

const at = (day: number, hour: number, minute = 0) => new Date(2027, 0, day, hour, minute).getTime();
const read = (...readings: [steps: number, at: number, boot?: number][]): DailySteps =>
  readings.reduce((daily, [steps, when, boot = 7]) => addReading(daily, { steps, boot, at: when }), NO_STEPS);
const walk = (day: number, steps: number): SavedWalk => ({ id: `w${day}-${steps}`, startedAt: at(day, 9), endedAt: at(day, 10), distanceMetres: 700, movingSeconds: 600, steps });

it('starts at zero, whatever the phone counted before', () => {
  expect(read([48_210, at(10, 8)]).days).toEqual({});
});

it('adds the steps taken while the app was closed', () => {
  expect(read([48_210, at(10, 8)], [48_250, at(10, 8, 1)], [51_000, at(10, 19)]).days).toEqual({ '2027-01-10': 2_790 });
});

it('goes on after the phone was switched off and on', () => {
  expect(read([5_000, at(10, 8)], [5_300, at(10, 9)], [120, at(10, 12), 8], [150, at(10, 13), 8]).days).toEqual({ '2027-01-10': 450 });
  // Some phones do not say that they restarted; a count that went down does.
  expect(read([5_000, at(10, 8)], [120, at(10, 12)]).days).toEqual({ '2027-01-10': 120 });
});

it('divides a night between its two days and loses no step', () => {
  const { days } = read([0, at(10, 22)], [1_001, at(11, 6)]);
  expect(days).toEqual({ '2027-01-10': 250, '2027-01-11': 751 });
});

it('covers every day when the app stayed closed for longer', () => {
  const { days } = read([0, at(10, 12)], [4_800, at(12, 12)]);
  expect(days).toEqual({ '2027-01-10': 1_200, '2027-01-11': 2_400, '2027-01-12': 1_200 });
});

it('takes a clock that was set back as now', () => {
  expect(read([100, at(10, 12)], [160, at(10, 11)]).days).toEqual({ '2027-01-10': 60 });
});

it('does not count a recorded walk twice', () => {
  const all = history([walk(10, 700), walk(9, 300)], { '2027-01-10': 1_000 });
  expect(all.map((w) => w.steps)).toEqual([700, 300, 300]);
  expect(history([walk(10, 700)], { '2027-01-10': 650 }).map((w) => w.steps)).toEqual([700]);
});

it('keeps the flame for days with enough steps, recorded or not', () => {
  const all = history([walk(10, 700)], { '2027-01-10': 1_000, '2027-01-09': 5_000, '2027-01-08': 999, '2027-01-07': 5_000 });
  expect(flameDays(all, at(10, 20))).toBe(2);
});

it('drops damaged entries and keeps the rest', () => {
  expect(readDailySteps(null)).toEqual(NO_STEPS);
  expect(readDailySteps({ last: { steps: 'x' }, days: { '2027-01-10': 5, nonsense: 3, '2027-01-09': null } })).toEqual({ last: null, days: { '2027-01-10': 5 } });
});
