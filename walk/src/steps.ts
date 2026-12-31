import { streakDays } from '@/features/run/streak';
import { dayKey } from '@/utils/time';

import type { Count } from './stepCounter';
import type { SavedWalk } from './walks';

export type Reading = Count & { at: number };
/** `days` are local days, YYYY-MM-DD. `last` is the reading they were counted up to. */
export type DailySteps = { last: Reading | null; days: Record<string, number> };

export const NO_STEPS: DailySteps = { last: null, days: {} };

/** Steps a day needs to keep the flame burning, about ten minutes on foot. */
export const FLAME_STEPS = 1_000;

/**
 * Adds what was walked since the last reading, also when the app was closed in between. The very first
 * reading adds nothing: what the phone counted before ALLI Walk was installed is not ours to show.
 */
export function addReading(prev: DailySteps, reading: Reading): DailySteps {
  const { last } = prev;
  if (!last) return { ...prev, last: reading };
  const goesOn = reading.boot === last.boot && reading.steps >= last.steps;
  const steps = goesOn ? reading.steps - last.steps : reading.steps;
  if (steps === 0) return { ...prev, last: reading };
  const days = { ...prev.days };
  for (const [day, n] of spread(steps, last.at, reading.at)) days[day] = (days[day] ?? 0) + n;
  return { last: reading, days };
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
  const { last, days } = (stored ?? {}) as Partial<DailySteps>;
  const number = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  return {
    last: last && number(last.steps) && number(last.boot) && number(last.at) ? last : null,
    days: Object.fromEntries(Object.entries(days ?? {}).filter(([day, n]) => /^\d{4}-\d\d-\d\d$/.test(day) && number(n))),
  };
}
