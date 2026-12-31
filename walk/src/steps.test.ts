import { addReading, flameDays, history, NO_STEPS, readDailySteps, type DailySteps, addFelt, fillFrom, recordPeriods } from './steps';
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
  expect(readDailySteps({ last: { steps: 'x' }, days: { '2027-01-10': 5, nonsense: 3, '2027-01-09': null } })).toEqual({ ...NO_STEPS, days: { '2027-01-10': 5 } });
});

describe('steps the phone has not counted yet', () => {
  const noon = new Date(2027, 0, 10, 12).getTime();
  const day = '2027-01-10';
  const start = { ...NO_STEPS, last: { steps: 100, boot: 1, at: noon } };

  it('shows felt steps at once and does not add them again when the count follows', () => {
    let s = addFelt(start, 6, noon + 4_000);
    s = addFelt(s, 1, noon + 5_000);
    expect(s.days[day]).toBe(7);
    s = addReading(s, { steps: 105, boot: 1, at: noon + 9_000 });
    expect(s.days[day]).toBe(7);
    s = addReading(s, { steps: 112, boot: 1, at: noon + 12_000 });
    expect(s.days[day]).toBe(12);
  });

  it('keeps felt steps the sensor never reported, without taking them off a later walk', () => {
    let s = addFelt(start, 8, noon + 4_000);
    s = addReading(s, { steps: 200, boot: 1, at: noon + 60_000 });
    expect(s.days[day]).toBe(108);
  });

  it('fills a day up from the phone’s own record, once', () => {
    let s: typeof NO_STEPS = { ...start, since: { at: noon - 3_600_000, steps: 300 }, days: { [day]: 350 } };
    s = fillFrom(s, [{ day, steps: 500 }]);
    expect(s.days[day]).toBe(800);
    expect(fillFrom(s, [{ day, steps: 500 }])).toBe(s);
    // The sensor went on as well, and now reports those same 450 with 20 new ones.
    expect(addReading(s, { steps: 570, boot: 1, at: noon + 1_000 }).days[day]).toBe(820);
    expect(fillFrom(s, [{ day, steps: 100 }]).days[day]).toBe(800);
  });

  it('asks the record about each day since counting began, a week at most', () => {
    expect(recordPeriods(NO_STEPS, noon)).toEqual([]);
    const yesterday = recordPeriods({ ...start, since: { at: noon - 86_400_000, steps: 0 } }, noon);
    expect(yesterday.map((p) => p.day)).toEqual(['2027-01-09', day]);
    expect(yesterday[0]).toMatchObject({ from: noon - 86_400_000, to: yesterday[1]!.from });
    expect(yesterday[1]!.to).toBe(noon);
    expect(recordPeriods({ ...start, since: { at: noon - 30 * 86_400_000, steps: 0 } }, noon)).toHaveLength(7);
  });
});
