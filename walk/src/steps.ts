import { streakDays } from '@/features/run/streak';
import { dayKey } from '@/utils/time';

import type { Reading } from './stepCounter';
import type { SavedWalk } from './walks';

/**
 * `days` are local days, YYYY-MM-DD. `last` is the reading they were counted up to.
 *
 * Two other sources can be ahead of the phone's count. What they gave is in `days` already, so the count must not add
 * it again: `felt`, when steps were felt in the movement of the phone, and `filled`, steps taken from the phone's own
 * record since the last reading. `since` is when counting began, with the steps that day had by then.
 */
export type DailySteps = {
  last: Reading | null;
  days: Record<string, number>;
  felt: number[];
  filled: number;
  since: { at: number; steps: number } | null;
};

export const NO_STEPS: DailySteps = { last: null, days: {}, felt: [], filled: 0, since: null };

/** The step sensor reports within ten seconds. Steps it has not reported by then it never will. */
const REPORTED_WITHIN_MS = 15_000;
/** An iPhone keeps its record for seven days, Google's lasts ten. */
const RECORD_DAYS = 7;

/** Steps a day needs to keep the flame burning, about ten minutes on foot. */
export const FLAME_STEPS = 1_000;

/**
 * Adds what was walked since the last reading, also when the app was closed in between. The very first
 * reading adds nothing: what the phone counted before ALLI Walk was installed is not ours to show.
 */
export function addReading(prev: DailySteps, reading: Reading): DailySteps {
  const { last } = prev;
  if (!last) return { ...prev, last: reading, filled: 0 };
  const goesOn = reading.boot === last.boot && reading.steps >= last.steps;
  const counted = goesOn ? reading.steps - last.steps : reading.steps;
  if (counted === 0) return { ...prev, last: reading };
  const waiting = prev.felt.filter((at) => reading.at - at <= REPORTED_WITHIN_MS);
  const felt = waiting.slice(Math.max(0, counted - prev.filled));
  const steps = Math.max(0, counted - prev.filled - waiting.length);
  if (steps === 0) return { ...prev, last: reading, felt, filled: 0 };
  const days = { ...prev.days };
  for (const [day, n] of spread(steps, last.at, reading.at)) days[day] = (days[day] ?? 0) + n;
  return { ...prev, last: reading, days, felt, filled: 0 };
}

/** Steps felt just now, ahead of the phone's count. */
export function addFelt(prev: DailySteps, steps: number, at: number): DailySteps {
  const day = dayKey(new Date(at));
  return {
    ...prev,
    days: { ...prev.days, [day]: (prev.days[day] ?? 0) + steps },
    felt: [...prev.felt.filter((t) => at - t <= REPORTED_WITHIN_MS), ...Array<number>(steps).fill(at)],
  };
}

/** The days the phone's own record can tell about, from when counting began. */
export function recordPeriods({ since }: DailySteps, now: number): { day: string; from: number; to: number }[] {
  if (!since || since.at >= now) return [];
  const periods = [];
  for (let back = RECORD_DAYS - 1; back >= 0; back -= 1) {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - back);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    const from = Math.max(start.getTime(), since.at);
    const to = Math.min(end.getTime(), now);
    if (from < to) periods.push({ day: dayKey(start), from, to });
  }
  return periods;
}

/** Raises each day to what the phone's own record says, where that is more. */
export function fillFrom(prev: DailySteps, recorded: { day: string; steps: number }[]): DailySteps {
  const days = { ...prev.days };
  let filled = 0;
  for (const { day, steps } of recorded) {
    const before = prev.since && dayKey(new Date(prev.since.at)) === day ? prev.since.steps : 0;
    const missing = before + steps - (days[day] ?? 0);
    if (missing <= 0) continue;
    days[day] = (days[day] ?? 0) + missing;
    filled += missing;
  }
  return filled === 0 ? prev : { ...prev, days, filled: prev.filled + filled };
}

/** Over the days between two readings, by the time in each: the phone only says how many, not when. */
function spread(steps: number, from: number, to: number): [string, number][] {
  const parts: [string, number][] = [];
  let given = 0;
  for (let start = Math.min(from, to); ; ) {
    const day = new Date(start);
    const end = Math.min(to, new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime());
    const upToHere = end >= to ? steps : Math.floor((steps * (end - from)) / (to - from));
    if (upToHere > given) parts.push([dayKey(day), upToHere - given]);
    given = upToHere;
    if (end >= to) return parts;
    start = end;
  }
}

const dayOf = (walk: SavedWalk) => dayKey(new Date(walk.startedAt));

/** Steps of each day. */
export function totals(walks: readonly SavedWalk[]): Map<string, number> {
  const sum = new Map<string, number>();
  for (const w of walks) sum.set(dayOf(w), (sum.get(dayOf(w)) ?? 0) + w.steps);
  return sum;
}

/**
 * The walks and, for each day, one entry with the steps taken outside them. The phone counts the steps of a
 * recorded walk too, so they are taken off here and never counted twice.
 */
export function history(walks: readonly SavedWalk[], days: DailySteps['days']): SavedWalk[] {
  const recorded = totals(walks);
  const rest = Object.entries(days).flatMap(([day, counted]) => {
    const steps = counted - (recorded.get(day) ?? 0);
    if (steps <= 0) return [];
    const [y, m, d] = day.split('-').map(Number) as [number, number, number];
    const noon = new Date(y, m - 1, d, 12).getTime();
    return [{ id: `day-${day}`, startedAt: noon, endedAt: noon, distanceMetres: 0, movingSeconds: 0, steps }];
  });
  return [...walks, ...rest];
}

/** Days in a row with enough steps for the flame. */
export function flameDays(all: readonly SavedWalk[], now?: number): number {
  const sum = totals(all);
  return streakDays(all.filter((w) => sum.get(dayOf(w))! >= FLAME_STEPS), now);
}

/** What storage held, or nothing if it is damaged. */
export function readDailySteps(stored: unknown): DailySteps {
  const { last, days, filled, since } = (stored ?? {}) as Partial<DailySteps>;
  const number = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  return {
    last: last && number(last.steps) && number(last.boot) && number(last.at) ? last : null,
    days: Object.fromEntries(Object.entries(days ?? {}).filter(([day, n]) => /^\d{4}-\d\d-\d\d$/.test(day) && number(n))),
    felt: [],
    filled: number(filled) ? filled : 0,
    since: since && number(since.at) && number(since.steps) ? since : null,
  };
}
