import { explainEnd, liveStepReward, type StepRewardRules } from './stepRewards';

const rules: StepRewardRules = { serverRunId: '1', stepsPerReward: 200, starsPerReward: 1, carryStart: 0, runCycles: 10, dailyStarsLeft: null };

describe('live step rewards', () => {
  it('pays one star per 200 steps and counts towards the next', () => {
    expect(liveStepReward(rules, 650)).toEqual({ rewards: 3, stars: 3, cyclesLeft: 7, stepsIntoNext: 50, stepsToNext: 150, limitReached: false, limit: null });
  });

  it('counts the steps saved from the last run', () => {
    expect(liveStepReward({ ...rules, carryStart: 150 }, 50).stars).toBe(1);
  });

  it('stops at the run cycles the member has', () => {
    const r = liveStepReward({ ...rules, runCycles: 2 }, 400);
    expect([r.rewards, r.cyclesLeft, r.limitReached, r.limit, r.stepsToNext]).toEqual([2, 0, true, 'out_of_cycles', 0]);
    expect(liveStepReward({ ...rules, runCycles: 2 }, 399).limitReached).toBe(false);
  });

  it('stops at the daily star limit, with the tier’s stars per reward', () => {
    const r = liveStepReward({ ...rules, starsPerReward: 2, dailyStarsLeft: 5 }, 2000);
    expect([r.rewards, r.stars, r.limit]).toEqual([2, 4, 'daily_limit']);
  });

  it('says why a run stopped by itself, and nothing when the member stopped it', () => {
    expect(explainEnd('out_of_cycles')).toMatch(/last run cycle/);
    expect(explainEnd('daily_limit')).toMatch(/star limit/);
    expect(explainEnd('stopped')).toBeNull();
  });
});
