import { dayKey } from '@/utils/time';

/** Days in a row with a run that counted steps, up to today. A day that is not over yet does not break it. */
export function streakDays(runs: readonly { startedAt: number; steps?: number }[], now: number = Date.now()): number {
  const active = new Set(runs.filter((r) => (r.steps ?? 0) > 0).map((r) => dayKey(new Date(r.startedAt))));
  const today = new Date(now);
  const day = (back: number) => dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - back));
  let back = active.has(day(0)) ? 0 : 1;
  let days = 0;
  while (active.has(day(back))) {
    days += 1;
    back += 1;
  }
  return days;
}
