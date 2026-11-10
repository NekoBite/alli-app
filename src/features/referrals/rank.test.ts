import { MAX_RANK, RANK_THRESHOLDS, rankForTeamSize } from './rank';

describe('rankForTeamSize', () => {
  it('starts everyone at level 1', () => {
    expect(rankForTeamSize(0)).toEqual({ level: 1, nextAt: 1, toNext: 1, progress: 0 });
  });

  it('unlocks each level exactly at its threshold', () => {
    RANK_THRESHOLDS.forEach((threshold, i) => {
      expect(rankForTeamSize(threshold).level).toBe(i + 1);
      if (threshold > 0) expect(rankForTeamSize(threshold - 1).level).toBe(i);
    });
  });

  it('reports what the next level needs', () => {
    // Level 5 runs from 10 to 25: 16 is six of the fifteen in.
    expect(rankForTeamSize(16)).toEqual({ level: 5, nextAt: 25, toNext: 9, progress: 6 / 15 });
  });

  it('tops out at the last level', () => {
    expect(rankForTeamSize(500)).toEqual({ level: MAX_RANK, nextAt: null, toNext: 0, progress: 1 });
    expect(rankForTeamSize(1_000_000).level).toBe(MAX_RANK);
  });

  it('treats nonsense as an empty team', () => {
    expect(rankForTeamSize(-4).level).toBe(1);
    expect(rankForTeamSize(Number.NaN).level).toBe(1);
    expect(rankForTeamSize(2.9).level).toBe(2);
  });
});
