/** What the streak flame looks like: 0 is out, then it grows at 1, 3, 7, 14 and 30 days. */
export const FLAME_DAYS = [1, 3, 7, 14, 30] as const;

export function flameStage(days: number): number {
  return FLAME_DAYS.filter((d) => days >= d).length;
}

/** Days until the flame grows again, or null when it is as big as it gets. */
export function daysToNextFlame(days: number): number | null {
  const next = FLAME_DAYS.find((d) => d > days);
  return next === undefined ? null : next - Math.max(0, days);
}
