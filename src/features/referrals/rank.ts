/**
 * Referral rank — a badge per program, earned by team size.
 *
 * Purely a reading of `ProgramSummary.teamSize` (every member across the paid generations), so it
 * needs nothing from the server and can never disagree with the number printed beside it. It is
 * recognition only: a rank does not change a commission rate. Rates live in `rules.ts`.
 */

/** Team size that unlocks each level, level 1 first. Everyone starts at level 1. */
export const RANK_THRESHOLDS = [0, 1, 3, 5, 10, 25, 50, 100, 250, 500] as const;

export const MAX_RANK = RANK_THRESHOLDS.length;

export type Rank = {
  /** 1 … MAX_RANK. */
  level: number;
  /** Team size the next level needs; null at the top. */
  nextAt: number | null;
  /** Members still to add before the next level; 0 at the top. */
  toNext: number;
  /** 0 … 1 through the current level; 1 at the top. */
  progress: number;
};

export function rankForTeamSize(teamSize: number): Rank {
  const size = Number.isFinite(teamSize) ? Math.max(0, Math.floor(teamSize)) : 0;
  let level = 1;
  for (let i = 1; i < RANK_THRESHOLDS.length; i += 1) {
    if (size >= (RANK_THRESHOLDS[i] ?? Infinity)) level = i + 1;
  }
  const from = RANK_THRESHOLDS[level - 1] ?? 0;
  const nextAt = level < MAX_RANK ? RANK_THRESHOLDS[level] ?? null : null;
  if (nextAt === null) return { level, nextAt: null, toNext: 0, progress: 1 };
  return { level, nextAt, toNext: nextAt - size, progress: (size - from) / (nextAt - from) };
}
